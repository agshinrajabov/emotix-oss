import OpenAI from 'openai';
import { CostTrackingService } from '../services/CostTrackingService';
import { logger } from '../config/logger';
import { config } from '../config/env';
import { GlobalSettings } from '../models/GlobalSettings';
import { AppDataSource } from '../config/database';

// 🔥 CRITICAL: Cache GlobalSettings to avoid DB lookups in tool execution
let cachedHybridStrategy: 'openai_only' | 'hybrid' | 'deepseek_preferred' | 'deepseek_only' | 'gemini_first' | 'cost_optimized' | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 60000; // 1 minute cache

const openai = new OpenAI({
  apiKey: config.openai.apiKey,
});

/**
 * Trackable OpenAI Wrapper
 * 
 * Automatically tracks all OpenAI API calls to CostTrackingService
 * Use this instead of direct openai.chat.completions.create() calls
 */

interface TrackingParams {
  userId?: string;
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
}

interface TrackedCompletionParams {
  model: string;
  messages: OpenAI.Chat.ChatCompletionMessageParam[];
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: 'json_object' | 'text' };
  tools?: OpenAI.Chat.ChatCompletionTool[];
  tool_choice?: OpenAI.Chat.ChatCompletionToolChoiceOption;
}

/**
 * 🎯 HYBRID: Tracked chat completion with DeepSeek support
 * Automatically routes to DeepSeek for suitable tasks (95% cost savings!)
 * 
 * DeepSeek is perfect for:
 * - Surveys & interviews (structured data generation)
 * - Analysis & insights (text processing)
 * - Content generation (descriptions, summaries)
 * 
 * OpenAI reserved for:
 * - Complex reasoning requiring GPT-4o
 * - Tasks explicitly requiring OpenAI models
 */
export async function trackedChatCompletion(
  params: TrackedCompletionParams,
  tracking: TrackingParams,
  options?: { forceOpenAI?: boolean }
): Promise<OpenAI.Chat.ChatCompletion> {
  const startTime = Date.now();

  try {
    let response: OpenAI.Chat.ChatCompletion;
    let actualModel = params.model;
    let provider: 'openai' | 'deepseek' = 'openai';

    // 🎯 SMART ROUTING: Should we use DeepSeek?
    const shouldUseDeepSeek = await shouldRouteToDeepSeek(params, options);

    if (shouldUseDeepSeek) {
      // 🚀 Route to DeepSeek (95% cheaper!)
      try {
        const { DeepSeekClient } = await import('../services/DeepSeekClient');
        const deepseekResponse = await DeepSeekClient.createChatCompletion({
          messages: params.messages as any, // Type cast: OpenAI types are more complex than DeepSeek needs
          temperature: params.temperature,
          max_tokens: params.max_tokens,
          response_format: params.response_format,
        });
        
        // 🔥 CRITICAL: Convert DeepSeek response to OpenAI-compatible format
        response = {
          id: `deepseek-${Date.now()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: 'deepseek-chat',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: deepseekResponse.content,
              },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: deepseekResponse.usage.prompt_tokens,
            completion_tokens: deepseekResponse.usage.completion_tokens,
            total_tokens: deepseekResponse.usage.total_tokens,
          },
        } as OpenAI.Chat.ChatCompletion;
        
        actualModel = 'deepseek-chat';
        provider = 'deepseek';
        
        logger.info('🚀 Routed to DeepSeek (95% cost savings)', {
          originalModel: params.model,
          actualModel,
        });
      } catch (deepseekError) {
        // Fallback to OpenAI on DeepSeek failure
        logger.warn('⚠️ DeepSeek failed, falling back to OpenAI', {
          error: deepseekError instanceof Error ? deepseekError.message : 'Unknown',
        });
        response = await openai.chat.completions.create(params);
        provider = 'openai';
      }
    } else {
      // 🎯 Use OpenAI (required or optimal)
      response = await openai.chat.completions.create(params);
      provider = 'openai';
    }

    // Track cost (gracefully handle DB not available)
    try {
      await CostTrackingService.logApiCall({
        userId: tracking.userId,
        workspaceId: tracking.workspaceId,
        agentId: tracking.agentId,
        taskId: tracking.taskId,
        apiType: 'chat_completion',
        model: actualModel,
        endpoint: '/chat/completions',
        inputTokens: response.usage?.prompt_tokens || 0,
        outputTokens: response.usage?.completion_tokens || 0,
        executionTimeMs: Date.now() - startTime,
      });

      logger.info('💰 Tracked API call', {
        provider,
        model: actualModel,
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
        workspaceId: tracking.workspaceId,
        agentId: tracking.agentId,
        taskId: tracking.taskId,
      });
    } catch (trackingError) {
      // Cost tracking failed (likely DB not connected in test environment)
      logger.warn('⚠️ Failed to track API cost (DB might not be connected)', {
        error: trackingError instanceof Error ? trackingError.message : 'Unknown',
        model: actualModel,
        tokens: response.usage?.total_tokens,
      });
    }

    return response;
  } catch (error) {
    logger.error('❌ API call failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      model: params.model,
    });
    throw error;
  }
}

/**
 * 🔥 CRITICAL: Load and cache GlobalSettings strategy
 * Called once at startup to avoid repeated DB lookups
 */
export async function loadHybridStrategy(): Promise<void> {
  try {
    if (!AppDataSource.isInitialized) {
      logger.warn('⚠️ Database not initialized, hybrid strategy unavailable');
      cachedHybridStrategy = 'openai_only';
      return;
    }

    const settingsRepo = AppDataSource.getRepository(GlobalSettings);
    const settings = await settingsRepo.findOne({ where: {} });

    if (!settings) {
      logger.warn('⚠️ No GlobalSettings found, defaulting to openai_only');
      cachedHybridStrategy = 'openai_only';
      return;
    }

    cachedHybridStrategy = settings.aiModelStrategy;
    cacheTimestamp = Date.now();
    
    logger.info('✅ Hybrid strategy cached', {
      strategy: cachedHybridStrategy,
      deepseekConfigured: !!settings.deepseekApiKey,
    });
  } catch (error) {
    logger.error('❌ Failed to load hybrid strategy', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    cachedHybridStrategy = 'openai_only';
  }
}

/**
 * 🧠 Determine if request should be routed to DeepSeek
 * Uses cached strategy to avoid DB lookups during tool execution
 */
async function shouldRouteToDeepSeek(
  params: TrackedCompletionParams,
  options?: { forceOpenAI?: boolean }
): Promise<boolean> {
  // ❌ Force OpenAI if requested
  if (options?.forceOpenAI) return false;

  // ❌ Don't use DeepSeek if tools are required (OpenAI SDK compatibility)
  if (params.tools && params.tools.length > 0) return false;

  // ❌ Don't use DeepSeek for GPT-4o (indicates complex reasoning needed)
  if (params.model === 'gpt-4o') return false;

  // 🔄 Refresh cache if expired
  const now = Date.now();
  if (!cachedHybridStrategy || (now - cacheTimestamp > CACHE_TTL)) {
    await loadHybridStrategy();
  }

  // ✅ Use cached strategy (no DB lookup!)
  // Use DeepSeek for: hybrid, deepseek_preferred, deepseek_only
  return cachedHybridStrategy === 'hybrid' || 
         cachedHybridStrategy === 'deepseek_preferred' || 
         cachedHybridStrategy === 'deepseek_only';
}

/**
 * Get raw OpenAI client (use sparingly, prefer trackedChatCompletion)
 */
export { openai };

