/**
 * Cost Tracker
 * 
 * Real-time budget monitoring and cost tracking.
 * Prevents overspending and provides cost visibility.
 * 
 * Features:
 * - Per-workspace budget limits
 * - Per-agent cost tracking
 * - Per-project cost allocation
 * - Real-time alerts
 * - Historical cost analytics
 */

import { logger } from '../../config/logger';
import { AppDataSource } from '../../config/database';
import { Workspace } from '../../models/Workspace';

export interface CostEntry {
  timestamp: Date;
  workspaceId?: string; // Optional - some operations may not have workspace context
  agentId?: string;
  projectId?: string;
  taskId?: string;
  
  // Model info
  model: string;
  provider: 'deepseek' | 'google' | 'openai';
  
  // Token usage
  inputTokens: number;
  outputTokens: number;
  thinkingTokens?: number;
  cachedTokens?: number;
  totalTokens: number;
  
  // Cost breakdown
  cost: number;
  costBreakdown: {
    input: number;
    output: number;
    thinking?: number;
    cached?: number;
  };
  
  // Context
  toolName?: string;
  operation: 'tool_execution' | 'agent_task' | 'analysis' | 'other';
}

export interface WorkspaceBudget {
  workspaceId: string;
  monthlyLimit: number;
  currentSpend: number;
  alertThreshold: number; // e.g., 0.8 = alert at 80%
  lastResetDate: Date;
}

export interface CostSummary {
  total: number;
  byModel: Record<string, number>;
  byAgent: Record<string, number>;
  byProject: Record<string, number>;
  byDay: Record<string, number>;
  
  topExpensive: Array<{
    type: 'agent' | 'project' | 'task';
    id: string;
    name: string;
    cost: number;
  }>;
  
  comparisonToBaseline: {
    actualCost: number;
    baselineCost: number; // If we used only GPT-4o
    savingsPercent: number;
    savingsDollars: number;
  };
}

export class CostTracker {
  private static costHistory: CostEntry[] = [];
  private static workspaceBudgets: Map<string, WorkspaceBudget> = new Map();
  
  // In-memory cache for fast access (will be moved to Redis in production)
  private static dailyCache: Map<string, number> = new Map(); // workspaceId:date -> cost

  /**
   * Track a cost entry
   */
  static async trackCost(entry: CostEntry): Promise<void> {
    // Add to history
    this.costHistory.push(entry);
    
    // Update daily cache
    const dateKey = this.getDateKey(entry.timestamp);
    const cacheKey = `${entry.workspaceId}:${dateKey}`;
    const currentDailyCost = this.dailyCache.get(cacheKey) || 0;
    this.dailyCache.set(cacheKey, currentDailyCost + entry.cost);
    
    // Check budget (skip if no workspace context)
    if (entry.workspaceId) {
      await this.checkBudget(entry.workspaceId, entry.cost);
    }
    
    // Log for analytics
    logger.info('💰 Cost tracked', {
      workspaceId: entry.workspaceId || 'system',
      model: entry.model,
      cost: `$${entry.cost.toFixed(6)}`,
      tokens: entry.totalTokens,
      operation: entry.operation,
    });
    
    // TODO: Save to database for persistence
    // await this.saveCostEntry(entry);
  }

  /**
   * Check budget and alert if threshold exceeded
   */
  private static async checkBudget(workspaceId: string, newCost: number): Promise<void> {
    let budget = this.workspaceBudgets.get(workspaceId);
    
    if (!budget) {
      // Load from database or create default
      budget = await this.loadWorkspaceBudget(workspaceId);
      this.workspaceBudgets.set(workspaceId, budget);
    }
    
    // Check if month has reset
    const now = new Date();
    const monthsSinceReset = this.getMonthDiff(budget.lastResetDate, now);
    if (monthsSinceReset >= 1) {
      budget.currentSpend = 0;
      budget.lastResetDate = now;
    }
    
    // Update spend
    budget.currentSpend += newCost;
    
    // Check threshold
    const percentUsed = budget.currentSpend / budget.monthlyLimit;
    
    if (percentUsed >= budget.alertThreshold && percentUsed < budget.alertThreshold + 0.01) {
      // Just crossed threshold
      logger.warn('⚠️ Budget threshold reached', {
        workspaceId,
        currentSpend: `$${budget.currentSpend.toFixed(2)}`,
        monthlyLimit: `$${budget.monthlyLimit.toFixed(2)}`,
        percentUsed: `${(percentUsed * 100).toFixed(1)}%`,
      });
      
      // TODO: Send notification to workspace owner
    }
    
    if (percentUsed >= 1.0) {
      logger.error('🚨 Budget exceeded!', {
        workspaceId,
        currentSpend: `$${budget.currentSpend.toFixed(2)}`,
        monthlyLimit: `$${budget.monthlyLimit.toFixed(2)}`,
        overspend: `$${(budget.currentSpend - budget.monthlyLimit).toFixed(2)}`,
      });
      
      // TODO: Enforce budget limit (downgrade to cheaper models)
    }
  }

  /**
   * Get cost summary for workspace
   */
  static getCostSummary(
    workspaceId: string,
    startDate: Date,
    endDate: Date
  ): CostSummary {
    const entries = this.costHistory.filter(
      e => e.workspaceId === workspaceId && 
           e.timestamp >= startDate && 
           e.timestamp <= endDate
    );
    
    const total = entries.reduce((sum, e) => sum + e.cost, 0);
    
    // By model
    const byModel: Record<string, number> = {};
    entries.forEach(e => {
      byModel[e.model] = (byModel[e.model] || 0) + e.cost;
    });
    
    // By agent
    const byAgent: Record<string, number> = {};
    entries.forEach(e => {
      if (e.agentId) {
        byAgent[e.agentId] = (byAgent[e.agentId] || 0) + e.cost;
      }
    });
    
    // By project
    const byProject: Record<string, number> = {};
    entries.forEach(e => {
      if (e.projectId) {
        byProject[e.projectId] = (byProject[e.projectId] || 0) + e.cost;
      }
    });
    
    // By day
    const byDay: Record<string, number> = {};
    entries.forEach(e => {
      const dateKey = this.getDateKey(e.timestamp);
      byDay[dateKey] = (byDay[dateKey] || 0) + e.cost;
    });
    
    // Top expensive
    const topExpensive: Array<{ type: 'agent' | 'project' | 'task'; id: string; name: string; cost: number }> = [];
    
    // Agents
    Object.entries(byAgent)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .forEach(([agentId, cost]) => {
        topExpensive.push({ type: 'agent', id: agentId, name: `Agent ${agentId.slice(0, 8)}`, cost });
      });
    
    // Projects
    Object.entries(byProject)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .forEach(([projectId, cost]) => {
        topExpensive.push({ type: 'project', id: projectId, name: `Project ${projectId.slice(0, 8)}`, cost });
      });
    
    // Baseline comparison (if we used only GPT-4o)
    const baselineCost = this.calculateBaselineCost(entries);
    const savingsPercent = baselineCost > 0 ? ((baselineCost - total) / baselineCost) * 100 : 0;
    
    return {
      total,
      byModel,
      byAgent,
      byProject,
      byDay,
      topExpensive: topExpensive.sort((a, b) => b.cost - a.cost).slice(0, 10),
      comparisonToBaseline: {
        actualCost: total,
        baselineCost,
        savingsPercent,
        savingsDollars: baselineCost - total,
      },
    };
  }

  /**
   * Calculate baseline cost (what it would cost with GPT-4o)
   */
  private static calculateBaselineCost(entries: CostEntry[]): number {
    const { ModelRegistry } = require('../aiOrchestra/ModelRegistry');
    ModelRegistry.initialize();
    const gpt4o = ModelRegistry.getModel('gpt-4o');
    const inputRate = gpt4o?.pricing?.input ?? 2.50;
    const outputRate = gpt4o?.pricing?.output ?? 10.00;
    return entries.reduce((sum, e) => {
      const inputCost = (e.inputTokens / 1000000) * inputRate;
      const outputCost = (e.outputTokens / 1000000) * outputRate;
      return sum + inputCost + outputCost;
    }, 0);
  }

  /**
   * Get current month spend for workspace
   */
  static getCurrentMonthSpend(workspaceId: string): number {
    const budget = this.workspaceBudgets.get(workspaceId);
    return budget?.currentSpend || 0;
  }

  /**
   * Get remaining budget for workspace
   */
  static getRemainingBudget(workspaceId: string): number {
    const budget = this.workspaceBudgets.get(workspaceId);
    if (!budget) return Infinity; // No limit set
    return Math.max(0, budget.monthlyLimit - budget.currentSpend);
  }

  /**
   * Set budget for workspace
   */
  static async setWorkspaceBudget(
    workspaceId: string,
    monthlyLimit: number,
    alertThreshold: number = 0.8
  ): Promise<void> {
    const budget: WorkspaceBudget = {
      workspaceId,
      monthlyLimit,
      currentSpend: 0,
      alertThreshold,
      lastResetDate: new Date(),
    };
    
    this.workspaceBudgets.set(workspaceId, budget);
    
    // TODO: Save to database
    
    logger.info('💰 Budget set for workspace', {
      workspaceId,
      monthlyLimit: `$${monthlyLimit.toFixed(2)}`,
      alertThreshold: `${(alertThreshold * 100).toFixed(0)}%`,
    });
  }

  /**
   * Load workspace budget from database
   */
  private static async loadWorkspaceBudget(workspaceId: string): Promise<WorkspaceBudget> {
    // TODO: Load from database
    // For now, return default budget
    
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });
    
    // Default budget based on workspace tier
    let monthlyLimit = 100; // Free tier: $100/month
    const workspaceTier = (workspace as any)?.tier;
    if (workspaceTier === 'pro') {
      monthlyLimit = 500; // Pro: $500/month
    } else if (workspaceTier === 'enterprise') {
      monthlyLimit = 5000; // Enterprise: $5,000/month
    }
    
    return {
      workspaceId,
      monthlyLimit,
      currentSpend: 0,
      alertThreshold: 0.8,
      lastResetDate: new Date(),
    };
  }

  /**
   * Clear old cost entries (garbage collection)
   */
  static clearOldEntries(daysToKeep: number = 90): void {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    
    const before = this.costHistory.length;
    this.costHistory = this.costHistory.filter(e => e.timestamp >= cutoffDate);
    const after = this.costHistory.length;
    
    logger.info(`🧹 Cleared ${before - after} old cost entries (keeping ${daysToKeep} days)`);
  }

  /**
   * Get date key for caching
   */
  private static getDateKey(date: Date): string {
    return date.toISOString().split('T')[0]; // YYYY-MM-DD
  }

  /**
   * Get month difference between two dates
   */
  private static getMonthDiff(date1: Date, date2: Date): number {
    const months = (date2.getFullYear() - date1.getFullYear()) * 12;
    return months + date2.getMonth() - date1.getMonth();
  }

  /**
   * Export cost data for analytics
   */
  static exportCostData(workspaceId: string): CostEntry[] {
    return this.costHistory.filter(e => e.workspaceId === workspaceId);
  }

  /**
   * Get cost history size (for monitoring memory usage)
   */
  static getHistorySize(): number {
    return this.costHistory.length;
  }
}

// Auto-cleanup old entries every day
setInterval(() => {
  CostTracker.clearOldEntries(90);
}, 24 * 60 * 60 * 1000);

