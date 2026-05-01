import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { Agent } from '../models/Agent';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { AIDirectorMemoryService } from './AIDirectorMemoryService';
import { ToolEffectivenessService } from './ToolEffectivenessService';

/**
 * ✅ QUALITY PREDICTOR SERVICE
 * Predicts task quality BEFORE execution
 * Uses historical data + LLM reasoning
 */

interface QualityPrediction {
  score: number;           // 0-100
  level: 'excellent' | 'good' | 'fair' | 'poor';
  reasoning: string;
  confidence: 'high' | 'medium' | 'low';
  estimatedCost: number;   // USD
  estimatedTime: string;   // "8 minutes"
  factors: {
    pastPerformance: number;
    contextQuality: number;
    agentCapability: number;
  };
  shouldAutoRun: boolean;
}

export class QualityPredictorService {
  /**
   * Main prediction method
   */
  static async predictTaskQuality(
    taskTitle: string,
    taskDescription: string,
    assignedAgentId: string,
    workspaceId: string,
    qualityThreshold: number = 70
  ): Promise<QualityPrediction> {
    try {
      logger.info('🔮 Predicting task quality', {
        taskTitle,
        assignedAgentId,
        threshold: qualityThreshold,
      });

      // 1. Get historical performance data
      const historicalData = await this.getHistoricalPerformance(
        assignedAgentId,
        workspaceId
      );

      // 2. Analyze task context quality
      const contextScore = await this.analyzeTaskContext(
        taskTitle,
        taskDescription
      );

      // 3. Get agent capability score
      const agentScore = await this.getAgentCapability(assignedAgentId);

      // 4. Use LLM to predict quality
      const prediction = await this.llmPredictQuality(
        taskTitle,
        taskDescription,
        historicalData,
        contextScore,
        agentScore,
        workspaceId
      );

      // 5. Calculate if should auto-run
      const shouldAutoRun = prediction.score >= qualityThreshold;

      logger.info('✅ Quality prediction complete', {
        predictedScore: prediction.score,
        threshold: qualityThreshold,
        shouldAutoRun,
      });

      return {
        ...prediction,
        factors: {
          pastPerformance: historicalData.avgQuality,
          contextQuality: contextScore,
          agentCapability: agentScore,
        },
        shouldAutoRun,
      };
    } catch (error) {
      logger.error('❌ Quality prediction failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      // Return conservative prediction on error
      return {
        score: 50,
        level: 'fair',
        reasoning: 'Unable to predict quality due to insufficient data. Proceeding with caution.',
        confidence: 'low',
        estimatedCost: 1.0,
        estimatedTime: '10 minutes',
        factors: {
          pastPerformance: 50,
          contextQuality: 50,
          agentCapability: 50,
        },
        shouldAutoRun: false,
      };
    }
  }

  /**
   * Get historical performance of agent
   */
  private static async getHistoricalPerformance(
    agentId: string,
    _workspaceId: string
  ): Promise<{
    avgQuality: number;
    totalTasks: number;
    successRate: number;
    recentQuality: number;
  }> {
    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Get agent's completed tasks
    const completedTasks = await taskRepo.find({
      where: {
        assignedTo: { id: agentId },
        status: 'completed',
      },
      relations: ['assignedTo'],
      order: { completedAt: 'DESC' },
      take: 20, // Last 20 tasks
    });

    if (completedTasks.length === 0) {
      return {
        avgQuality: 60, // Default for new agents
        totalTasks: 0,
        successRate: 0,
        recentQuality: 60,
      };
    }

    // Get deliverables with quality scores
    const taskIds = completedTasks.map((t) => t.id);
    const deliverables = taskIds.length > 0 
      ? await deliverableRepo
          .createQueryBuilder('deliverable')
          .where('deliverable.taskId IN (:...taskIds)', { taskIds })
          .getMany()
      : [];

    const qualityScores = deliverables
      .filter((d) => d.qualityScore !== null && d.qualityScore !== undefined)
      .map((d) => d.qualityScore!);

    const avgQuality =
      qualityScores.length > 0
        ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
        : 60;

    // Recent quality (last 5 tasks)
    const recentScores = qualityScores.slice(0, 5);
    const recentQuality =
      recentScores.length > 0
        ? recentScores.reduce((sum, score) => sum + score, 0) / recentScores.length
        : avgQuality;

    const successRate = (completedTasks.length / (completedTasks.length + 1)) * 100;

    return {
      avgQuality: Math.round(avgQuality),
      totalTasks: completedTasks.length,
      successRate: Math.round(successRate),
      recentQuality: Math.round(recentQuality),
    };
  }

  /**
   * Analyze task context quality (how well-defined is the task?)
   */
  private static async analyzeTaskContext(
    title: string,
    description: string
  ): Promise<number> {
    // Simple heuristic-based scoring
    let score = 50; // Base score

    // Title quality
    if (title.length > 10 && title.length < 100) score += 10;
    if (title.includes('improve') || title.includes('analyze')) score += 5;

    // Description quality
    if (description.length > 50) score += 10;
    if (description.length > 200) score += 10;
    if (description.includes('because') || description.includes('reason')) score += 5;
    if (description.includes('goal') || description.includes('objective')) score += 5;

    // Context keywords
    const keywords = ['user', 'data', 'insight', 'analysis', 'interview', 'survey'];
    const hasKeywords = keywords.some((kw) => 
      description.toLowerCase().includes(kw) || title.toLowerCase().includes(kw)
    );
    if (hasKeywords) score += 10;

    return Math.min(Math.max(score, 0), 100);
  }

  /**
   * Get agent capability score
   */
  private static async getAgentCapability(agentId: string): Promise<number> {
    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({ where: { id: agentId } });

    if (!agent) return 50;

    // Score based on seniority
    const seniorityScores: Record<string, number> = {
      junior: 60,
      mid: 75,
      senior: 90,
    };

    return seniorityScores[agent.seniorityLevel] || 70;
  }

  /**
   * Use LLM to predict quality with reasoning
   */
  private static async llmPredictQuality(
    title: string,
    description: string,
    historicalData: {
      avgQuality: number;
      totalTasks: number;
      successRate: number;
      recentQuality: number;
    },
    contextScore: number,
    agentScore: number,
    workspaceId: string
  ): Promise<{
    score: number;
    level: 'excellent' | 'good' | 'fair' | 'poor';
    reasoning: string;
    confidence: 'high' | 'medium' | 'low';
    estimatedCost: number;
    estimatedTime: string;
  }> {
    const prompt = `You are an AI quality predictor for UX research tasks.

**Task to Predict:**
Title: "${title}"
Description: "${description}"

**Historical Data:**
- Agent's average quality: ${historicalData.avgQuality}/100
- Recent quality trend: ${historicalData.recentQuality}/100
- Total tasks completed: ${historicalData.totalTasks}
- Success rate: ${historicalData.successRate}%

**Context Analysis:**
- Task clarity score: ${contextScore}/100
- Agent capability score: ${agentScore}/100

**Your Task:**
Predict the quality of this task if executed now. Consider:
1. Is the task well-defined?
2. Does the agent have proven success in similar tasks?
3. Are recent results trending up or down?
4. Is this realistic to execute well?

Respond in JSON format:
{
  "score": 0-100,
  "level": "excellent|good|fair|poor",
  "reasoning": "2-3 sentence explanation",
  "confidence": "high|medium|low",
  "estimatedCost": 0.5-5.0,
  "estimatedTime": "X minutes"
}`;

    // ✅ UnifiedAIService - DeepSeek for simple prediction
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Quality prediction',
      taskDescription: 'Predict task quality score',
      workspaceId: workspaceId,
      systemPrompt: 'You are an expert at predicting task quality. Always respond with valid JSON.',
      userPrompt: prompt,
      priority: 'cost',
      temperature: 0.3,
      jsonMode: true,
    });
    const completion = { choices: [{ message: { content: aiResp.content } }], usage: { prompt_tokens: aiResp.inputTokens, completion_tokens: aiResp.outputTokens } } as any;

    const result = JSON.parse(completion.choices[0].message.content || '{}');

    return {
      score: Math.min(Math.max(result.score || 50, 0), 100),
      level: result.level || 'fair',
      reasoning: result.reasoning || 'Insufficient data for detailed prediction.',
      confidence: result.confidence || 'medium',
      estimatedCost: result.estimatedCost || 1.0,
      estimatedTime: result.estimatedTime || '10 minutes',
    };
  }

  /**
   * 📊 PREDICTION FEEDBACK LOOP
   * Records actual results and updates learning metrics
   * Called after task completion to improve future predictions
   */
  static async recordPredictionFeedback(params: {
    workspaceId: string;
    taskType: string;
    toolName?: string;
    agentId: string;
    agentName: string;
    predictedQuality: number;
    actualQuality: number;
    wasSuccessful: boolean;
    executionTimeMs: number;
    cost: number;
    retryCount: number;
  }): Promise<void> {
    const {
      workspaceId,
      taskType,
      toolName,
      agentId,
      agentName,
      predictedQuality,
      actualQuality,
      wasSuccessful,
      executionTimeMs,
      cost,
      retryCount,
    } = params;

    try {
      // 1. Update AI Director Memory with prediction accuracy
      await AIDirectorMemoryService.updatePredictionAccuracy(
        workspaceId,
        taskType,
        predictedQuality,
        actualQuality
      );

      // 2. Update agent insights
      await AIDirectorMemoryService.updateAgentInsight(
        workspaceId,
        agentId,
        agentName,
        actualQuality,
        taskType,
        wasSuccessful
      );

      // 3. Update tool effectiveness analytics
      if (toolName) {
        await ToolEffectivenessService.recordExecution({
          workspaceId,
          toolName,
          taskType,
          wasSuccessful,
          predictedQuality,
          actualQuality,
          executionTimeMs,
          cost,
          retryCount,
        });
      }

      // 4. Log the feedback
      const predictionError = Math.abs(predictedQuality - actualQuality);
      const wasAccurate = predictionError <= 15;

      logger.info('📊 Prediction feedback recorded', {
        workspaceId,
        taskType,
        toolName,
        predicted: predictedQuality,
        actual: actualQuality,
        error: predictionError,
        wasAccurate,
        wasSuccessful,
      });
    } catch (error) {
      logger.warn('⚠️ Failed to record prediction feedback', {
        error: error instanceof Error ? error.message : 'Unknown',
        workspaceId,
        taskType,
      });
    }
  }

  /**
   * Get adjusted quality threshold based on historical accuracy
   * Uses tool effectiveness data to adjust thresholds dynamically
   */
  static async getAdjustedThreshold(
    workspaceId: string,
    baseThreshold: number,
    toolName?: string
  ): Promise<number> {
    if (!toolName) {
      return baseThreshold;
    }

    try {
      // Get threshold adjustment from tool effectiveness data
      const adjustment = await ToolEffectivenessService.getQualityThresholdAdjustment(
        workspaceId,
        toolName
      );

      // Apply adjustment (capped at +/- 10 points)
      const adjustedThreshold = baseThreshold + adjustment;

      logger.debug('🎯 Adjusted quality threshold', {
        baseThreshold,
        adjustment,
        adjustedThreshold,
        toolName,
      });

      return Math.max(40, Math.min(95, adjustedThreshold)); // Keep within reasonable bounds
    } catch (error) {
      return baseThreshold;
    }
  }

  /**
   * Get prediction accuracy stats for a workspace
   */
  static async getPredictionStats(workspaceId: string): Promise<{
    overallAccuracy: number;
    avgPredictionError: number;
    totalPredictions: number;
    byTaskType: Record<string, { accuracy: number; avgError: number; count: number }>;
  }> {
    const memory = await AIDirectorMemoryService.getMemory(workspaceId);
    const metrics = memory.learningMetrics;

    const byTaskType: Record<string, { accuracy: number; avgError: number; count: number }> = {};

    if (metrics.predictionsByTaskType) {
      for (const [taskType, data] of Object.entries(metrics.predictionsByTaskType)) {
        byTaskType[taskType] = {
          accuracy: data.total > 0 ? (data.accurate / data.total) * 100 : 0,
          avgError: data.avgError,
          count: data.total,
        };
      }
    }

    return {
      overallAccuracy: metrics.avgPredictionAccuracy || 0,
      avgPredictionError: 0, // Would need to track this separately
      totalPredictions: metrics.totalPredictions || 0,
      byTaskType,
    };
  }
}

