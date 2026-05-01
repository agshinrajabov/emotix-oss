import { logger } from '../config/logger';
import { redis } from '../config/redis';
import { AppDataSource } from '../config/database';
import { ApiUsageLog } from '../models/ApiUsageLog';

/**
 * 💰 COST TRACKING SERVICE
 * Tracks real OpenAI API costs for autonomous mode
 * - Calculates cost based on tokens used
 * - Stores daily costs in Redis AND database
 * - Prevents exceeding budget limits
 */

interface ApiCallLog {
  userId?: string;
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
  apiType: string;
  model: string;
  endpoint?: string;
  inputTokens: number;
  outputTokens: number;
  executionTimeMs?: number;
  status?: string;
  // Tool call tracking for accurate pricing
  toolCallCount?: number;      // Number of tool calls made
  toolNames?: string[];        // Names of tools used
  isWebSearch?: boolean;       // Flag for web_search pricing ($0.01/call)
  // Credit transaction description
  taskTitle?: string;          // Human-readable task/session name
}

interface CostEntry {
  workspaceId?: string;
  taskId?: string;
  autonomousTaskId?: string;
  service: 'openai' | 'stripe' | 'other';
  modelUsed: string;
  tokensPrompt: number;
  tokensCompletion: number;
  costUsd: number;
  timestamp: Date;
}

interface DailyCostSummary {
  workspaceId?: string;
  date: string;
  totalCost: number;
  taskCount: number;
  tokenCount: number;
  entries: CostEntry[];
}

export class CostTrackingService {
  // Cache workspace→owner mapping with 5-min TTL to avoid repeated DB queries
  private static workspaceOwnerCache = new Map<string, { ownerId: string; expiresAt: number }>();
  private static readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  /**
   * Resolve workspace owner userId from workspaceId (with caching)
   */
  private static async resolveWorkspaceOwner(workspaceId: string): Promise<string | null> {
    // Check cache first
    const cached = this.workspaceOwnerCache.get(workspaceId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.ownerId;
    }

    try {
      const workspaceRepo = AppDataSource.getRepository('Workspace');
      const workspace = await workspaceRepo.findOne({
        where: { id: workspaceId },
        select: ['id', 'ownerId'],
      });

      if (workspace?.ownerId) {
        this.workspaceOwnerCache.set(workspaceId, {
          ownerId: workspace.ownerId,
          expiresAt: Date.now() + this.CACHE_TTL_MS,
        });
        return workspace.ownerId;
      }
    } catch (err) {
      logger.warn('Failed to resolve workspace owner', {
        workspaceId,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }

    return null;
  }

  // 💰 COMPREHENSIVE AI PRICING (🔧 UPDATED: January 2025 - Verified from official pricing pages)
  // Prices are per-token (divided by 1,000,000 * 1000 to get per-token rate)
  // Formula: ($ per 1M tokens) / 1,000,000 = $ per token
  private static readonly PRICING: Record<string, { prompt: number; completion: number }> = {
    // === OpenAI Models - Official pricing January 2025 ===
    'gpt-4-turbo': {
      prompt: 10.00 / 1_000_000, // $10.00 per 1M input tokens
      completion: 30.00 / 1_000_000, // $30.00 per 1M output tokens
    },
    'gpt-4-turbo-preview': {
      prompt: 10.00 / 1_000_000,
      completion: 30.00 / 1_000_000,
    },
    'gpt-4o': {
      prompt: 2.50 / 1_000_000, // $2.50 per 1M input tokens
      completion: 10.00 / 1_000_000, // $10.00 per 1M output tokens
    },
    'gpt-4o-2024-11-20': {
      prompt: 2.50 / 1_000_000,
      completion: 10.00 / 1_000_000,
    },
    'gpt-4o-mini': {
      prompt: 0.15 / 1_000_000, // $0.15 per 1M input tokens
      completion: 0.60 / 1_000_000, // $0.60 per 1M output tokens
    },
    'gpt-4o-mini-search-preview': {
      prompt: 0.15 / 1_000_000, // $0.15 per 1M input tokens (same as gpt-4o-mini)
      completion: 0.60 / 1_000_000, // $0.60 per 1M output tokens + $0.025/search call
    },
    'gpt-4o-search-preview': {
      prompt: 2.50 / 1_000_000, // $2.50 per 1M input tokens (same as gpt-4o)
      completion: 10.00 / 1_000_000, // $10.00 per 1M output tokens + $0.030/search call
    },
    'gpt-3.5-turbo': {
      prompt: 0.50 / 1_000_000, // $0.50 per 1M input tokens
      completion: 1.50 / 1_000_000, // $1.50 per 1M output tokens
    },
    'text-embedding-3-small': {
      prompt: 0.02 / 1_000_000, // $0.02 per 1M tokens
      completion: 0,
    },
    'text-embedding-3-large': {
      prompt: 0.13 / 1_000_000, // $0.13 per 1M tokens
      completion: 0,
    },
    // === Google Gemini Models - Official pricing January 2025 ===
    'gemini-2.0-flash': {
      prompt: 0.10 / 1_000_000, // $0.10 per 1M input tokens
      completion: 0.40 / 1_000_000, // $0.40 per 1M output tokens
    },
    'gemini-2.0-flash-exp': {
      prompt: 0.10 / 1_000_000,
      completion: 0.40 / 1_000_000,
    },
    'gemini-2.5-pro': {
      prompt: 1.25 / 1_000_000, // $1.25 per 1M input tokens (≤200K context)
      completion: 10.00 / 1_000_000, // $10.00 per 1M output tokens
    },
    'gemini-2.5-pro-exp': {
      prompt: 1.25 / 1_000_000,
      completion: 10.00 / 1_000_000,
    },
    'gemini-1.5-pro': {
      prompt: 1.25 / 1_000_000, // Legacy
      completion: 5.00 / 1_000_000,
    },
    'gemini-1.5-flash': {
      prompt: 0.075 / 1_000_000, // Legacy
      completion: 0.30 / 1_000_000,
    },
    // === DeepSeek Models - Official pricing January 2025 (CACHE MISS rates) ===
    // ⚠️ IMPORTANT: reasoner is 4x more expensive than chat!
    'deepseek-chat': {
      prompt: 0.27 / 1_000_000, // $0.27 per 1M input tokens (cache miss)
      completion: 1.10 / 1_000_000, // $1.10 per 1M output tokens
    },
    'deepseek-reasoner': {
      prompt: 0.55 / 1_000_000, // $0.55 per 1M input tokens (cache miss)
      completion: 2.19 / 1_000_000, // $2.19 per 1M output tokens (4x more expensive!)
    },
    // === OpenAI Responses API / Web Search ===
    // Web search is billed per CALL, not per token
    // $10 per 1K calls = $0.01 per call (non-preview)
    'web_search': {
      prompt: 0, // Token cost handled separately at model rate
      completion: 0, // Actual cost is per-call, see WEB_SEARCH_COST_PER_CALL
    },
    // === Serper (Google Search API) ===
    // Much cheaper alternative: $1.00/1K queries (50K tier)
    'serper-search': {
      prompt: 0.001 / 1_000, // $0.001 per query
      completion: 0, // No output tokens, just search results
    },
    // === SearXNG (self-hosted meta-search) — branch 020-searxng-replace ===
    // Zero cost: self-hosted Docker instance, no external API fees
    'searxng-search': {
      prompt: 0, // $0 per query
      completion: 0,
    },
  };

  // 💰 Tool call pricing (per call, not per token)
  private static readonly WEB_SEARCH_COST_PER_CALL = 0.025; // $25 per 1K calls (gpt-4o-mini-search-preview)

  /**
   * ✅ Main API for logging API calls (used across the codebase)
   * Also deducts credits from user balance AND saves to database
   */
  static async logApiCall(log: ApiCallLog): Promise<void> {
    if (!log.workspaceId && !log.userId) {
      logger.warn('CostTracking: No workspaceId or userId — cannot deduct credits', {
        model: log.model,
        taskId: log.taskId,
      });
      return;
    }
    if (!log.workspaceId && log.userId) {
      logger.warn('CostTracking: workspaceId missing, deducting from global pool', {
        userId: log.userId,
        model: log.model,
      });
    }

    // Resolve userId from workspaceId when not provided (safety net)
    if (!log.userId && log.workspaceId) {
      const resolvedUserId = await this.resolveWorkspaceOwner(log.workspaceId);
      if (resolvedUserId) {
        log.userId = resolvedUserId;
        logger.debug('Resolved userId from workspace owner', {
          workspaceId: log.workspaceId,
          userId: resolvedUserId,
        });
      }
    }

    // Calculate token-based cost
    let cost = this.calculateOpenAICost(log.model, log.inputTokens, log.outputTokens);
    const inputCost = this.calculateInputCost(log.model, log.inputTokens);
    const outputCost = this.calculateOutputCost(log.model, log.outputTokens);
    
    // 💰 Add web_search tool call cost (per-call pricing, not token-based)
    let toolCallCost = 0;
    if (log.isWebSearch && log.toolCallCount && log.toolCallCount > 0) {
      toolCallCost = log.toolCallCount * this.WEB_SEARCH_COST_PER_CALL;
      cost += toolCallCost;
      logger.debug('🔍 Web search tool call cost calculated', {
        toolCallCount: log.toolCallCount,
        costPerCall: this.WEB_SEARCH_COST_PER_CALL,
        toolCallCost,
        totalCost: cost,
      });
    }

    const entry: CostEntry = {
      workspaceId: log.workspaceId,
      taskId: log.taskId,
      service: 'openai',
      modelUsed: log.model,
      tokensPrompt: log.inputTokens,
      tokensCompletion: log.outputTokens,
      costUsd: cost,
      timestamp: new Date(),
    };

    await this.trackCost(entry);

    // 🔄 SYNC TO WORKFLOW EXECUTION: Update estimatedCost and tokensUsed in real-time
    if (log.taskId) {
      try {
        const { workflowExecutionService } = await import('./WorkflowExecutionService');
        const execution = await workflowExecutionService.getActiveExecutionForTask(log.taskId);
        
        if (execution) {
          // Initialize stats if missing
          if (!execution.stats) {
            execution.stats = {
              estimatedCost: 0,
              tokensUsed: 0,
              totalDuration: 0,
            };
          }

          // Accumulate costs and tokens
          execution.stats.estimatedCost = (Number(execution.stats.estimatedCost) || 0) + cost;
          execution.stats.tokensUsed = (Number(execution.stats.tokensUsed) || 0) + (log.inputTokens + log.outputTokens);
          
          // Save using repository directly to avoid circular dependency in service
          const executionRepo = AppDataSource.getRepository('WorkflowExecution');
          await executionRepo.save(execution);
          
          logger.debug('🔄 Workflow execution stats updated', {
            executionId: execution.id,
            newCost: execution.stats.estimatedCost.toFixed(6),
            tokens: execution.stats.tokensUsed,
          });
        }
      } catch (syncError) {
        logger.warn('🔄 Failed to sync cost to workflow execution', {
          error: syncError instanceof Error ? syncError.message : 'Unknown',
          taskId: log.taskId,
        });
      }
    }

    // 💾 SAVE TO DATABASE: Create ApiUsageLog entry for superadmin tracking
    try {
      const apiLogRepo = AppDataSource.getRepository(ApiUsageLog);
      const apiLog = apiLogRepo.create({
        apiType: (log.apiType as 'chat' | 'embedding' | 'tool_call' | 'chat_completion' | 'agent_chat') || 'chat_completion',
        model: log.model,
        endpoint: log.endpoint || '/chat/completions',
        inputTokens: log.inputTokens,
        outputTokens: log.outputTokens,
        totalTokens: log.inputTokens + log.outputTokens,
        inputCost,
        outputCost,
        totalCost: cost,
        executionTimeMs: log.executionTimeMs || undefined,
        status: (log.status as 'success' | 'error' | 'rate_limited') || 'success',
        // Relations - set as partial objects for TypeORM
        user: log.userId ? { id: log.userId } as any : null,
        workspace: log.workspaceId ? { id: log.workspaceId } as any : null,
        agent: log.agentId ? { id: log.agentId } as any : null,
        task: null, // Skip task FK — taskId often contains userId which violates constraint
      });

      await apiLogRepo.save(apiLog);
      
      logger.debug('💾 API usage logged to database', {
        model: log.model,
        cost: cost.toFixed(6),
        taskId: log.taskId,
      });
    } catch (dbError) {
      // Don't fail the operation if DB save fails
      logger.warn('💾 Failed to save API usage to database', {
        error: dbError instanceof Error ? dbError.message : 'Unknown',
        taskId: log.taskId,
      });
    }

    // 💰 CREDIT SYSTEM: Credits are now deducted per-message (not per-API-call).
    // CreditService.deductForApiCall is a no-op. Cost tracking above is sufficient.
  }

  /**
   * Calculate input cost only
   */
  static calculateInputCost(model: string, inputTokens: number): number {
    const pricing = this.PRICING[model as keyof typeof this.PRICING] || this.PRICING['gpt-4o'];
    return inputTokens * pricing.prompt;
  }

  /**
   * Calculate output cost only
   */
  static calculateOutputCost(model: string, outputTokens: number): number {
    const pricing = this.PRICING[model as keyof typeof this.PRICING] || this.PRICING['gpt-4o'];
    return outputTokens * pricing.completion;
  }

  /**
   * Calculate cost from OpenAI response
   */
  static calculateOpenAICost(
    model: string,
    promptTokens: number,
    completionTokens: number
  ): number {
    const pricing = this.PRICING[model as keyof typeof this.PRICING] || this.PRICING['gpt-4o'];
    
    const promptCost = promptTokens * pricing.prompt;
    const completionCost = completionTokens * pricing.completion;
    
    return promptCost + completionCost;
  }

  /**
   * Track a cost entry
   */
  static async trackCost(entry: CostEntry): Promise<void> {
    try {
      const dateKey = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      const redisKey = `cost:${entry.workspaceId}:${dateKey}`;

      // Get existing summary
      const existing = await redis.get(redisKey);
      const summary: DailyCostSummary = existing
        ? JSON.parse(existing)
        : {
            workspaceId: entry.workspaceId,
            date: dateKey,
            totalCost: 0,
            taskCount: 0,
            tokenCount: 0,
            entries: [],
          };

      // Update summary
      summary.totalCost += entry.costUsd;
      summary.taskCount += 1;
      summary.tokenCount += entry.tokensPrompt + entry.tokensCompletion;
      summary.entries.push(entry);

      // Save to Redis (expire after 90 days)
      await redis.setex(redisKey, 90 * 24 * 60 * 60, JSON.stringify(summary));

      logger.info('💰 Cost tracked', {
        workspaceId: entry.workspaceId,
        cost: entry.costUsd.toFixed(4),
        model: entry.modelUsed,
        dailyTotal: summary.totalCost.toFixed(4),
      });
    } catch (error) {
      logger.error('❌ Failed to track cost', {
        error: error instanceof Error ? error.message : 'Unknown',
        entry,
      });
    }
  }

  /**
   * Get daily cost for workspace
   */
  static async getDailyCost(workspaceId: string, date?: string): Promise<DailyCostSummary | null> {
    try {
      const dateKey = date || new Date().toISOString().split('T')[0];
      const redisKey = `cost:${workspaceId}:${dateKey}`;

      const data = await redis.get(redisKey);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error('❌ Failed to get daily cost', { error, workspaceId });
      return null;
    }
  }

  /**
   * Get cost for date range
   */
  static async getCostRange(
    workspaceId: string,
    startDate: string,
    endDate: string
  ): Promise<DailyCostSummary[]> {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const summaries: DailyCostSummary[] = [];

      // Iterate through each day
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dateKey = d.toISOString().split('T')[0];
        const summary = await this.getDailyCost(workspaceId, dateKey);
        if (summary) {
          summaries.push(summary);
        }
      }

      return summaries;
    } catch (error) {
      logger.error('❌ Failed to get cost range', { error, workspaceId });
      return [];
    }
  }

  /**
   * Check if workspace is within budget
   */
  static async checkBudget(workspaceId: string, maxCostPerDay: number): Promise<{
    withinBudget: boolean;
    currentCost: number;
    remainingBudget: number;
  }> {
    const summary = await this.getDailyCost(workspaceId);
    const currentCost = summary?.totalCost || 0;
    const remainingBudget = maxCostPerDay - currentCost;

    return {
      withinBudget: currentCost < maxCostPerDay,
      currentCost,
      remainingBudget,
    };
  }

  /**
   * Get all workspaces' costs for superadmin
   */
  static async getAllWorkspacesCosts(date?: string): Promise<{
    date: string;
    totalCost: number;
    workspaces: Array<{ workspaceId: string; cost: number; taskCount: number }>;
  }> {
    try {
      const dateKey = date || new Date().toISOString().split('T')[0];
      const pattern = `cost:*:${dateKey}`;
      
      // Get all keys matching pattern
      const keys = await redis.keys(pattern);
      
      let totalCost = 0;
      const workspaces: Array<{ workspaceId: string; cost: number; taskCount: number }> = [];

      for (const key of keys) {
        const data = await redis.get(key);
        if (data) {
          const summary: DailyCostSummary = JSON.parse(data);
          totalCost += summary.totalCost;
          workspaces.push({
            workspaceId: summary.workspaceId,
            cost: summary.totalCost,
            taskCount: summary.taskCount,
          });
        }
      }

      return {
        date: dateKey,
        totalCost,
        workspaces: workspaces.sort((a, b) => b.cost - a.cost),
      };
    } catch (error) {
      logger.error('❌ Failed to get all workspaces costs', { error });
      return {
        date: date || new Date().toISOString().split('T')[0],
        totalCost: 0,
        workspaces: [],
      };
    }
  }

  /**
   * Clear old cost data (run monthly)
   */
  static async cleanupOldCosts(daysToKeep: number = 90): Promise<void> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      
      logger.info('🧹 Cleaning up old cost data', {
        cutoffDate: cutoffDate.toISOString().split('T')[0],
      });

      // Note: Redis keys already have TTL of 90 days
      // This is just for manual cleanup if needed
    } catch (error) {
      logger.error('❌ Failed to cleanup old costs', { error });
    }
  }

  /**
   * Get current quota (for billing page)
   * Stub method for compatibility - TODO: implement proper quota tracking
   */
  static async getCurrentQuota(_userId: string, _workspaceId: string): Promise<{
    tasksUsed: number;
    chatMessagesUsed: number;
    tokensUsed: number;
    periodStart: Date;
    periodEnd: Date;
  }> {
    // For now, return mock data
    // TODO: Implement proper quota tracking based on subscription plan
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    return {
      tasksUsed: 0,
      chatMessagesUsed: 0,
      tokensUsed: 0,
      periodStart: startOfMonth,
      periodEnd: endOfMonth,
    };
  }
}
