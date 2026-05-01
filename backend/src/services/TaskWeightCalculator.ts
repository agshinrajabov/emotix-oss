import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { ModelSelector } from './ModelSelector';
import { logger } from '../config/logger';

/**
 * Task Weight Calculator
 * 
 * Calculates task "weight" (complexity × resource usage × business value)
 * Used for fair usage limits and pricing
 * 
 * Weight Factors:
 * - Complexity (model used): 0.5 - 5.0
 * - Token usage: 0.5 - 10.0
 * - Tools used: 1.0 - 3.0
 * 
 * Final weight: Product of all factors (0.1 - 100.0)
 */
export class TaskWeightCalculator {
  /**
   * Estimate task weight BEFORE execution
   * Used for usage limit checking
   */
  static async estimateWeight(taskData: Partial<Task>, agent?: Agent): Promise<number> {
    try {
      // 1. Estimate model complexity weight
      const modelWeight = await this.estimateModelWeight(taskData, agent);
      
      // 2. Estimate token usage weight
      const tokenWeight = this.estimateTokenWeight(taskData);
      
      // 3. Predict tool usage weight
      const toolWeight = this.predictToolWeight(taskData);
      
      // 4. Calculate final weight
      const rawWeight = modelWeight * tokenWeight * toolWeight;
      
      // 5. Normalize to reasonable range (0.1 - 100.0)
      const normalizedWeight = Math.min(Math.max(rawWeight, 0.1), 100.0);
      
      // 6. Round to 1 decimal
      const finalWeight = Math.round(normalizedWeight * 10) / 10;
      
      logger.info('📊 Task weight estimated', {
        taskTitle: taskData.title?.substring(0, 50),
        modelWeight,
        tokenWeight,
        toolWeight,
        rawWeight,
        finalWeight,
      });
      
      return finalWeight;
    } catch (error) {
      logger.error('Failed to estimate task weight', {
        error: error instanceof Error ? error.message : 'Unknown',
        taskTitle: taskData.title,
      });
      
      // Fallback: medium weight
      return 5.0;
    }
  }
  
  /**
   * Calculate ACTUAL weight after execution
   * Used for analytics and quota tracking
   */
  static calculateActualWeight(
    task: Task,
    actualModel: string,
    actualTokens: number,
    actualTools: string[]
  ): number {
    try {
      // 1. Model complexity weight
      const modelWeight = this.getModelComplexityWeight(actualModel, task);
      
      // 2. Actual token weight
      const tokenWeight = this.getTokenWeight(actualTokens);
      
      // 3. Actual tool weight
      const toolWeight = this.getToolWeight(actualTools);
      
      // 4. Calculate final weight
      const rawWeight = modelWeight * tokenWeight * toolWeight;
      
      // 5. Normalize
      const normalizedWeight = Math.min(Math.max(rawWeight, 0.1), 100.0);
      
      // 6. Round
      const finalWeight = Math.round(normalizedWeight * 10) / 10;
      
      logger.info('📊 Task weight calculated', {
        taskId: task.id,
        taskTitle: task.title.substring(0, 50),
        actualModel,
        actualTokens,
        actualTools,
        modelWeight,
        tokenWeight,
        toolWeight,
        finalWeight,
      });
      
      return finalWeight;
    } catch (error) {
      logger.error('Failed to calculate task weight', {
        error: error instanceof Error ? error.message : 'Unknown',
        taskId: task.id,
      });
      
      // Fallback
      return 5.0;
    }
  }
  
  // ============================================
  // ESTIMATION HELPERS (Before execution)
  // ============================================
  
  /**
   * Estimate model weight based on task complexity analysis
   */
  private static async estimateModelWeight(taskData: Partial<Task>, agent?: Agent): Promise<number> {
    // Try to get intelligent model selection
    if (taskData.title && taskData.description) {
      const taskObject = taskData as Task;
      const modelSelection = await ModelSelector.selectModel(taskObject, agent);
      const estimatedModel = modelSelection.model;
      
      return this.getModelComplexityWeight(estimatedModel, taskObject);
    }
    
    // Fallback: medium weight
    return 2.0;
  }
  
  /**
   * Estimate token usage based on task description
   */
  private static estimateTokenWeight(taskData: Partial<Task>): number {
    const text = `${taskData.title || ''} ${taskData.description || ''}`.toLowerCase();
    
    // 🔍 AI Survey detection (VERY high token usage!)
    if (text.includes('survey') && text.match(/\d+\s*response/)) {
      const responseMatch = text.match(/(\d+)\s*response/);
      const responses = responseMatch ? parseInt(responseMatch[1]) : 10;
      
      // ~10K tokens per response
      const estimatedTokens = responses * 10_000;
      return this.getTokenWeight(estimatedTokens);
    }
    
    // 🎤 AI Interview detection
    if (text.includes('interview')) {
      const interviewMatch = text.match(/(\d+)\s*interview/);
      const interviews = interviewMatch ? parseInt(interviewMatch[1]) : 1;
      
      // ~8K tokens per interview
      const estimatedTokens = interviews * 8_000;
      return this.getTokenWeight(estimatedTokens);
    }
    
    // 🎨 Visual deliverable detection
    if (text.includes('wireframe') || text.includes('diagram') || text.includes('flow')) {
      const countMatch = text.match(/(\d+)\s*(wireframe|diagram|flow)/);
      const count = countMatch ? parseInt(countMatch[1]) : 1;
      
      // ~8K tokens per visual
      const estimatedTokens = count * 8_000;
      return this.getTokenWeight(estimatedTokens);
    }
    
    // 📊 Analysis/Research tasks
    if (text.includes('analyze') || text.includes('research') || text.includes('competitor')) {
      const descLength = (taskData.description || '').length;
      const baseTokens = descLength * 1.3; // ~1.3 tokens per char
      
      // Research tasks use 3-5x tokens
      const estimatedTokens = baseTokens * 4;
      return this.getTokenWeight(estimatedTokens);
    }
    
    // Default: ~5K tokens for medium task
    return this.getTokenWeight(5_000);
  }
  
  /**
   * Predict tool usage based on keywords
   */
  private static predictToolWeight(taskData: Partial<Task>): number {
    const text = `${taskData.title || ''} ${taskData.description || ''}`.toLowerCase();
    const tools: string[] = [];
    
    // Detect likely tools
    if (text.includes('survey')) tools.push('create_ai_survey');
    if (text.includes('interview')) tools.push('conduct_ai_interview');
    if (text.includes('wireframe')) tools.push('create_wireframe');
    if (text.includes('journey')) tools.push('create_journey_map');
    if (text.includes('flow')) tools.push('create_user_flow');
    if (text.includes('competitor')) tools.push('analyze_competitors');
    if (text.includes('chart') || text.includes('graph')) tools.push('visualize_data');
    if (text.includes('search') || text.includes('research')) tools.push('web_search');
    
    return this.getToolWeight(tools);
  }
  
  // ============================================
  // WEIGHT CALCULATION HELPERS
  // ============================================
  
  /**
   * Get model complexity weight
   */
  private static getModelComplexityWeight(model: string, task: Partial<Task>): number {
    const baseWeights: Record<string, number> = {
      'gpt-3.5-turbo': 0.5,   // Cheapest
      'gpt-4o-mini': 2.0,     // Mid-tier
      'gpt-4o': 5.0,          // Premium
    };
    
    let weight = baseWeights[model] || 2.0;
    
    // Multipliers
    if (task.priority === 'urgent' || task.priority === 'high') {
      weight *= 1.5; // High priority = higher weight
    }
    
    if (task.status === 'blocked') {
      weight *= 1.3; // Blocked = complexity
    }
    
    return weight;
  }
  
  /**
   * Get token weight (logarithmic scaling)
   */
  private static getTokenWeight(tokens: number): number {
    if (tokens < 2_000) return 0.5;      // Tiny
    if (tokens < 10_000) return 1.0;     // Small
    if (tokens < 50_000) return 2.0;     // Medium
    if (tokens < 100_000) return 4.0;    // Large
    if (tokens < 500_000) return 8.0;    // Very large
    return 10.0;                         // Mega (AI surveys)
  }
  
  /**
   * Get tool weight (based on tool complexity)
   */
  private static getToolWeight(tools: string[]): number {
    if (tools.length === 0) return 1.0;
    
    const toolWeights: Record<string, number> = {
      // Simple tools
      'send_message': 1.0,
      'request_approval': 1.0,
      
      // Research tools
      'web_search': 1.5,
      'conduct_ai_interview': 2.0,
      'analyze_competitors': 2.0,
      
      // Visual tools
      'create_wireframe': 2.0,
      'create_journey_map': 2.0,
      'create_user_flow': 2.0,
      'visualize_data': 1.5,
      'create_mind_map': 1.5,
      
      // Expensive tools
      'create_ai_survey': 3.0,  // Most expensive (many LLM calls)
      'organize_meeting': 2.5,  // Multi-agent coordination
    };
    
    // Take MAX tool weight (most expensive tool)
    const maxWeight = Math.max(...tools.map(t => toolWeights[t] || 1.0));
    
    // Add bonus for multiple tools (complexity)
    const multiToolBonus = tools.length > 2 ? 1.2 : 1.0;
    
    return maxWeight * multiToolBonus;
  }
}

