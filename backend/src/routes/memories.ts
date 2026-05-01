import { Router, Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { AgentMemory } from '../models/AgentMemory';
import { Agent } from '../models/Agent';
import { authenticate } from '../middleware/auth';
import { logger } from '../config/logger';
import { MemoryService } from '../services/MemoryService';
import { z } from 'zod';

const router = Router();

// Validation schemas
const createMemorySchema = z.object({
  agentId: z.string().uuid(),
  memoryType: z.enum(['project_insight', 'task_pattern', 'decision', 'feedback', 'best_practice']),
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  summary: z.string().optional(),
  category: z.enum(['ux_research', 'design', 'usability', 'user_feedback', 'metrics', 'general']),
  tags: z.array(z.string()).optional(),
  importance: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1).optional(),
  relatedContext: z.any().optional(),
});

const searchMemoriesSchema = z.object({
  agentId: z.string().uuid(),
  query: z.string().min(1),
  memoryTypes: z.array(z.string()).optional(),
  categories: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  limit: z.number().min(1).max(20).optional(),
  minSimilarity: z.number().min(0).max(1).optional(),
});

/**
 * GET /api/memories/agents/:agentId
 * Get all memories for a specific agent
 */
router.get('/agents/:agentId', authenticate, async (req: Request, res: Response) => {
  try {
    const { agentId } = req.params;
    const { 
      memoryType, 
      category, 
      limit = 50, 
      offset = 0,
      includeArchived = false 
    } = req.query;

    const memoryRepo = AppDataSource.getRepository(AgentMemory);

    const whereClause: any = {
      agent: { id: agentId },
      isArchived: includeArchived === 'true' ? undefined : false,
    };

    if (memoryType) {
      whereClause.memoryType = memoryType;
    }

    if (category) {
      whereClause.category = category;
    }

    const [memories, total] = await memoryRepo.findAndCount({
      where: whereClause,
      relations: ['agent', 'workspace', 'sourceProject', 'sourceTask'],
      order: { createdAt: 'DESC' },
      take: Number(limit),
      skip: Number(offset),
    });

    logger.info('Memories fetched successfully', {
      agentId,
      total,
      returned: memories.length,
    });

    return res.json({
      data: memories,
      pagination: {
        total,
        limit: Number(limit),
        offset: Number(offset),
        hasMore: total > Number(offset) + memories.length,
      },
    });
  } catch (error) {
    logger.error('Failed to fetch memories', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to fetch memories',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/memories
 * Create a new memory manually
 */
router.post('/', authenticate, async (req: Request, res: Response) => {
  try {
    const validatedData = createMemorySchema.parse(req.body);

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: validatedData.agentId },
      relations: ['workspace'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify agent belongs to user's workspace
    // (add authorization logic here if needed)

    const memory = await MemoryService.createMemory({
      agent,
      workspace: agent.workspace,
      memoryType: validatedData.memoryType,
      title: validatedData.title,
      content: validatedData.content,
      summary: validatedData.summary,
      category: validatedData.category,
      tags: validatedData.tags,
      importance: validatedData.importance,
      confidence: validatedData.confidence,
      relatedContext: validatedData.relatedContext,
      learningSource: 'manual',
    });

    logger.info('Memory created manually', {
      memoryId: memory.id,
      agentId: agent.id,
      userId: (req as any).user.userId,
    });

    return res.status(201).json({ data: memory });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.errors,
      });
    }

    logger.error('Failed to create memory', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return res.status(500).json({
      error: 'Failed to create memory',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/memories/search
 * Semantic search for memories
 */
router.post('/search', authenticate, async (req: Request, res: Response) => {
  try {
    const validatedData = searchMemoriesSchema.parse(req.body);

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: validatedData.agentId },
      relations: ['workspace'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    const memories = await MemoryService.recallMemories({
      agent,
      query: validatedData.query,
      memoryTypes: validatedData.memoryTypes as any,
      categories: validatedData.categories as any,
      tags: validatedData.tags,
      limit: validatedData.limit,
      minSimilarity: validatedData.minSimilarity,
    });

    logger.info('Memory search completed', {
      agentId: agent.id,
      query: validatedData.query.substring(0, 50),
      resultsFound: memories.length,
      userId: (req as any).user.userId,
    });

    return res.json({ data: memories });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.errors,
      });
    }

    logger.error('Memory search failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return res.status(500).json({
      error: 'Memory search failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/memories/:memoryId
 * Get a specific memory by ID
 */
router.get('/:memoryId', authenticate, async (req: Request, res: Response) => {
  try {
    const { memoryId } = req.params;

    const memoryRepo = AppDataSource.getRepository(AgentMemory);
    const memory = await memoryRepo.findOne({
      where: { id: memoryId },
      relations: ['agent', 'workspace', 'sourceProject', 'sourceTask'],
    });

    if (!memory) {
      return res.status(404).json({ error: 'Memory not found' });
    }

    logger.info('Memory fetched', {
      memoryId,
      userId: (req as any).user.userId,
    });

    return res.json({ data: memory });
  } catch (error) {
    logger.error('Failed to fetch memory', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to fetch memory',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PATCH /api/memories/:memoryId
 * Update a memory (importance, tags, archive)
 */
router.patch('/:memoryId', authenticate, async (req: Request, res: Response) => {
  try {
    const { memoryId } = req.params;
    const { importance, tags, isArchived } = req.body;

    const memoryRepo = AppDataSource.getRepository(AgentMemory);
    const memory = await memoryRepo.findOne({
      where: { id: memoryId },
    });

    if (!memory) {
      return res.status(404).json({ error: 'Memory not found' });
    }

    if (importance !== undefined) {
      memory.importance = importance;
    }

    if (tags !== undefined) {
      memory.tags = tags;
    }

    if (isArchived !== undefined) {
      if (isArchived === true) {
        memory.archive();
      } else {
        memory.isArchived = false;
        memory.archivedAt = null;
      }
    }

    await memoryRepo.save(memory);

    logger.info('Memory updated', {
      memoryId,
      userId: (req as any).user.userId,
    });

    return res.json({ data: memory });
  } catch (error) {
    logger.error('Failed to update memory', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to update memory',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/memories/:memoryId
 * Delete a memory permanently
 */
router.delete('/:memoryId', authenticate, async (req: Request, res: Response) => {
  try {
    const { memoryId } = req.params;

    const memoryRepo = AppDataSource.getRepository(AgentMemory);
    const memory = await memoryRepo.findOne({
      where: { id: memoryId },
    });

    if (!memory) {
      return res.status(404).json({ error: 'Memory not found' });
    }

    await memoryRepo.remove(memory);

    logger.info('Memory deleted', {
      memoryId,
      userId: (req as any).user.userId,
    });

    return res.json({ message: 'Memory deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete memory', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to delete memory',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/memories/agents/:agentId/stats
 * Get memory statistics for an agent
 */
router.get('/agents/:agentId/stats', authenticate, async (req: Request, res: Response) => {
  try {
    const { agentId } = req.params;

    const stats = await MemoryService.getMemoryStats(agentId);

    logger.info('Memory stats fetched', {
      agentId,
      totalMemories: stats.totalMemories,
      userId: (req as any).user.userId,
    });

    return res.json({ data: stats });
  } catch (error) {
    logger.error('Failed to fetch memory stats', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to fetch memory stats',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/memories/agents/:agentId/archive-old
 * Archive old/low-relevance memories for an agent
 */
router.post('/agents/:agentId/archive-old', authenticate, async (req: Request, res: Response) => {
  try {
    const { agentId } = req.params;
    const { olderThanDays = 90, maxRelevanceThreshold = 0.2 } = req.body;

    const archivedCount = await MemoryService.archiveOldMemories({
      agentId,
      olderThanDays,
      maxRelevanceThreshold,
    });

    logger.info('Old memories archived', {
      agentId,
      archivedCount,
      userId: (req as any).user.userId,
    });

    return res.json({
      message: 'Old memories archived successfully',
      data: { archivedCount },
    });
  } catch (error) {
    logger.error('Failed to archive old memories', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({
      error: 'Failed to archive old memories',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

