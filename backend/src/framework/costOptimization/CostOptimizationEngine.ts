/**
 * Cost Optimization Engine
 * 
 * INTELLIGENT COST MANAGEMENT - Maximizes savings while maintaining quality.
 * 
 * Features:
 * - Predictive cost estimation before execution
 * - Automatic model downgrade when budget low
 * - Batch processing recommendations
 * - Cost-benefit analysis per task
 * - Learning from historical patterns
 */

import { logger } from '../../config/logger';
import { CostTracker } from './CostTracker';
import { ModelOrchestrator } from '../aiOrchestra/ModelOrchestrator';
import { ModelRegistry } from '../aiOrchestra/ModelRegistry';
import { ModelDefinition, ModelSelectionContext } from '../aiOrchestra/types/ModelDefinition';

export interface CostEstimate {
  estimatedCost: number;
  confidence: number; // 0-1
  breakdown: {
    model: string;
    inputTokens: number;
    outputTokens: number;
    inputCost: number;
    outputCost: number;
  };
  alternatives: Array<{
    model: string;
    cost: number;
    qualityImpact: 'none' | 'minimal' | 'moderate' | 'significant';
    savings: number;
    savingsPercent: number;
  }>;
  recommendations: string[];
}

export interface OptimizationDecision {
  shouldProceed: boolean;
  reason: string;
  suggestedModel?: ModelDefinition;
  suggestedChanges?: string[];
  budgetImpact: 'low' | 'medium' | 'high' | 'critical';
}

export class CostOptimizationEngine {
  /**
   * Estimate cost before execution
   * Uses historical data + task analysis
   */
  static estimateTaskCost(
    taskTitle: string,
    taskDescription: string,
    agentRole: string,
    agentSeniority: 'junior' | 'mid' | 'senior' | 'head',
    workspaceId: string
  ): CostEstimate {
    // 1. Analyze task to get complexity + token estimate
    const analysis = ModelOrchestrator.analyzeTask(taskTitle, taskDescription);
    
    // 2. Select model
    const context: ModelSelectionContext = {
      taskTitle,
      taskDescription,
      estimatedComplexity: analysis.complexity,
      requiresReasoning: analysis.requiresReasoning,
      estimatedTokens: analysis.estimatedTokens,
      agentRole,
      agentSeniority,
      priority: 'cost', // Default to cost optimization
      allowBatch: false,
      workspaceId,
    };
    
    const selection = ModelOrchestrator.selectModel(context);
    const model = selection.selectedModel;
    
    // 3. Calculate cost breakdown
    const inputTokens = Math.floor(analysis.estimatedTokens * 0.6);
    const outputTokens = Math.floor(analysis.estimatedTokens * 0.4);
    
    const inputCost = (inputTokens / 1000000) * model.pricing.input;
    const outputCost = (outputTokens / 1000000) * model.pricing.output;
    const estimatedCost = inputCost + outputCost;
    
    // 4. Calculate confidence based on historical data
    // TODO: Use actual historical data
    const confidence = 0.75; // Placeholder: 75% confidence
    
    // 5. Find cheaper alternatives
    const alternatives = this.findCheaperAlternatives(model, analysis.estimatedTokens);
    
    // 6. Generate recommendations
    const recommendations = this.generateRecommendations(
      model,
      analysis,
      workspaceId
    );
    
    logger.info('📊 Cost estimated', {
      taskTitle: taskTitle.substring(0, 50),
      selectedModel: model.displayName,
      estimatedCost: `$${estimatedCost.toFixed(6)}`,
      confidence: `${(confidence * 100).toFixed(0)}%`,
      alternativesCount: alternatives.length,
    });
    
    return {
      estimatedCost,
      confidence,
      breakdown: {
        model: model.displayName,
        inputTokens,
        outputTokens,
        inputCost,
        outputCost,
      },
      alternatives,
      recommendations,
    };
  }

  /**
   * Decide if task should proceed based on budget
   * Automatic cost control!
   */
  static shouldProceedWithTask(
    estimatedCost: number,
    workspaceId: string,
    taskPriority: 'low' | 'medium' | 'high' = 'medium'
  ): OptimizationDecision {
    const remainingBudget = CostTracker.getRemainingBudget(workspaceId);
    
    // Calculate budget impact
    let budgetImpact: 'low' | 'medium' | 'high' | 'critical';
    const percentOfRemaining = remainingBudget === Infinity ? 0 : (estimatedCost / remainingBudget);
    
    if (percentOfRemaining < 0.01) {
      budgetImpact = 'low';
    } else if (percentOfRemaining < 0.05) {
      budgetImpact = 'medium';
    } else if (percentOfRemaining < 0.20) {
      budgetImpact = 'high';
    } else {
      budgetImpact = 'critical';
    }
    
    // Decision logic
    if (remainingBudget === Infinity) {
      // No budget limit
      return {
        shouldProceed: true,
        reason: 'No budget limit configured',
        budgetImpact: 'low',
      };
    }
    
    if (estimatedCost > remainingBudget) {
      // Budget exceeded
      if (taskPriority === 'high') {
        // High priority: suggest cheaper model
        const cheapestModel = ModelRegistry.getCheapestModelForCapability('classification');
        return {
          shouldProceed: true,
          reason: 'High priority task - using cheapest model to stay within budget',
          suggestedModel: cheapestModel || undefined,
          suggestedChanges: ['Downgrade to cheapest available model', 'Consider batch processing'],
          budgetImpact: 'critical',
        };
      } else {
        // Low/medium priority: defer
        return {
          shouldProceed: false,
          reason: 'Budget exceeded - defer non-critical task',
          suggestedChanges: ['Queue for batch processing', 'Wait for budget reset', 'Reduce task scope'],
          budgetImpact: 'critical',
        };
      }
    }
    
    if (budgetImpact === 'critical' && taskPriority !== 'high') {
      // Approaching budget limit
      return {
        shouldProceed: true,
        reason: 'Approaching budget limit - consider optimization',
        suggestedChanges: ['Use batch processing for future tasks', 'Enable cost caching', 'Review task necessity'],
        budgetImpact: 'critical',
      };
    }
    
    // All good!
    return {
      shouldProceed: true,
      reason: 'Within budget',
      budgetImpact,
    };
  }

  /**
   * Find cheaper alternative models
   */
  private static findCheaperAlternatives(
    currentModel: ModelDefinition,
    estimatedTokens: number
  ): Array<{
    model: string;
    cost: number;
    qualityImpact: 'none' | 'minimal' | 'moderate' | 'significant';
    savings: number;
    savingsPercent: number;
  }> {
    const currentCost = this.calculateModelCost(currentModel, estimatedTokens);
    const allModels = ModelRegistry.getAllModels();
    
    const alternatives = allModels
      .filter(m => m.id !== currentModel.id)
      .map(m => {
        const cost = this.calculateModelCost(m, estimatedTokens);
        const savings = currentCost - cost;
        const savingsPercent = (savings / currentCost) * 100;
        
        // Estimate quality impact based on tier difference
        let qualityImpact: 'none' | 'minimal' | 'moderate' | 'significant';
        if (m.tier === currentModel.tier) {
          qualityImpact = 'none';
        } else if (m.tier === 'cost-effective' && currentModel.tier === 'reasoning') {
          qualityImpact = 'significant';
        } else if (m.tier === 'mini' && currentModel.tier === 'reasoning') {
          qualityImpact = 'significant';
        } else if (m.tier === 'general' && currentModel.tier === 'reasoning') {
          qualityImpact = 'minimal';
        } else {
          qualityImpact = 'moderate';
        }
        
        return {
          model: m.displayName,
          cost,
          qualityImpact,
          savings,
          savingsPercent,
        };
      })
      .filter(a => a.savings > 0) // Only cheaper alternatives
      .sort((a, b) => b.savings - a.savings) // Highest savings first
      .slice(0, 3); // Top 3
    
    return alternatives;
  }

  /**
   * Calculate cost for model + tokens
   */
  private static calculateModelCost(model: ModelDefinition, estimatedTokens: number): number {
    const inputTokens = estimatedTokens * 0.6;
    const outputTokens = estimatedTokens * 0.4;
    
    const inputCost = (inputTokens / 1000000) * model.pricing.input;
    const outputCost = (outputTokens / 1000000) * model.pricing.output;
    
    return inputCost + outputCost;
  }

  /**
   * Generate optimization recommendations
   */
  private static generateRecommendations(
    model: ModelDefinition,
    analysis: { complexity: string; requiresReasoning: boolean; estimatedTokens: number },
    workspaceId: string
  ): string[] {
    const recommendations: string[] = [];
    const remainingBudget = CostTracker.getRemainingBudget(workspaceId);
    const percentRemaining = remainingBudget === Infinity ? 100 : 
      (remainingBudget / (remainingBudget + CostTracker.getCurrentMonthSpend(workspaceId))) * 100;
    
    // Budget-based recommendations
    if (percentRemaining < 20) {
      recommendations.push('⚠️ Low budget remaining - consider batch processing for non-urgent tasks');
      recommendations.push('💡 Enable context caching to reduce costs on repeated queries');
    }
    
    // Model-specific recommendations
    if (model.tier === 'reasoning' && !analysis.requiresReasoning) {
      recommendations.push('💡 This task may not need reasoning model - consider GPT-4o or DeepSeek for savings');
    }
    
    if (model.capabilities.supportsBatch && analysis.complexity !== 'simple') {
      recommendations.push('💰 This model supports batch processing (50% discount) - queue if not urgent');
    }
    
    if (model.capabilities.supportsCaching && analysis.estimatedTokens > 10000) {
      recommendations.push('📦 Enable context caching for large prompts - saves on repeated inputs');
    }
    
    // General optimization tips
    if (analysis.estimatedTokens > 50000) {
      recommendations.push('📝 Consider breaking down large tasks into smaller chunks for better cost control');
    }
    
    return recommendations;
  }

  /**
   * Suggest batch processing candidates
   * Tasks that can wait and benefit from 50% discount
   */
  static findBatchCandidates(_workspaceId: string): Array<{
    taskId: string;
    estimatedSavings: number;
    recommendedDelay: string;
  }> {
    // TODO: Implement based on queued tasks
    // For now, return empty array
    return [];
  }

  /**
   * Calculate ROI for optimization strategy
   */
  static calculateOptimizationROI(_workspaceId: string): {
    currentMonthCost: number;
    projectedMonthCost: number;
    potentialSavings: number;
    optimizationOpportunities: string[];
  } {
    const currentCost = CostTracker.getCurrentMonthSpend(_workspaceId);
    
    // TODO: Analyze historical patterns to find optimization opportunities
    
    return {
      currentMonthCost: currentCost,
      projectedMonthCost: currentCost * 1.1, // Assume 10% growth
      potentialSavings: currentCost * 0.3, // Estimate 30% savings potential
      optimizationOpportunities: [
        'Enable batch processing for AutoPOAgent (50% savings)',
        'Use context caching for repeated analyses',
        'Downgrade simple classification tasks to DeepSeek',
      ],
    };
  }

  /**
   * Get optimization score for workspace
   * How well optimized is current usage?
   */
  static getOptimizationScore(_workspaceId: string): {
    score: number; // 0-100
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    insights: string[];
  } {
    // TODO: Implement based on historical data
    // For now, return placeholder
    
    const score = 75; // Placeholder
    let grade: 'A' | 'B' | 'C' | 'D' | 'F';
    
    if (score >= 90) grade = 'A';
    else if (score >= 80) grade = 'B';
    else if (score >= 70) grade = 'C';
    else if (score >= 60) grade = 'D';
    else grade = 'F';
    
    return {
      score,
      grade,
      insights: [
        'Good use of cost-effective models for simple tasks',
        'Consider enabling batch processing for non-urgent tasks',
        'Enable context caching for long prompts',
      ],
    };
  }
}

