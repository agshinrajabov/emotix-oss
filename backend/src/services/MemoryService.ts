import { AppDataSource } from '../config/database';
import { AgentMemory, MemoryType, MemoryCategory } from '../models/AgentMemory';
import { Agent as AgentModel } from '../models/Agent';
import { Workspace } from '../models/Workspace';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { EmbeddingService } from './EmbeddingService';
import { logger } from '../config/logger';
import { LessThan, In } from 'typeorm';

/**
 * MemoryService
 * Manages agent memory storage, retrieval, and semantic search
 * Enables agents to learn from past experiences
 */
export class MemoryService {
  /**
   * Create a new memory with automatic embedding generation
   */
  static async createMemory(params: {
    agent: AgentModel;
    workspace: Workspace;
    memoryType: MemoryType;
    title: string;
    content: string;
    summary?: string;
    category: MemoryCategory;
    tags?: string[];
    sourceProject?: Project;
    sourceTask?: Task;
    relatedContext?: any;
    importance?: number;
    confidence?: number;
    learningSource?: 'automatic' | 'manual' | 'feedback' | 'approval';
    outcome?: any;
  }): Promise<AgentMemory> {
    const memoryRepo = AppDataSource.getRepository(AgentMemory);

    try {
      logger.info('Creating new agent memory', {
        agentId: params.agent.id,
        memoryType: params.memoryType,
        title: params.title,
      });

      // Generate embedding for semantic search
      const embedding = await EmbeddingService.generateEmbedding(
        `${params.title}\n\n${params.content}`,
        {
          userId: params.workspace.owner?.id,
          workspaceId: params.workspace.id,
          agentId: params.agent.id,
        }
      );

      // Create memory
      const memory = memoryRepo.create({
        agent: params.agent,
        workspace: params.workspace,
        memoryType: params.memoryType,
        title: params.title,
        content: params.content,
        summary: params.summary,
        embedding,
        category: params.category,
        tags: params.tags || [],
        sourceProject: params.sourceProject,
        sourceTask: params.sourceTask,
        relatedContext: params.relatedContext,
        importance: params.importance !== undefined ? params.importance : 0.5,
        confidence: params.confidence !== undefined ? params.confidence : 0.8,
        learningSource: params.learningSource || 'automatic',
        outcome: params.outcome,
      });

      await memoryRepo.save(memory);

      logger.info('Agent memory created successfully', {
        memoryId: memory.id,
        agentId: params.agent.id,
        embeddingDimensions: embedding.length,
      });

      return memory;
    } catch (error) {
      logger.error('Failed to create agent memory', {
        agentId: params.agent.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Recall relevant memories for a given context using semantic search
   */
  static async recallMemories(params: {
    agent: AgentModel;
    query: string; // Context/question to search for
    memoryTypes?: MemoryType[];
    categories?: MemoryCategory[];
    tags?: string[];
    limit?: number;
    minSimilarity?: number; // Minimum cosine similarity threshold
    includeArchived?: boolean;
  }): Promise<Array<AgentMemory & { similarity: number; relevance: number }>> {
    const memoryRepo = AppDataSource.getRepository(AgentMemory);

    try {
      logger.info('Recalling memories', {
        agentId: params.agent.id,
        query: params.query.substring(0, 100),
        limit: params.limit || 5,
      });

      // Build query filters
      const whereClause: any = {
        agent: { id: params.agent.id },
        isArchived: params.includeArchived === true ? undefined : false,
      };

      if (params.memoryTypes && params.memoryTypes.length > 0) {
        whereClause.memoryType = In(params.memoryTypes);
      }

      if (params.categories && params.categories.length > 0) {
        whereClause.category = In(params.categories);
      }

      // Fetch candidate memories
      let memories = await memoryRepo.find({
        where: whereClause,
        relations: ['agent', 'workspace', 'sourceProject', 'sourceTask'],
      });

      // Filter by tags if specified
      if (params.tags && params.tags.length > 0) {
        memories = memories.filter((memory) =>
          params.tags!.some((tag) => memory.tags.includes(tag))
        );
      }

      // Filter memories with embeddings only
      const memoriesWithEmbeddings = memories.filter((m) => m.embedding && m.embedding.length > 0);

      if (memoriesWithEmbeddings.length === 0) {
        logger.debug('No memories with embeddings found', {
          agentId: params.agent.id,
        });
        return [];
      }

      // 🔒 GRACEFUL DEGRADATION: Check if embedding service is available
      const embeddingAvailable = await EmbeddingService.isAvailable();
      if (!embeddingAvailable) {
        logger.warn('⚠️ Embedding service unavailable - skipping memory recall', {
          agentId: params.agent.id,
          reason: 'quota_exhausted_or_service_down',
        });
        return []; // Return empty instead of failing
      }

      // Generate query embedding (with graceful degradation)
      let queryEmbedding: number[];
      try {
        queryEmbedding = await EmbeddingService.generateEmbedding(
          params.query,
          {
            userId: params.agent.workspace?.owner?.id,
            workspaceId: params.agent.workspace?.id,
            agentId: params.agent.id,
          }
        );
      } catch (embeddingError) {
        // 🔒 GRACEFUL DEGRADATION: Log but don't fail the entire operation
        logger.warn('⚠️ Failed to generate query embedding - skipping memory recall', {
          agentId: params.agent.id,
          error: embeddingError instanceof Error ? embeddingError.message : 'Unknown',
        });
        return []; // Continue without memories rather than failing the task
      }

      // Safety check: empty embedding means service degradation
      if (!queryEmbedding || queryEmbedding.length === 0) {
        logger.warn('⚠️ Empty embedding received - skipping memory recall', {
          agentId: params.agent.id,
        });
        return [];
      }

      // Calculate similarities
      const memoriesWithScores = memoriesWithEmbeddings.map((memory) => {
        const similarity = EmbeddingService.cosineSimilarity(queryEmbedding, memory.embedding!);
        const relevance = memory.calculateRelevance();
        
        // Combined score: semantic similarity (70%) + relevance (30%)
        const combinedScore = similarity * 0.7 + relevance * 0.3;

        return {
          ...memory,
          similarity,
          relevance,
          combinedScore,
        };
      });

      // Filter by minimum similarity
      const minSimilarity = params.minSimilarity || 0.6;
      const filteredMemories = memoriesWithScores.filter((m) => m.similarity >= minSimilarity);

      // Sort by combined score and limit results
      const topMemories = filteredMemories
        .sort((a, b) => b.combinedScore - a.combinedScore)
        .slice(0, params.limit || 5);

      // Update access tracking
      await Promise.all(
        topMemories.map(async (memory) => {
          // Manual update instead of recordAccess() method (TypeORM returns plain objects, not class instances)
          memory.accessCount = (memory.accessCount || 0) + 1;
          memory.lastAccessedAt = new Date();
          await memoryRepo.save(memory);
        })
      );

      logger.info('Memories recalled successfully', {
        agentId: params.agent.id,
        totalCandidates: memories.length,
        withEmbeddings: memoriesWithEmbeddings.length,
        afterFiltering: filteredMemories.length,
        returned: topMemories.length,
      });

      return topMemories as unknown as Array<AgentMemory & { similarity: number; relevance: number }>;
    } catch (error) {
      logger.error('Failed to recall memories', {
        agentId: params.agent.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Learn from a completed task (automatic learning)
   */
  static async learnFromTask(params: {
    agent: AgentModel;
    workspace: Workspace;
    task: Task;
    insights: string[];
    outcome?: {
      success?: boolean;
      metrics?: Record<string, number>;
      userSatisfaction?: number;
    };
  }): Promise<AgentMemory[]> {
    const memories: AgentMemory[] = [];

    try {
      logger.info('Learning from task', {
        agentId: params.agent.id,
        taskId: params.task.id,
        insightsCount: params.insights.length,
      });

      // Create a memory for each insight
      for (const insight of params.insights) {
        const memory = await this.createMemory({
          agent: params.agent,
          workspace: params.workspace,
          memoryType: 'task_pattern',
          title: `Learning from: ${params.task.title}`,
          content: insight,
          summary: insight.substring(0, 200),
          category: this.categorizeLearning(insight),
          tags: this.extractTags(insight),
          sourceTask: params.task,
          sourceProject: params.task.project,
          relatedContext: {
            taskTitle: params.task.title,
            taskDescription: params.task.description,
            projectName: params.task.project?.name,
          },
          importance: this.calculateImportance(insight, params.outcome),
          confidence: 0.8,
          learningSource: 'automatic',
          outcome: params.outcome,
        });

        memories.push(memory);
      }

      logger.info('Task learning completed', {
        agentId: params.agent.id,
        taskId: params.task.id,
        memoriesCreated: memories.length,
      });

      return memories;
    } catch (error) {
      logger.error('Failed to learn from task', {
        agentId: params.agent.id,
        taskId: params.task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Learn from approval/rejection feedback
   */
  static async learnFromFeedback(params: {
    agent: AgentModel;
    workspace: Workspace;
    task: Task;
    approved: boolean;
    feedback?: string;
    reviewerAgent?: AgentModel;
  }): Promise<AgentMemory | null> {
    try {
      if (!params.feedback) {
        return null;
      }

      logger.info('Learning from feedback', {
        agentId: params.agent.id,
        taskId: params.task.id,
        approved: params.approved,
      });

      const memory = await this.createMemory({
        agent: params.agent,
        workspace: params.workspace,
        memoryType: 'feedback',
        title: params.approved
          ? `Approval feedback on: ${params.task.title}`
          : `Rejection feedback on: ${params.task.title}`,
        content: params.feedback,
        summary: params.feedback.substring(0, 200),
        category: 'general',
        tags: params.approved ? ['approved', 'positive'] : ['rejected', 'improvement'],
        sourceTask: params.task,
        sourceProject: params.task.project,
        relatedContext: {
          approved: params.approved,
          reviewerName: params.reviewerAgent?.name,
          taskTitle: params.task.title,
        },
        importance: params.approved ? 0.6 : 0.9, // Rejections are more important to learn from
        confidence: 0.9,
        learningSource: 'feedback',
        outcome: {
          success: params.approved,
        },
      });

      return memory;
    } catch (error) {
      logger.error('Failed to learn from feedback', {
        agentId: params.agent.id,
        taskId: params.task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Get memory statistics for an agent
   */
  static async getMemoryStats(agentId: string): Promise<{
    totalMemories: number;
    byType: Record<MemoryType, number>;
    byCategory: Record<MemoryCategory, number>;
    avgImportance: number;
    avgConfidence: number;
    totalAccesses: number;
    recentLearnings: number; // Last 7 days
  }> {
    const memoryRepo = AppDataSource.getRepository(AgentMemory);

    const memories = await memoryRepo.find({
      where: {
        agent: { id: agentId },
        isArchived: false,
      },
    });

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const byType: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let totalImportance = 0;
    let totalConfidence = 0;
    let totalAccesses = 0;
    let recentLearnings = 0;

    memories.forEach((memory) => {
      byType[memory.memoryType] = (byType[memory.memoryType] || 0) + 1;
      byCategory[memory.category] = (byCategory[memory.category] || 0) + 1;
      totalImportance += memory.importance;
      totalConfidence += memory.confidence;
      totalAccesses += memory.accessCount;

      if (memory.createdAt >= sevenDaysAgo) {
        recentLearnings++;
      }
    });

    return {
      totalMemories: memories.length,
      byType: byType as Record<MemoryType, number>,
      byCategory: byCategory as Record<MemoryCategory, number>,
      avgImportance: memories.length > 0 ? totalImportance / memories.length : 0,
      avgConfidence: memories.length > 0 ? totalConfidence / memories.length : 0,
      totalAccesses,
      recentLearnings,
    };
  }

  /**
   * Archive old or low-relevance memories
   */
  static async archiveOldMemories(params: {
    agentId: string;
    olderThanDays?: number;
    maxRelevanceThreshold?: number;
  }): Promise<number> {
    const memoryRepo = AppDataSource.getRepository(AgentMemory);

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - (params.olderThanDays || 90));

    const oldMemories = await memoryRepo.find({
      where: {
        agent: { id: params.agentId },
        createdAt: LessThan(cutoffDate),
        isArchived: false,
      },
    });

    let archivedCount = 0;

    for (const memory of oldMemories) {
      const relevance = memory.calculateRelevance();
      if (relevance < (params.maxRelevanceThreshold || 0.2)) {
        memory.archive();
        await memoryRepo.save(memory);
        archivedCount++;
      }
    }

    logger.info('Archived old memories', {
      agentId: params.agentId,
      archivedCount,
      totalChecked: oldMemories.length,
    });

    return archivedCount;
  }

  /**
   * Helper: Categorize learning based on content
   */
  private static categorizeLearning(content: string): MemoryCategory {
    const lowerContent = content.toLowerCase();

    if (lowerContent.includes('research') || lowerContent.includes('user')) {
      return 'ux_research';
    }
    if (lowerContent.includes('design') || lowerContent.includes('wireframe')) {
      return 'design';
    }
    if (lowerContent.includes('usability') || lowerContent.includes('accessibility')) {
      return 'usability';
    }
    if (lowerContent.includes('feedback') || lowerContent.includes('satisfaction')) {
      return 'user_feedback';
    }
    if (lowerContent.includes('metric') || lowerContent.includes('conversion')) {
      return 'metrics';
    }

    return 'general';
  }

  /**
   * Helper: Extract relevant tags from content
   */
  private static extractTags(content: string): string[] {
    const tags: string[] = [];
    const lowerContent = content.toLowerCase();

    const tagMap: Record<string, string[]> = {
      checkout: ['checkout', 'payment', 'purchase'],
      mobile: ['mobile', 'responsive', 'ios', 'android'],
      accessibility: ['accessibility', 'a11y', 'wcag'],
      performance: ['performance', 'speed', 'optimization'],
      ux: ['ux', 'user experience', 'usability'],
      conversion: ['conversion', 'cro', 'funnel'],
    };

    Object.entries(tagMap).forEach(([tag, keywords]) => {
      if (keywords.some((keyword) => lowerContent.includes(keyword))) {
        tags.push(tag);
      }
    });

    return tags;
  }

  /**
   * Helper: Calculate importance based on outcome
   */
  private static calculateImportance(
    _insight: string,
    outcome?: { success?: boolean; metrics?: Record<string, number> }
  ): number {
    let importance = 0.5;

    // Increase importance if outcome is successful
    if (outcome?.success === true) {
      importance += 0.2;
    } else if (outcome?.success === false) {
      importance += 0.3; // Failures are more important to learn from
    }

    // Increase importance if metrics show significant impact
    if (outcome?.metrics) {
      const hasSignificantMetrics = Object.values(outcome.metrics).some(
        (value) => Math.abs(value) > 10
      );
      if (hasSignificantMetrics) {
        importance += 0.2;
      }
    }

    // Cap at 1.0
    return Math.min(importance, 1.0);
  }
}

