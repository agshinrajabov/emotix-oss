import { AppDataSource } from '../config/database';
import { AutonomousAuditLog, AuditLogLevel } from '../models/AutonomousAuditLog';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';

/**
 * 🛰️ AUTONOMOUS AUDIT SERVICE
 * Provides structured, granular logging for autonomous operations.
 * Essential for Lead SE observability requirements.
 */

interface AuditLogParams {
  workspaceId: string;
  cycleId?: string;
  event: string;
  level?: AuditLogLevel;
  message: string;
  data?: any;
  reasoning?: string;
}

export class AutonomousAuditService {
  /**
   * Log a granular autonomous event
   */
  static async log(params: AuditLogParams): Promise<void> {
    try {
      const auditLogRepo = AppDataSource.getRepository(AutonomousAuditLog);
      
      const auditLog = auditLogRepo.create({
        workspaceId: params.workspaceId,
        cycleId: params.cycleId || null,
        event: params.event,
        level: params.level || 'info',
        message: params.message,
        data: params.data || null,
        reasoning: params.reasoning || null,
      });

      await auditLogRepo.save(auditLog);

      // Also log to the standard backend logger with specialized prefix
      const logMsg = `[AUDIT:${params.event}] ${params.message}`;
      const logMeta = {
        workspaceId: params.workspaceId,
        cycleId: params.cycleId,
        ...(params.data || {}),
      };

      switch (params.level) {
        case 'error': logger.error(logMsg, logMeta); break;
        case 'warn': logger.warn(logMsg, logMeta); break;
        case 'success': logger.info(`✅ ${logMsg}`, logMeta); break;
        case 'debug': logger.debug(logMsg, logMeta); break;
        default: logger.info(`🤖 ${logMsg}`, logMeta);
      }

      // 📡 Emit WebSocket event for real-time UI updates
      emitToWorkspace(params.workspaceId, 'autonomous:audit_log', auditLog);
    } catch (error) {
      // Don't fail the operation if auditing fails, but log a warning
      logger.warn('⚠️ Failed to save autonomous audit log', {
        error: error instanceof Error ? error.message : 'Unknown',
        event: params.event,
        workspaceId: params.workspaceId
      });
    }
  }

  /**
   * Quick success log
   */
  static async success(params: Omit<AuditLogParams, 'level'>): Promise<void> {
    await this.log({ ...params, level: 'success' });
  }

  /**
   * Quick error log
   */
  static async error(params: Omit<AuditLogParams, 'level'>): Promise<void> {
    await this.log({ ...params, level: 'error' });
  }

  /**
   * Log AI's analysis results
   */
  static async logAnalysis(workspaceId: string, cycleId: string, analysis: any): Promise<void> {
    await this.log({
      workspaceId,
      cycleId,
      event: 'project_health_analyzed',
      level: 'info',
      message: `Health Score: ${analysis.overallScore}/100`,
      data: {
        score: analysis.overallScore,
        gapsFound: analysis.gapsIdentified?.length || 0,
        completedTasks: analysis.completedTasks,
      },
      reasoning: analysis.recommendations?.join('\n'),
    });
  }

  /**
   * Get audit logs with pagination
   */
  static async getLogs(params: {
    workspaceId: string;
    cycleId?: string;
    event?: string;
    level?: AuditLogLevel;
    page?: number;
    limit?: number;
    cursor?: string; // For cursor-based pagination (log ID)
  }): Promise<{
    logs: AutonomousAuditLog[];
    total: number;
    hasMore: boolean;
    nextCursor?: string;
  }> {
    const auditLogRepo = AppDataSource.getRepository(AutonomousAuditLog);
    const { workspaceId, cycleId, event, level, page = 1, limit = 50, cursor } = params;

    // Build query
    const queryBuilder = auditLogRepo
      .createQueryBuilder('log')
      .where('log.workspaceId = :workspaceId', { workspaceId })
      .orderBy('log.createdAt', 'DESC');

    // Optional filters
    if (cycleId) {
      queryBuilder.andWhere('log.cycleId = :cycleId', { cycleId });
    }
    if (event) {
      queryBuilder.andWhere('log.event = :event', { event });
    }
    if (level) {
      queryBuilder.andWhere('log.level = :level', { level });
    }

    // Cursor-based pagination (more efficient for real-time updates)
    if (cursor) {
      const cursorLog = await auditLogRepo.findOne({ where: { id: cursor } });
      if (cursorLog) {
        queryBuilder.andWhere('log.createdAt < :cursorDate', { cursorDate: cursorLog.createdAt });
      }
    }

    // Get total count (only if not using cursor)
    let total = 0;
    if (!cursor) {
      total = await queryBuilder.getCount();
    }

    // Apply pagination
    if (!cursor && page > 1) {
      queryBuilder.skip((page - 1) * limit);
    }
    queryBuilder.take(limit + 1); // Fetch one extra to check hasMore

    const logs = await queryBuilder.getMany();

    // Determine if there are more results
    const hasMore = logs.length > limit;
    if (hasMore) {
      logs.pop(); // Remove the extra item
    }

    // Get next cursor for cursor-based pagination
    const nextCursor = hasMore && logs.length > 0 ? logs[logs.length - 1].id : undefined;

    return {
      logs,
      total,
      hasMore,
      nextCursor,
    };
  }

  /**
   * Get logs for a specific cycle
   */
  static async getCycleLogs(
    workspaceId: string,
    cycleId: string,
    limit: number = 100
  ): Promise<AutonomousAuditLog[]> {
    const result = await this.getLogs({ workspaceId, cycleId, limit });
    return result.logs;
  }

  /**
   * Get recent logs (last N entries)
   */
  static async getRecentLogs(workspaceId: string, limit: number = 50): Promise<AutonomousAuditLog[]> {
    const result = await this.getLogs({ workspaceId, limit });
    return result.logs;
  }

  /**
   * Get logs by event type
   */
  static async getLogsByEvent(
    workspaceId: string,
    event: string,
    limit: number = 50
  ): Promise<AutonomousAuditLog[]> {
    const result = await this.getLogs({ workspaceId, event, limit });
    return result.logs;
  }

  /**
   * Get error logs only
   */
  static async getErrorLogs(workspaceId: string, limit: number = 50): Promise<AutonomousAuditLog[]> {
    const result = await this.getLogs({ workspaceId, level: 'error', limit });
    return result.logs;
  }

  /**
   * Get log statistics
   */
  static async getLogStats(workspaceId: string, days: number = 7): Promise<{
    totalLogs: number;
    byLevel: Record<AuditLogLevel, number>;
    byEvent: Record<string, number>;
    recentActivity: Array<{ date: string; count: number }>;
  }> {
    const auditLogRepo = AppDataSource.getRepository(AutonomousAuditLog);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get total count
    const totalLogs = await auditLogRepo.count({
      where: { workspaceId },
    });

    // Get counts by level
    const levelCounts = await auditLogRepo
      .createQueryBuilder('log')
      .select('log.level', 'level')
      .addSelect('COUNT(*)', 'count')
      .where('log.workspaceId = :workspaceId', { workspaceId })
      .andWhere('log.createdAt >= :startDate', { startDate })
      .groupBy('log.level')
      .getRawMany();

    const byLevel: Record<AuditLogLevel, number> = {
      info: 0,
      warn: 0,
      error: 0,
      success: 0,
      debug: 0,
    };
    for (const row of levelCounts) {
      byLevel[row.level as AuditLogLevel] = parseInt(row.count, 10);
    }

    // Get counts by event
    const eventCounts = await auditLogRepo
      .createQueryBuilder('log')
      .select('log.event', 'event')
      .addSelect('COUNT(*)', 'count')
      .where('log.workspaceId = :workspaceId', { workspaceId })
      .andWhere('log.createdAt >= :startDate', { startDate })
      .groupBy('log.event')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    const byEvent: Record<string, number> = {};
    for (const row of eventCounts) {
      byEvent[row.event] = parseInt(row.count, 10);
    }

    // Get daily activity
    const dailyActivity = await auditLogRepo
      .createQueryBuilder('log')
      .select("DATE(log.createdAt)", 'date')
      .addSelect('COUNT(*)', 'count')
      .where('log.workspaceId = :workspaceId', { workspaceId })
      .andWhere('log.createdAt >= :startDate', { startDate })
      .groupBy("DATE(log.createdAt)")
      .orderBy('date', 'ASC')
      .getRawMany();

    const recentActivity = dailyActivity.map(row => ({
      date: row.date,
      count: parseInt(row.count, 10),
    }));

    return {
      totalLogs,
      byLevel,
      byEvent,
      recentActivity,
    };
  }

  /**
   * Clean up old logs (for maintenance)
   */
  static async cleanupOldLogs(workspaceId: string, daysToKeep: number = 30): Promise<number> {
    const auditLogRepo = AppDataSource.getRepository(AutonomousAuditLog);
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const result = await auditLogRepo
      .createQueryBuilder()
      .delete()
      .where('workspaceId = :workspaceId', { workspaceId })
      .andWhere('createdAt < :cutoffDate', { cutoffDate })
      .execute();

    logger.info('🧹 Cleaned up old audit logs', {
      workspaceId,
      daysToKeep,
      deletedCount: result.affected || 0,
    });

    return result.affected || 0;
  }
}
