import { AppDataSource } from '../config/database';
import { AIDirectorMemory, DirectorDecision, AgentInsight, ProjectContextItem } from '../models/AIDirectorMemory';
import { logger } from '../config/logger';

/**
 * AIDirectorMemoryService
 * Handles persistent storage for AI Director memory
 *
 * Previously stored in-memory (Map<workspaceId, DirectorMemory>)
 * Now persisted to PostgreSQL for durability across server restarts
 */
export class AIDirectorMemoryService {
  private static memoryCache: Map<string, AIDirectorMemory> = new Map();
  private static readonly CACHE_TTL_MS = 60000; // 1 minute cache
  private static lastCacheUpdate: Map<string, number> = new Map();

  /**
   * Get or create memory for a workspace
   */
  static async getMemory(workspaceId: string): Promise<AIDirectorMemory> {
    // Check cache first
    const cached = this.memoryCache.get(workspaceId);
    const lastUpdate = this.lastCacheUpdate.get(workspaceId) || 0;

    if (cached && (Date.now() - lastUpdate) < this.CACHE_TTL_MS) {
      return cached;
    }

    const repo = AppDataSource.getRepository(AIDirectorMemory);
    let memory = await repo.findOne({ where: { workspaceId } });

    if (!memory) {
      memory = repo.create({
        workspaceId,
        recentDecisions: [],
        agentInsights: [],
        projectContext: [],
        currentApproach: 'thorough',
        lastCycleSummary: null,
        cycleCount: 0,
        learningMetrics: {},
      });
      await repo.save(memory);
      logger.info('💾 Created new AI Director memory', { workspaceId });
    }

    // Update cache
    this.memoryCache.set(workspaceId, memory);
    this.lastCacheUpdate.set(workspaceId, Date.now());

    return memory;
  }

  /**
   * Save memory to database
   */
  static async saveMemory(memory: AIDirectorMemory): Promise<void> {
    const repo = AppDataSource.getRepository(AIDirectorMemory);
    await repo.save(memory);

    // Update cache
    this.memoryCache.set(memory.workspaceId, memory);
    this.lastCacheUpdate.set(memory.workspaceId, Date.now());
  }

  /**
   * Add a decision to memory (FIFO, max 20)
   */
  static async addDecision(workspaceId: string, decision: Omit<DirectorDecision, 'id' | 'timestamp'>): Promise<void> {
    const memory = await this.getMemory(workspaceId);

    const newDecision: DirectorDecision = {
      id: `decision_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      ...decision,
    };

    memory.recentDecisions.unshift(newDecision);

    // Keep only last 20 decisions
    if (memory.recentDecisions.length > 20) {
      memory.recentDecisions = memory.recentDecisions.slice(0, 20);
    }

    await this.saveMemory(memory);
  }

  /**
   * Update agent insight (running averages)
   */
  static async updateAgentInsight(
    workspaceId: string,
    agentId: string,
    agentName: string,
    qualityScore: number,
    taskType: string,
    wasSuccessful: boolean
  ): Promise<void> {
    const memory = await this.getMemory(workspaceId);

    let insight = memory.agentInsights.find(i => i.agentId === agentId);

    if (!insight) {
      insight = {
        agentId,
        agentName,
        strengths: [],
        notes: [],
        preferredTaskTypes: [],
        avgQuality: qualityScore,
        totalTasks: 1,
        successRate: wasSuccessful ? 100 : 0,
      };
      memory.agentInsights.push(insight);
    } else {
      // Update running average quality
      insight.avgQuality = (insight.avgQuality * insight.totalTasks + qualityScore) / (insight.totalTasks + 1);
      insight.totalTasks++;

      // Update success rate
      const previousSuccesses = (insight.successRate / 100) * (insight.totalTasks - 1);
      const newSuccesses = previousSuccesses + (wasSuccessful ? 1 : 0);
      insight.successRate = (newSuccesses / insight.totalTasks) * 100;

      // Track preferred task types
      if (!insight.preferredTaskTypes.includes(taskType)) {
        insight.preferredTaskTypes.push(taskType);
      }
    }

    await this.saveMemory(memory);
  }

  /**
   * Update prediction accuracy metrics
   */
  static async updatePredictionAccuracy(
    workspaceId: string,
    taskType: string,
    predictedQuality: number,
    actualQuality: number
  ): Promise<void> {
    const memory = await this.getMemory(workspaceId);

    const error = Math.abs(predictedQuality - actualQuality);
    const wasAccurate = error <= 15; // Within 15 points is considered accurate

    // Update overall metrics
    const metrics = memory.learningMetrics;
    metrics.totalPredictions = (metrics.totalPredictions || 0) + 1;
    metrics.accuratePredictions = (metrics.accuratePredictions || 0) + (wasAccurate ? 1 : 0);
    metrics.avgPredictionAccuracy = (metrics.accuratePredictions / metrics.totalPredictions) * 100;

    // Update per-task-type metrics
    if (!metrics.predictionsByTaskType) {
      metrics.predictionsByTaskType = {};
    }

    if (!metrics.predictionsByTaskType[taskType]) {
      metrics.predictionsByTaskType[taskType] = { total: 0, accurate: 0, avgError: 0 };
    }

    const typeMetrics = metrics.predictionsByTaskType[taskType];
    typeMetrics.avgError = (typeMetrics.avgError * typeMetrics.total + error) / (typeMetrics.total + 1);
    typeMetrics.total++;
    if (wasAccurate) typeMetrics.accurate++;

    memory.learningMetrics = metrics;
    await this.saveMemory(memory);

    logger.debug('📊 Prediction accuracy updated', {
      workspaceId,
      taskType,
      predicted: predictedQuality,
      actual: actualQuality,
      error,
      wasAccurate,
      overallAccuracy: metrics.avgPredictionAccuracy,
    });
  }

  /**
   * Update project context
   */
  static async updateProjectContext(workspaceId: string, context: ProjectContextItem): Promise<void> {
    const memory = await this.getMemory(workspaceId);

    const existingIndex = memory.projectContext.findIndex(c => c.projectId === context.projectId);

    if (existingIndex >= 0) {
      memory.projectContext[existingIndex] = context;
    } else {
      memory.projectContext.push(context);
      // Keep max 10 projects in context
      if (memory.projectContext.length > 10) {
        memory.projectContext = memory.projectContext.slice(-10);
      }
    }

    await this.saveMemory(memory);
  }

  /**
   * Update cycle summary
   */
  static async updateCycleSummary(workspaceId: string, summary: string): Promise<void> {
    const memory = await this.getMemory(workspaceId);
    memory.lastCycleSummary = summary;
    memory.cycleCount++;
    await this.saveMemory(memory);
  }

  /**
   * Update operational approach
   */
  static async updateApproach(
    workspaceId: string,
    approach: 'thorough' | 'efficient' | 'supportive' | 'quality-focused'
  ): Promise<void> {
    const memory = await this.getMemory(workspaceId);
    memory.currentApproach = approach;
    await this.saveMemory(memory);
  }

  /**
   * Get prediction accuracy for a task type
   */
  static async getTaskTypePredictionAccuracy(workspaceId: string, taskType: string): Promise<number> {
    const memory = await this.getMemory(workspaceId);
    const typeMetrics = memory.learningMetrics.predictionsByTaskType?.[taskType];

    if (!typeMetrics || typeMetrics.total < 5) {
      return 70; // Default if not enough data
    }

    return (typeMetrics.accurate / typeMetrics.total) * 100;
  }

  /**
   * Clear cache for a workspace
   */
  static clearCache(workspaceId?: string): void {
    if (workspaceId) {
      this.memoryCache.delete(workspaceId);
      this.lastCacheUpdate.delete(workspaceId);
    } else {
      this.memoryCache.clear();
      this.lastCacheUpdate.clear();
    }
  }
}
