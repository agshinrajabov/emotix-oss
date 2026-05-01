/**
 * AdminAuditService
 *
 * Handles logging of all superadmin actions for security and compliance
 */

import { AppDataSource } from '../config/database';
import { AdminAuditLog, AdminAction } from '../models/AdminAuditLog';
import { logger } from '../config/logger';

interface AuditLogParams {
  adminId: string;
  action: AdminAction;
  targetId?: string;
  targetType?: string;
  targetName?: string;
  before?: any;
  after?: any;
  metadata?: any;
  ip?: string;
  userAgent?: string;
  success?: boolean;
  errorMessage?: string;
}

export class AdminAuditService {
  /**
   * Log an admin action
   */
  static async log(params: AuditLogParams): Promise<AdminAuditLog> {
    const auditRepo = AppDataSource.getRepository(AdminAuditLog);

    const auditLog = auditRepo.create({
      adminId: params.adminId,
      action: params.action,
      targetId: params.targetId || null,
      targetType: params.targetType || null,
      targetName: params.targetName || null,
      before: params.before || null,
      after: params.after || null,
      metadata: params.metadata || null,
      ip: params.ip || null,
      userAgent: params.userAgent || null,
      success: params.success !== undefined ? params.success : true,
      errorMessage: params.errorMessage || null,
    });

    await auditRepo.save(auditLog);

    logger.info('Admin action logged', {
      auditLogId: auditLog.id,
      adminId: params.adminId,
      action: params.action,
      targetId: params.targetId,
      success: auditLog.success,
    });

    return auditLog;
  }

  /**
   * Get audit logs with pagination
   */
  static async getAuditLogs(options: {
    adminId?: string;
    action?: AdminAction;
    targetId?: string;
    limit?: number;
    offset?: number;
    startDate?: Date;
    endDate?: Date;
  } = {}) {
    const auditRepo = AppDataSource.getRepository(AdminAuditLog);

    const queryBuilder = auditRepo
      .createQueryBuilder('audit')
      .leftJoinAndSelect('audit.admin', 'admin')
      .orderBy('audit.createdAt', 'DESC');

    if (options.adminId) {
      queryBuilder.andWhere('audit.adminId = :adminId', { adminId: options.adminId });
    }

    if (options.action) {
      queryBuilder.andWhere('audit.action = :action', { action: options.action });
    }

    if (options.targetId) {
      queryBuilder.andWhere('audit.targetId = :targetId', { targetId: options.targetId });
    }

    if (options.startDate) {
      queryBuilder.andWhere('audit.createdAt >= :startDate', { startDate: options.startDate });
    }

    if (options.endDate) {
      queryBuilder.andWhere('audit.createdAt <= :endDate', { endDate: options.endDate });
    }

    if (options.limit) {
      queryBuilder.take(options.limit);
    }

    if (options.offset) {
      queryBuilder.skip(options.offset);
    }

    const [logs, total] = await queryBuilder.getManyAndCount();

    return {
      logs,
      total,
      limit: options.limit || total,
      offset: options.offset || 0,
    };
  }

  /**
   * Get audit logs for a specific target (user, workspace, etc.)
   */
  static async getTargetHistory(targetId: string, limit: number = 50) {
    return this.getAuditLogs({ targetId, limit });
  }

  /**
   * Get audit logs for a specific admin
   */
  static async getAdminHistory(adminId: string, limit: number = 100) {
    return this.getAuditLogs({ adminId, limit });
  }

  /**
   * Get recent audit logs (last 24 hours)
   */
  static async getRecentLogs(limit: number = 100) {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.getAuditLogs({ startDate: oneDayAgo, limit });
  }

  /**
   * Get audit statistics
   */
  static async getStatistics(startDate?: Date, endDate?: Date) {
    const auditRepo = AppDataSource.getRepository(AdminAuditLog);

    const queryBuilder = auditRepo
      .createQueryBuilder('audit');

    if (startDate) {
      queryBuilder.andWhere('audit.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      queryBuilder.andWhere('audit.createdAt <= :endDate', { endDate });
    }

    const total = await queryBuilder.getCount();

    // Get counts by action
    const actionCounts = await queryBuilder
      .select('audit.action', 'action')
      .addSelect('COUNT(*)', 'count')
      .groupBy('audit.action')
      .getRawMany();

    // Get counts by admin
    const adminCounts = await queryBuilder
      .select('audit.adminId', 'adminId')
      .addSelect('COUNT(*)', 'count')
      .groupBy('audit.adminId')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    // Get failure count
    const failureCount = await queryBuilder
      .where('audit.success = false')
      .getCount();

    return {
      total,
      failureCount,
      successRate: total > 0 ? ((total - failureCount) / total * 100).toFixed(2) + '%' : '100%',
      actionCounts,
      topAdmins: adminCounts,
    };
  }
}
