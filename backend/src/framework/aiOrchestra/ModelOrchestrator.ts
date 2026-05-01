/**
 * AI Model Orchestrator
 * 
 * INTELLIGENT MODEL SELECTION - The brain of cost optimization!
 * 
 * Strategy:
 * 1. Simple tasks → DeepSeek (95% savings)
 * 2. Complex reasoning → Gemini 3 Pro (81% savings vs o1)
 * 3. Standard multimodal → GPT-4o (balanced)
 * 4. High-volume simple → GPT-4o-mini or Gemini Flash
 * 
 * Philosophy:
 * - Right model for right task
 * - Cost optimization without sacrificing quality
 * - Learn from past executions
 */

import { logger } from '../../config/logger';
import { ModelRegistry } from './ModelRegistry';
import {
  ModelDefinition,
  ModelSelectionContext,
  ModelSelectionResult,
} from './types/ModelDefinition';

export class ModelOrchestrator {
  /**
   * Select best model for task
   * INTELLIGENT ROUTING with cost optimization
   */
  static selectModel(context: ModelSelectionContext): ModelSelectionResult {
    logger.info('🎯 Selecting optimal model', {
      taskTitle: context.taskTitle,
      complexity: context.estimatedComplexity,
      requiresReasoning: context.requiresReasoning,
      requiresWebSearch: context.requiresWebSearch,
      priority: context.priority,
      estimatedTokens: context.estimatedTokens,
    });

    // 🔍 CRITICAL: Web search requires GPT-4o or GPT-4o-mini ONLY
    let models = ModelRegistry.getAllModels();
    
    if (context.requiresWebSearch || context.requiredTools?.includes('web_search')) {
      logger.warn('⚠️ Task requires web_search - filtering to GPT-4o/gpt-4o-mini only', {
        taskTitle: context.taskTitle,
        requiredTools: context.requiredTools,
      });
      
      // FORCE GPT-4o or GPT-4o-mini
      models = models.filter(m => m.capabilities.supportsWebSearch);
      
      if (models.length === 0) {
        logger.error('❌ No web-search compatible models available! Falling back to GPT-4o');
        // Fallback to GPT-4o
        const gpt4o = ModelRegistry.getModel('gpt-4o');
        if (gpt4o) {
          return {
            selectedModel: gpt4o,
            reason: 'Forced selection: web_search requires GPT-4o/gpt-4o-mini',
            estimatedCost: this.estimateCost(gpt4o, context.estimatedTokens),
            alternativeModels: [],
          };
        }
      }
      
      logger.info(`✅ Filtered to ${models.length} web-search compatible models`);
    }

    // Score all available models
    const scoredModels = models.map(model => ({
      model,
      score: this.scoreModel(model, context),
      reason: this.getSelectionReason(model, context),
    }));

    // Sort by score (highest first)
    scoredModels.sort((a, b) => b.score - a.score);

    const selected = scoredModels[0];
    const alternatives = scoredModels.slice(1, 4); // Top 3 alternatives

    // Calculate estimated cost
    const estimatedCost = this.estimateCost(selected.model, context.estimatedTokens);

    logger.info('✅ Model selected', {
      selectedModel: selected.model.displayName,
      score: selected.score.toFixed(2),
      reason: selected.reason,
      estimatedCost: `$${estimatedCost.toFixed(6)}`,
      alternatives: alternatives.map(a => ({
        model: a.model.displayName,
        score: a.score.toFixed(2),
      })),
    });

    return {
      selectedModel: selected.model,
      reason: selected.reason,
      estimatedCost,
      alternativeModels: alternatives,
    };
  }

  /**
   * Score a model for given context
   * Higher score = better match
   */
  private static scoreModel(model: ModelDefinition, context: ModelSelectionContext): number {
    let score = 0;

    // 1. COMPLEXITY MATCH (40 points)
    if (context.estimatedComplexity === 'simple') {
      // Simple tasks → prefer cheap models (DeepSeek, GPT-4o-mini, Gemini Flash)
      if (model.tier === 'cost-effective' || model.tier === 'mini') {
        score += 40;
      } else if (model.tier === 'general') {
        score += 10; // GPT-4o is overkill for simple tasks
      } else if (model.tier === 'reasoning') {
        score += 5; // Gemini 3 Pro is overkill for simple tasks
      }
    } else if (context.estimatedComplexity === 'medium') {
      // 🎯 COST OPTIMIZATION: Medium tasks → prefer cheap models first!
      // DeepSeek and Gemini Flash handle structured outputs excellently
      if (model.tier === 'mini') {
        score += 40; // Gemini Flash - best balance for medium tasks
      } else if (model.tier === 'cost-effective') {
        score += 35; // DeepSeek - excellent for structured outputs (95% savings!)
      } else if (model.tier === 'general') {
        score += 20; // GPT-4o - only when truly needed
      } else if (model.tier === 'reasoning') {
        score += 15; // Gemini 3 Pro - overkill for medium
      }
    } else if (context.estimatedComplexity === 'complex') {
      // Complex tasks → reasoning models (Gemini 3 Pro, GPT-4o)
      if (model.tier === 'reasoning') {
        score += 40; // 🎯 PERFECT!
      } else if (model.tier === 'general') {
        score += 30; // GPT-4o can handle but more expensive
      } else {
        score += 5; // Mini/cost-effective will struggle
      }
    }

    // 2. REASONING REQUIREMENT (30 points)
    if (context.requiresReasoning) {
      if (model.capabilities.complexReasoning) {
        score += 30;
      } else if (model.capabilities.multiStepPlanning) {
        score += 15;
      } else {
        score += 0; // No reasoning capability
      }
    } else {
      // If no reasoning needed, penalize expensive reasoning models
      if (model.tier === 'reasoning') {
        score -= 10;
      }
    }

    // 3. PRIORITY ADJUSTMENT (20 points)
    if (context.priority === 'cost') {
      // Cost priority → favor cheaper models
      const avgCost = (model.pricing.input + model.pricing.output) / 2;
      if (avgCost < 1) {
        score += 20; // Very cheap (DeepSeek, Gemini Flash, GPT-4o-mini)
      } else if (avgCost < 5) {
        score += 10; // Moderate (Gemini 3 Pro, GPT-4o)
      } else {
        score += 0; // Expensive
      }
    } else if (context.priority === 'quality') {
      // Quality priority → favor best models
      if (model.tier === 'reasoning' || model.tier === 'general') {
        score += 20;
      } else {
        score += 5;
      }
    } else if (context.priority === 'speed') {
      // Speed priority → favor low latency
      if (model.capabilities.averageLatency === 'very_low') {
        score += 20;
      } else if (model.capabilities.averageLatency === 'low') {
        score += 15;
      } else {
        score += 5;
      }
    }

    // 4. BUDGET CONSTRAINT (10 points)
    if (context.budgetRemaining !== undefined && context.budgetRemaining < 0.01) {
      // Low budget → force cheapest models
      if (model.tier === 'cost-effective' || model.tier === 'mini') {
        score += 10;
      } else {
        score -= 20; // Penalize expensive models heavily
      }
    }

    // 5. BATCH SUPPORT (bonus 5 points if allowed)
    if (context.allowBatch && model.capabilities.supportsBatch) {
      score += 5; // Gemini 3 Pro batch = 50% discount!
    }

    return score;
  }

  /**
   * Get human-readable reason for selection
   */
  private static getSelectionReason(model: ModelDefinition, context: ModelSelectionContext): string {
    const reasons: string[] = [];

    if (context.estimatedComplexity === 'simple' && model.tier === 'cost-effective') {
      reasons.push('Simple task best handled by cost-effective model');
    } else if (context.estimatedComplexity === 'complex' && model.tier === 'reasoning') {
      reasons.push('Complex reasoning requires advanced model (81% savings vs o1)');
    } else if (context.estimatedComplexity === 'medium' && model.tier === 'general') {
      reasons.push('Balanced task requires general-purpose model');
    }

    if (context.requiresReasoning && model.capabilities.complexReasoning) {
      reasons.push('Reasoning capability required');
    }

    if (context.priority === 'cost') {
      const avgCost = (model.pricing.input + model.pricing.output) / 2;
      reasons.push(`Cost-optimized ($${avgCost.toFixed(2)}/1M tokens)`);
    } else if (context.priority === 'quality') {
      reasons.push('Quality-optimized selection');
    } else if (context.priority === 'speed') {
      reasons.push(`Low latency (${model.capabilities.averageLatency})`);
    }

    if (context.allowBatch && model.capabilities.supportsBatch) {
      reasons.push('Batch processing available (50% discount)');
    }

    return reasons.join(' • ');
  }

  /**
   * Estimate cost for model + tokens
   */
  private static estimateCost(model: ModelDefinition, estimatedTokens: number): number {
    // Assume 60% input, 40% output (typical ratio)
    const inputTokens = estimatedTokens * 0.6;
    const outputTokens = estimatedTokens * 0.4;

    const inputCost = (inputTokens / 1000000) * model.pricing.input;
    const outputCost = (outputTokens / 1000000) * model.pricing.output;

    return inputCost + outputCost;
  }

  /**
   * Analyze task to determine complexity and requirements
   * Uses heuristics + keywords (can be ML-based later)
   */
  static analyzeTask(taskTitle: string, taskDescription: string): {
    complexity: 'simple' | 'medium' | 'complex';
    requiresReasoning: boolean;
    estimatedTokens: number;
  } {
    const text = `${taskTitle} ${taskDescription}`.toLowerCase();
    const wordCount = text.split(/\s+/).length;

    // Complexity heuristics
    const complexKeywords = [
      'analyze', 'strategic', 'comprehensive', 'multi-step', 'reasoning',
      'evaluate', 'compare', 'assess', 'optimize', 'plan', 'strategy',
      'architecture', 'design system', 'framework', 'workflow',
    ];

    const simpleKeywords = [
      'create', 'list', 'find', 'show', 'get', 'fetch', 'display',
      'simple', 'quick', 'basic', 'straightforward',
    ];

    const complexMatches = complexKeywords.filter(kw => text.includes(kw)).length;
    const simpleMatches = simpleKeywords.filter(kw => text.includes(kw)).length;

    let complexity: 'simple' | 'medium' | 'complex';
    if (complexMatches >= 2 || wordCount > 200) {
      complexity = 'complex';
    } else if (simpleMatches >= 2 && wordCount < 50) {
      complexity = 'simple';
    } else {
      complexity = 'medium';
    }

    // Reasoning requirement
    const reasoningKeywords = [
      'why', 'how', 'analyze', 'reasoning', 'think', 'consider',
      'evaluate', 'compare', 'assess', 'decide', 'recommend',
    ];
    const requiresReasoning = reasoningKeywords.some(kw => text.includes(kw)) || complexity === 'complex';

    // Token estimation (rough)
    const estimatedTokens = Math.max(
      wordCount * 1.5, // Text tokens
      complexity === 'simple' ? 500 : complexity === 'medium' ? 2000 : 5000 // Minimum by complexity
    );

    logger.debug('📊 Task analysis', {
      complexity,
      requiresReasoning,
      estimatedTokens,
      complexMatches,
      simpleMatches,
      wordCount,
    });

    return { complexity, requiresReasoning, estimatedTokens };
  }

  /**
   * Get recommended model for agent task (high-level helper)
   */
  static getModelForAgentTask(
    taskTitle: string,
    taskDescription: string,
    agentRole: string,
    agentSeniority: 'junior' | 'mid' | 'senior' | 'head',
    options?: {
      priority?: 'speed' | 'quality' | 'cost';
      allowBatch?: boolean;
      budgetRemaining?: number;
      requiresWebSearch?: boolean;
      requiredTools?: string[];
    }
  ): ModelSelectionResult {
    const analysis = this.analyzeTask(taskTitle, taskDescription);

    const context: ModelSelectionContext = {
      taskTitle,
      taskDescription,
      estimatedComplexity: analysis.complexity,
      requiresReasoning: analysis.requiresReasoning,
      estimatedTokens: analysis.estimatedTokens,
      agentRole,
      agentSeniority,
      priority: options?.priority || 'cost', // Default: cost optimization
      allowBatch: options?.allowBatch || false,
      workspaceId: '', // Will be filled by caller
      budgetRemaining: options?.budgetRemaining,
      requiresWebSearch: options?.requiresWebSearch,
      requiredTools: options?.requiredTools,
    };

    return this.selectModel(context);
  }
}

