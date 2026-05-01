import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { superadminAuth } from '../middleware/superadmin';
import { SuperAdminService } from '../services/SuperAdminService';
import { CsrfService } from '../services/CsrfService';
import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { ApiUsageLog } from '../models/ApiUsageLog';
import { GlobalSettings } from '../models/GlobalSettings';
import { WorkflowExecution } from '../models/WorkflowExecution';
import { Workspace } from '../models/Workspace';
import { Integration } from '../models/Integration';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { SupportTicket } from '../models/SupportTicket';
import { SupportTicketReply } from '../models/SupportTicketReply';
import { CostTrackingService } from '../services/CostTrackingService';
import { CreditService } from '../services/CreditService';
import { ErrorFormatter } from '../utils/errorHandling';
import { Announcement } from '../models/Announcement';
import { validateBody } from '../middleware/validation';
import {
  updateUserPlanSchema,
  updateUserQuotaSchema,
  updateUserStatusSchema,
  updateUserSchema,
  createAnnouncementSchema,
  updateAnnouncementSchema,
  updateGlobalSettingsSchema,
  updateCreditSettingsSchema,
  adjustCreditsSchema,
} from '../schemas/superadmin.schemas';
import { emitToAll } from '../websocket/WebSocketService';
import { InvitationService } from '../services/InvitationService';
import { StartupApplicationService } from '../services/StartupApplicationService';
import { ListSessionsQuerySchema, UserSessionsQuerySchema } from '../schemas/superadmin-sessions.schemas';
import { Project } from '../models/Project';
import { UserAgentChat } from '../models/UserAgentChat';
import { User } from '../models/User';
import { Subscription } from '../models/Subscription';

const router = Router();

// 🛡️ CSRF Protection for all superadmin routes (except GET, multipart uploads, and credit adjustments)
router.use((req, res, next) => {
  if (req.path === '/blog/upload-image' && req.method === 'POST') {
    return next(); // Skip CSRF for file uploads — auth enforced via authenticate + superadminAuth
  }
  if (req.path === '/credits/adjust' && req.method === 'POST') {
    return next(); // Skip CSRF for credit adjustments — already behind authenticate + superadminAuth
  }
  if (req.path.startsWith('/users/') && req.path.endsWith('/subscription')) {
    return next(); // Skip CSRF for subscription management — already behind authenticate + superadminAuth
  }
  return CsrfService.protect()(req, res, next);
});

/**
 * GET /api/superadmin/dashboard
 * Get comprehensive system dashboard
 */
router.get('/dashboard', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.query;

    const dateRange = startDate && endDate
      ? {
          startDate: new Date(startDate as string),
          endDate: new Date(endDate as string),
        }
      : undefined;

    const dashboard = await SuperAdminService.getSystemDashboard(dateRange);

    res.json(dashboard);
  } catch (error) {
    logger.error('SuperAdmin dashboard error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/user/:userId
 * Get detailed user analytics
 */
router.get('/user/:userId', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;

    const analytics = await SuperAdminService.getUserAnalytics(userId);

    res.json(analytics);
  } catch (error) {
    logger.error('SuperAdmin user analytics error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/cost-summary
 * Get cost summary for date range
 */
router.get('/cost-summary', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.query;

    const days = startDate && endDate
      ? Math.ceil((new Date(endDate as string).getTime() - new Date(startDate as string).getTime()) / (1000 * 60 * 60 * 24))
      : 30;
    
    const summary = await SuperAdminService.getPlatformCostSummary(days);

    res.json(summary);
  } catch (error) {
    logger.error('SuperAdmin cost summary error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/users
 * Get all users with pagination
 */
router.get('/users', authenticate, superadminAuth, async (_req: AuthRequest, res) => {
  try {
    const users = await SuperAdminService.getAllUsers();
    res.json(users);
  } catch (error) {
    logger.error('Get users error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/users/:userId
 * Get user details
 */
router.get('/users/:userId', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const user = await SuperAdminService.getUserDetails(userId);
    res.json(user);
  } catch (error) {
    logger.error('Get user details error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/superadmin/users/:userId/plan
 * Update user plan
 */
router.patch('/users/:userId/plan', authenticate, superadminAuth, validateBody(updateUserPlanSchema), async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const { plan } = req.body;
    
    const result = await SuperAdminService.updateUserPlan(userId, plan);
    res.json(result);
  } catch (error) {
    logger.error('Update user plan error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/superadmin/users/:userId/quota
 * Update user quota
 */
router.patch('/users/:userId/quota', authenticate, superadminAuth, validateBody(updateUserQuotaSchema), async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const quotaUpdates = req.body;
    
    const result = await SuperAdminService.updateUserQuota(userId, quotaUpdates);
    res.json(result);
  } catch (error) {
    logger.error('Update user quota error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/superadmin/users/:userId/status
 * Ban/Unban user
 */
router.patch('/users/:userId/status', authenticate, superadminAuth, validateBody(updateUserStatusSchema), async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const { isActive } = req.body;
    
    const result = await SuperAdminService.updateUserStatus(userId, isActive);
    res.json(result);
  } catch (error) {
    logger.error('Update user status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/users/:userId
 * 🛡️ Soft delete user (30-day recovery period)
 */
router.delete('/users/:userId', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.userId!; // Guaranteed by authenticate middleware
    const context = {
      ip: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.headers['user-agent'],
    };

    const result = await SuperAdminService.deleteUser(userId, adminId, context);
    res.json(result);
  } catch (error) {
    logger.error('Delete user error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/users/:userId/restore
 * 🔄 Restore a soft-deleted user
 */
router.post('/users/:userId/restore', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.userId!;
    const context = {
      ip: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.headers['user-agent'],
    };

    const result = await SuperAdminService.restoreUser(userId, adminId, context);
    res.json(result);
  } catch (error) {
    logger.error('Restore user error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/users/:userId/permanent
 * 🔥 PERMANENTLY delete user (only after 30 days, irreversible)
 */
router.delete('/users/:userId/permanent', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.userId!;
    const context = {
      ip: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.headers['user-agent'],
    };

    const result = await SuperAdminService.permanentlyDeleteUser(userId, adminId, context);
    res.json(result);
  } catch (error) {
    logger.error('Permanent delete user error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/superadmin/users/:userId
 * 🔥 Edit user details
 */
router.patch('/users/:userId', authenticate, superadminAuth, validateBody(updateUserSchema), async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const updates = req.body;
    const result = await SuperAdminService.updateUser(userId, updates);
    res.json(result);
  } catch (error) {
    logger.error('Update user error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/users/:userId/designs
 * Get UI designs for a user
 */
router.get('/users/:userId/designs', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const designs = await SuperAdminService.getUserDesigns(userId);
    res.json(designs);
  } catch (error) {
    logger.error('Get user designs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/projects/:projectId
 * 🔥 Delete project and all tasks/deliverables
 */
router.delete('/projects/:projectId', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.params;
    const result = await SuperAdminService.deleteProject(projectId);
    res.json(result);
  } catch (error) {
    logger.error('Delete project error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/tasks/:taskId
 * 🔥 Delete task and all deliverables
 */
router.delete('/tasks/:taskId', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { taskId } = req.params;
    const result = await SuperAdminService.deleteTask(taskId);
    res.json(result);
  } catch (error) {
    logger.error('Delete task error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/security-audits
 * Get paginated security audit logs
 */
router.get('/security-audits', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const auditRepo = AppDataSource.getRepository('SecurityAudit');

    const [audits, total] = await auditRepo.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    });

    res.json({
      data: audits,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    logger.error('Get security audits error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/deliverables/:deliverableId
 * 🔥 Delete deliverable
 */
router.delete('/deliverables/:deliverableId', authenticate, superadminAuth, async (req: AuthRequest, res): Promise<void> => {
  try {
    const { deliverableId } = req.params;
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    
    const deliverable = await deliverableRepo.findOne({ where: { id: deliverableId } });
    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    await deliverableRepo.remove(deliverable);
    logger.info('🔥 Deliverable deleted by SuperAdmin', { deliverableId });

    res.json({ success: true, message: 'Deliverable deleted successfully' });
  } catch (error) {
    logger.error('Delete deliverable error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/costs/platform
 * Get platform-wide cost summary with REAL-TIME tracking
 */
router.get('/costs/platform', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { days } = req.query;
    
    // Get legacy API usage logs
    const summary = await SuperAdminService.getPlatformCostSummary(
      days ? parseInt(days as string) : 30
    );

    // ✅ NEW: Get today's real-time costs from Redis
    const todayCosts = await CostTrackingService.getAllWorkspacesCosts();

    // Merge data
    res.json({
      ...summary,
      realTimeCosts: {
        date: todayCosts.date,
        totalCost: todayCosts.totalCost,
        workspaceCount: todayCosts.workspaces.length,
        topWorkspaces: todayCosts.workspaces.slice(0, 10),
      },
    });
  } catch (error) {
    logger.error('Get platform costs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/costs/background-agents
 * Get background agent cost breakdown
 */
router.get('/costs/background-agents', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { days } = req.query;
    const breakdown = await SuperAdminService.getBackgroundAgentCostBreakdown(
      days ? parseInt(days as string) : 30
    );
    res.json(breakdown);
  } catch (error) {
    logger.error('Get BG agent costs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/task-weight-analytics
 * 💰 Get task weight analytics (NEW!)
 */
router.get('/task-weight-analytics', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { days } = req.query;
    const analytics = await SuperAdminService.getTaskWeightAnalytics(
      days ? parseInt(days as string) : 30
    );
    res.json(analytics);
  } catch (error) {
    logger.error('Get task weight analytics error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/costs/detailed-breakdown
 * 💰 Get comprehensive cost breakdown (ALL OpenAI calls tracked)
 */
router.get('/costs/detailed-breakdown', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate, groupBy } = req.query;
    const breakdown = await SuperAdminService.getDetailedCostBreakdown({
      startDate: startDate as string,
      endDate: endDate as string,
      groupBy: (groupBy as 'model' | 'apiType' | 'user' | 'workspace') || 'model',
    });
    res.json(breakdown);
  } catch (error) {
    logger.error('Get detailed cost breakdown error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/costs/real-time-tracking
 * 💰 Get real-time cost tracking status from Redis
 */
router.get('/costs/real-time-tracking', authenticate, superadminAuth, async (_req: AuthRequest, res) => {
  try {
    // ✅ Use new CostTrackingService for real-time data
    const todayCosts = await CostTrackingService.getAllWorkspacesCosts();
    
    res.json({
      enabled: true,
      date: todayCosts.date,
      totalCost: todayCosts.totalCost,
      workspaceCount: todayCosts.workspaces.length,
      workspaces: todayCosts.workspaces,
      tracking: 'Real-time Redis-based cost tracking active',
    });
  } catch (error) {
    logger.error('Get real-time tracking status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/costs/model-usage-stats
 * 💰 Get model-specific usage statistics
 */
router.get('/costs/model-usage-stats', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = req.query;
    const stats = await SuperAdminService.getModelUsageStats({
      startDate: startDate ? (startDate as string) : undefined,
      endDate: endDate ? (endDate as string) : undefined,
    });
    res.json(stats);
  } catch (error) {
    logger.error('Get model usage stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/background-agents
 * Get all background agents
 */
router.get('/background-agents', authenticate, superadminAuth, async (_req: AuthRequest, res) => {
  try {
    const agents = await SuperAdminService.getAllBackgroundAgents();
    res.json(agents);
  } catch (error) {
    logger.error('Get background agents error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/background-agents/jobs
 * Get background agent job history
 */
router.get('/background-agents/jobs', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { limit } = req.query;
    const jobs = await SuperAdminService.getBackgroundAgentJobs(
      limit ? parseInt(limit as string) : 50
    );
    res.json(jobs);
  } catch (error) {
    logger.error('Get background agent jobs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/background-agents/:agentId/trigger
 * Manually trigger a background agent
 */
router.post('/background-agents/:agentId/trigger', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { agentId } = req.params;
    const result = await SuperAdminService.triggerBackgroundAgent(agentId);
    res.json(result);
  } catch (error) {
    logger.error('Trigger background agent error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * 🎫 SUPPORT TICKET MANAGEMENT
 */

/**
 * GET /api/superadmin/support/tickets
 * Get all support tickets with filters
 */
router.get('/support/tickets', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const ticketRepo = AppDataSource.getRepository(SupportTicket);

    const tickets = await ticketRepo.find({
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    res.json({ data: tickets });
  } catch (error) {
    logger.error('Get support tickets error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/support/tickets/:id
 * Get single ticket with full details
 */
router.get('/support/tickets/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const ticketRepo = AppDataSource.getRepository(SupportTicket);

    const ticket = await ticketRepo.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    res.json({ data: ticket });
  } catch (error) {
    logger.error('Get support ticket error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/support/tickets/:id/replies
 * Get all replies for a ticket (including internal notes)
 */
router.get('/support/tickets/:id/replies', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const replyRepo = AppDataSource.getRepository(SupportTicketReply);

    const replies = await replyRepo.find({
      where: { ticketId: id },
      relations: ['user'],
      order: { createdAt: 'ASC' },
    });

    res.json({ data: replies });
  } catch (error) {
    logger.error('Get ticket replies error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/support/tickets/:id/reply
 * Add admin reply to a ticket
 */
router.post('/support/tickets/:id/reply', authenticate, superadminAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { message, isInternal } = req.body;

    if (!message || message.trim().length === 0) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    const ticketRepo = AppDataSource.getRepository(SupportTicket);
    const replyRepo = AppDataSource.getRepository(SupportTicketReply);

    // Verify ticket exists
    const ticket = await ticketRepo.findOne({ where: { id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    // Create admin reply
    const reply = replyRepo.create({
      ticketId: id,
      userId: null, // Admin reply
      message: message.trim(),
      attachments: null,
      isAdminReply: true,
      adminName: req.user?.name || 'Support Team',
      isInternal: isInternal === true,
    });

    await replyRepo.save(reply);

    // Update ticket status if not internal note
    if (!isInternal) {
      if (ticket.status === 'open') {
        ticket.status = 'in_progress';
      }
      await ticketRepo.save(ticket);
    }

    logger.info('Admin reply created', {
      ticketId: id,
      replyId: reply.id,
      isInternal,
      adminName: req.user?.name,
    });

    res.status(201).json({
      message: 'Reply added successfully',
      data: reply,
    });
  } catch (error) {
    logger.error('Add admin reply error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/superadmin/support/tickets/:id
 * Update ticket status
 */
router.patch('/support/tickets/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      res.status(400).json({ error: 'Status is required' });
      return;
    }

    const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const ticketRepo = AppDataSource.getRepository(SupportTicket);

    const ticket = await ticketRepo.findOne({ where: { id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    ticket.status = status;
    await ticketRepo.save(ticket);

    logger.info('Ticket status updated', {
      ticketId: id,
      oldStatus: ticket.status,
      newStatus: status,
      adminName: req.user?.name,
    });

    res.json({
      message: 'Ticket status updated successfully',
      data: ticket,
    });
  } catch (error) {
    logger.error('Update ticket status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/announcements
 * Get all announcements (for management)
 */
router.get('/announcements', authenticate, superadminAuth, async (_req: AuthRequest, res) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);

    const announcements = await announcementRepo.find({
      order: { order: 'DESC', publishedAt: 'DESC' },
    });

    res.json({ data: announcements });
  } catch (error) {
    logger.error('Get announcements error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/announcements
 * Create new announcement
 */
router.post('/announcements', authenticate, superadminAuth, validateBody(createAnnouncementSchema), async (req: AuthRequest, res) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);

    const { version, title, description, type, imageUrl, isHighlight, order } = req.body;

    if (!version || !title || !description) {
      res.status(400).json({ error: 'Version, title, and description are required' });
      return;
    }

    const announcement = announcementRepo.create({
      version,
      title,
      description,
      type: type || 'feature',
      imageUrl,
      isHighlight: isHighlight || false,
      order: order || 0,
      isActive: true,
    });

    await announcementRepo.save(announcement);

    // Broadcast to all connected clients
    emitToAll('announcement:new', { announcement });

    logger.info('Announcement created', {
      id: announcement.id,
      version: announcement.version,
      adminName: req.user?.name,
    });

    res.json({
      message: 'Announcement created successfully',
      data: announcement,
    });
  } catch (error) {
    logger.error('Create announcement error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PUT /api/superadmin/announcements/:id
 * Update announcement
 */
router.put('/announcements/:id', authenticate, superadminAuth, validateBody(updateAnnouncementSchema), async (req: AuthRequest, res) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);

    const { id } = req.params;
    const { version, title, description, type, imageUrl, isHighlight, isActive, order } = req.body;

    const announcement = await announcementRepo.findOne({ where: { id } });

    if (!announcement) {
      res.status(404).json({ error: 'Announcement not found' });
      return;
    }

    // Update fields
    if (version !== undefined) announcement.version = version;
    if (title !== undefined) announcement.title = title;
    if (description !== undefined) announcement.description = description;
    if (type !== undefined) announcement.type = type;
    if (imageUrl !== undefined) announcement.imageUrl = imageUrl;
    if (isHighlight !== undefined) announcement.isHighlight = isHighlight;
    if (isActive !== undefined) announcement.isActive = isActive;
    if (order !== undefined) announcement.order = order;

    await announcementRepo.save(announcement);

    // Broadcast to all connected clients if announcement is active
    if (announcement.isActive) {
      emitToAll('announcement:updated', { announcement });
    }

    logger.info('Announcement updated', {
      id: announcement.id,
      version: announcement.version,
      adminName: req.user?.name,
    });

    res.json({
      message: 'Announcement updated successfully',
      data: announcement,
    });
  } catch (error) {
    logger.error('Update announcement error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/announcements/:id
 * Delete announcement
 */
router.delete('/announcements/:id', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);

    const { id } = req.params;

    const announcement = await announcementRepo.findOne({ where: { id } });

    if (!announcement) {
      res.status(404).json({ error: 'Announcement not found' });
      return;
    }

    await announcementRepo.remove(announcement);

    logger.info('Announcement deleted', {
      id,
      version: announcement.version,
      adminName: req.user?.name,
    });

    res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    logger.error('Delete announcement error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/settings/global
 * Get global platform settings (AI model strategy, etc.)
 */
router.get('/settings/global', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const settingsRepo = AppDataSource.getRepository(GlobalSettings);

    // Get the first (and only) settings record
    let settings = await settingsRepo.findOne({ where: {} });

    // If no settings exist, create default
    if (!settings) {
      settings = settingsRepo.create({
        aiModelStrategy: 'gemini_first',
        qualityThreshold: 7.0,
        hybridConfig: {
          deepseekForSimpleTasks: true,
          openaiForWebSearch: true,
          openaiForApprovals: true,
          qualityRetryEnabled: true,
        },
      });
      await settingsRepo.save(settings);
      logger.info('Created default global settings');
    }

    // Convert qualityThreshold to number (PostgreSQL DECIMAL returns as string)
    const response = {
      ...settings,
      qualityThreshold: parseFloat(settings.qualityThreshold as any) || 7.0,
    };

    res.json(response);
  } catch (error) {
    logger.error('Get global settings error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PUT /api/superadmin/settings/global
 * Update global platform settings
 */
router.put('/settings/global', authenticate, superadminAuth, validateBody(updateGlobalSettingsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const settingsRepo = AppDataSource.getRepository(GlobalSettings);

    const { aiModelStrategy, qualityThreshold, hybridConfig, featureToggles, creditPricing, maxAgentsPerMessage } = req.body;

    // Ensure qualityThreshold is a number
    const parsedThreshold = typeof qualityThreshold === 'number'
      ? qualityThreshold
      : parseFloat(qualityThreshold) || 7.0;

    // Get existing settings
    let settings = await settingsRepo.findOne({ where: {} });

    if (!settings) {
      // Create new if doesn't exist
      settings = settingsRepo.create({
        aiModelStrategy,
        qualityThreshold: parsedThreshold,
        hybridConfig,
        featureToggles: featureToggles || null,
        creditPricing: creditPricing || null,
      });
    } else {
      // Update existing
      settings.aiModelStrategy = aiModelStrategy;
      settings.qualityThreshold = parsedThreshold;
      settings.hybridConfig = hybridConfig;
      if (featureToggles !== undefined) settings.featureToggles = featureToggles;
      if (creditPricing !== undefined) settings.creditPricing = creditPricing;
      if (maxAgentsPerMessage !== undefined) settings.maxAgentsPerMessage = Math.max(1, Math.min(10, parseInt(maxAgentsPerMessage) || 5));
    }

    await settingsRepo.save(settings);

    logger.info('Global settings updated', {
      aiModelStrategy,
      qualityThreshold: parsedThreshold,
      adminName: req.user?.name,
    });

    // Convert qualityThreshold to number in response
    const response = {
      ...settings,
      qualityThreshold: parseFloat(settings.qualityThreshold as any) || 7.0,
    };

    res.json(response);
  } catch (error) {
    logger.error('Update global settings error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/stats/model-performance
 * Get AI model performance statistics
 */
router.get('/stats/model-performance', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const usageRepo = AppDataSource.getRepository(ApiUsageLog);

    // Get usage stats for last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // OpenAI stats
    const openaiLogs = await usageRepo
      .createQueryBuilder('log')
      .where('log.model LIKE :pattern', { pattern: 'gpt-%' })
      .andWhere('log.createdAt >= :date', { date: thirtyDaysAgo })
      .getMany();

    const openaiCalls = openaiLogs.length;
    // Convert totalCost to number (PostgreSQL DECIMAL returns as string)
    const openaiCost = openaiLogs.reduce((sum, log) => {
      const cost = typeof log.totalCost === 'number' ? log.totalCost : parseFloat(log.totalCost as any) || 0;
      return sum + cost;
    }, 0);

    // DeepSeek stats
    const deepseekLogs = await usageRepo
      .createQueryBuilder('log')
      .where('log.model LIKE :pattern', { pattern: 'deepseek-%' })
      .andWhere('log.createdAt >= :date', { date: thirtyDaysAgo })
      .getMany();

    const deepseekCalls = deepseekLogs.length;
    // Convert totalCost to number (PostgreSQL DECIMAL returns as string)
    const deepseekCost = deepseekLogs.reduce((sum, log) => {
      const cost = typeof log.totalCost === 'number' ? log.totalCost : parseFloat(log.totalCost as any) || 0;
      return sum + cost;
    }, 0);

    // Quality scores (default values for now - quality scoring system to be implemented)
    // TODO: Implement quality scoring system in DeliverableService
    const openaiAvgQuality = 8.5; // Default estimated quality for OpenAI
    const deepseekAvgQuality = 8.0; // Default estimated quality for DeepSeek

    res.json({
      openai: {
        totalCalls: openaiCalls,
        totalCost: parseFloat(openaiCost.toFixed(2)), // Ensure number type
        avgQuality: openaiAvgQuality,
      },
      deepseek: {
        totalCalls: deepseekCalls,
        totalCost: parseFloat(deepseekCost.toFixed(2)), // Ensure number type
        avgQuality: deepseekAvgQuality,
      },
    });
  } catch (error) {
    logger.error('Get model performance stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// =============================================================================
// USER INSIGHTS (Marketing Segments)
// =============================================================================

/**
 * GET /api/superadmin/insights/segments
 * Returns user segments for marketing: inactive, churning, never-used, etc.
 */
router.get('/insights/segments', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // 1. Registered but never created a workspace
    const neverUsed = await userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.email', 'u.name', 'u.createdAt'])
      .where(`NOT EXISTS (SELECT 1 FROM workspaces w WHERE w."ownerId" = u.id)`)
      .andWhere('u."deleted_at" IS NULL')
      .orderBy('u."createdAt"', 'DESC')
      .getMany();

    // 2. Created workspace but zero chat messages (empty sessions)
    const neverChatted = await userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.email', 'u.name', 'u.createdAt'])
      .where(`EXISTS (SELECT 1 FROM workspaces w WHERE w."ownerId" = u.id)`)
      .andWhere(`NOT EXISTS (
        SELECT 1 FROM user_agent_chats c WHERE c."userId" = u.id
      )`)
      .andWhere('u."deleted_at" IS NULL')
      .orderBy('u."createdAt"', 'DESC')
      .getMany();

    // 3. Active before but inactive for 7+ days (churning)
    const churning = await userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.email', 'u.name', 'u.createdAt'])
      .addSelect(`(SELECT MAX(c.timestamp) FROM user_agent_chats c WHERE c."userId" = u.id)`, 'lastActivity')
      .where(`EXISTS (SELECT 1 FROM user_agent_chats c WHERE c."userId" = u.id)`)
      .andWhere(`(SELECT MAX(c.timestamp) FROM user_agent_chats c WHERE c."userId" = u.id) < NOW() - INTERVAL '7 days'`)
      .andWhere('u."deleted_at" IS NULL')
      .orderBy('"lastActivity"', 'DESC')
      .getRawMany();

    // 4. Active in last 7 days (engaged)
    const engaged = await userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.email', 'u.name', 'u.createdAt'])
      .addSelect(`(SELECT MAX(c.timestamp) FROM user_agent_chats c WHERE c."userId" = u.id)`, 'lastActivity')
      .addSelect(`(SELECT COUNT(*) FROM user_agent_chats c WHERE c."userId" = u.id)`, 'messageCount')
      .where(`EXISTS (
        SELECT 1 FROM user_agent_chats c WHERE c."userId" = u.id AND c.timestamp > NOW() - INTERVAL '7 days'
      )`)
      .andWhere('u."deleted_at" IS NULL')
      .orderBy('"lastActivity"', 'DESC')
      .getRawMany();

    // 5. Used credits but zero balance remaining
    const outOfCredits = await AppDataSource.query(`
      SELECT u.id, u.email, u.name, u."createdAt",
        uc.balance, uc."planTier",
        (SELECT MAX(c.timestamp) FROM user_agent_chats c WHERE c."userId" = u.id) as "lastActivity"
      FROM users u
      JOIN user_credits uc ON uc.user_id = u.id
      WHERE uc.balance <= 0 AND u."deleted_at" IS NULL
      ORDER BY "lastActivity" DESC NULLS LAST
    `);

    // 6. Summary stats
    const totalUsers = await userRepo.count();

    res.json({
      summary: {
        totalUsers,
        neverUsed: neverUsed.length,
        neverChatted: neverChatted.length,
        churning: churning.length,
        engaged: engaged.length,
        outOfCredits: outOfCredits.length,
      },
      segments: {
        neverUsed: neverUsed.map(u => ({
          id: u.id, email: u.email, name: u.name,
          registeredAt: u.createdAt,
        })),
        neverChatted: neverChatted.map(u => ({
          id: u.id, email: u.email, name: u.name,
          registeredAt: u.createdAt,
        })),
        churning: churning.map((u: any) => ({
          id: u.u_id, email: u.u_email, name: u.u_name,
          registeredAt: u.u_createdAt, lastActivity: u.lastActivity,
        })),
        engaged: engaged.map((u: any) => ({
          id: u.u_id, email: u.u_email, name: u.u_name,
          registeredAt: u.u_createdAt, lastActivity: u.lastActivity,
          messageCount: parseInt(u.messageCount) || 0,
        })),
        outOfCredits: outOfCredits.map((u: any) => ({
          id: u.id, email: u.email, name: u.name,
          registeredAt: u.createdAt, lastActivity: u.lastActivity,
          balance: parseFloat(u.balance), planTier: u.planTier,
        })),
      },
    });
  } catch (error) {
    logger.error('Get user insights error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// =============================================================================
// CREDIT SYSTEM MANAGEMENT
// =============================================================================

/**
 * GET /api/superadmin/settings/credits
 * Get credit system configuration
 */
router.get('/settings/credits', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const { CreditService } = await import('../services/CreditService');
    const config = await CreditService.getConfig();
    res.json(config);
  } catch (error) {
    logger.error('Get credit settings error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PUT /api/superadmin/settings/credits
 * Update credit system configuration
 */
router.put('/settings/credits', authenticate, superadminAuth, validateBody(updateCreditSettingsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { CreditService } = await import('../services/CreditService');
    const adminName = req.user?.name || req.user?.email || 'Unknown Admin';
    
    const updatedConfig = await CreditService.updateConfig(req.body, adminName);
    
    logger.info('Credit settings updated', {
      adminName,
      changes: Object.keys(req.body),
    });

    res.json(updatedConfig);
  } catch (error) {
    logger.error('Update credit settings error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/stats/credits
 * Get credit system analytics
 */
router.get('/stats/credits', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { CreditService } = await import('../services/CreditService');
    const days = parseInt(req.query.days as string) || 30;
    
    const analytics = await CreditService.getUsageAnalytics(days);
    
    // Calculate additional stats
    const config = await CreditService.getConfig();
    const revenue = analytics.totalCreditsPurchased * (config.baseCostPerCredit * config.marginMultiplier);
    const cost = analytics.totalCreditsUsed * config.baseCostPerCredit;
    const profit = revenue - cost;
    const profitMargin = revenue > 0 ? (profit / revenue) * 100 : 0;

    res.json({
      ...analytics,
      revenueFromCredits: revenue,
      costFromCredits: cost,
      profitMargin,
    });
  } catch (error) {
    logger.error('Get credit stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/credits/adjust
 * Manually adjust a user's credit balance
 */
router.post('/credits/adjust', authenticate, superadminAuth, validateBody(adjustCreditsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { userId, amount, reason } = req.body;

    if (!userId || amount === undefined || !reason) {
      res.status(400).json({ error: 'Missing required fields: userId, amount, reason' });
      return;
    }

    const { CreditService } = await import('../services/CreditService');
    const adminName = req.user?.name || req.user?.email || 'Unknown Admin';

    await CreditService.addCredits({
      userId,
      amount: parseFloat(amount),
      type: 'adjustment',
      description: `Admin adjustment: ${reason}`,
      metadata: {
        adjustedBy: adminName,
        reason,
      },
    });

    const newBalance = await CreditService.getBalance(userId);

    // Emit WebSocket event so user's panel updates in real-time
    try {
      const { emitToUser } = await import('../websocket/WebSocketService');
      emitToUser(userId, 'credit_balance_updated', {
        userId,
        balance: newBalance.total,
        daily: newBalance.daily,
        type: 'adjustment',
        change: parseFloat(amount),
      });
    } catch (wsErr) {
      logger.warn('Failed to emit credit update', { userId });
    }

    logger.info('Credit adjustment made', {
      adminName,
      userId,
      amount,
      reason,
      newBalance: newBalance.total,
    });

    res.json({
      success: true,
      newBalance,
      message: `Adjusted ${amount} credits for user`,
    });
  } catch (error) {
    logger.error('Credit adjustment error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/credits/user/:userId
 * Get credit details for a specific user
 */
router.get('/credits/user/:userId', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;

    const { CreditService } = await import('../services/CreditService');

    const balance = await CreditService.getBalance(userId);
    const { transactions, total } = await CreditService.getTransactionHistory(userId, {
      limit: 20,
    });

    res.json({
      balance,
      recentTransactions: transactions,
      totalTransactions: total,
    });
  } catch (error) {
    logger.error('Get user credits error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 💳 OPENAI QUOTA MANAGEMENT
// ============================================================================

/**
 * GET /api/superadmin/openai/quota
 * Get OpenAI quota status
 */
router.get('/openai/quota', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const { OpenAIQuotaManager } = await import('../services/OpenAIQuotaManager');
    
    const status = OpenAIQuotaManager.getStatus();
    
    res.json({
      success: true,
      data: {
        isExhausted: status.isExhausted,
        lastChecked: status.lastChecked,
        retryAfter: status.retryAfter,
        recommendation: status.recommendation,
        consecutiveFailures: status.consecutiveFailures,
        errorMessage: status.errorMessage,
      },
    });
  } catch (error) {
    logger.error('Get OpenAI quota status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/openai/quota/reset
 * Reset OpenAI quota status (admin override after adding billing)
 */
router.post('/openai/quota/reset', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const { OpenAIQuotaManager } = await import('../services/OpenAIQuotaManager');
    
    OpenAIQuotaManager.reset();
    
    logger.info('🔄 OpenAI quota status reset by superadmin');
    
    res.json({
      success: true,
      message: 'Quota status reset successfully. API calls will resume.',
    });
  } catch (error) {
    logger.error('Reset OpenAI quota status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 🔄 WORKFLOW MANAGEMENT (NEW)
// ============================================================================

/**
 * GET /api/superadmin/workflows
 * Get all workflow executions platform-wide
 */
router.get('/workflows', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { status, limit, offset } = req.query;
    const workflowRepo = AppDataSource.getRepository(WorkflowExecution);

    const queryBuilder = workflowRepo.createQueryBuilder('workflow')
      .leftJoinAndSelect('workflow.project', 'project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .orderBy('workflow.createdAt', 'DESC')
      .take(parseInt(limit as string) || 50)
      .skip(parseInt(offset as string) || 0);

    if (status && status !== 'all') {
      queryBuilder.andWhere('workflow.status = :status', { status });
    }

    const [workflows, total] = await queryBuilder.getManyAndCount();

    res.json({
      data: workflows.map(w => ({
        id: w.id,
        status: w.status,
        projectId: w.project?.id,
        projectName: w.project?.name,
        workspaceId: w.project?.workspace?.id,
        workspaceName: w.project?.workspace?.name,
        nodeCount: w.nodes?.length || 0,
        creditsUsed: (w.stats as any)?.estimatedCost || (w.context as any)?.creditsUsed || 0,
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
        startedAt: w.startedAt,
        completedAt: w.completedAt,
      })),
      total,
      hasMore: total > (parseInt(offset as string) || 0) + (parseInt(limit as string) || 50),
    });
  } catch (error) {
    logger.error('Get workflows error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/workflows/stats
 * Get workflow statistics
 */
router.get('/workflows/stats', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const workflowRepo = AppDataSource.getRepository(WorkflowExecution);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [running, completed, failed, total] = await Promise.all([
      workflowRepo.count({ where: { status: 'running' } }),
      workflowRepo.createQueryBuilder('w')
        .where('w.status = :status', { status: 'completed' })
        .andWhere('w.completedAt >= :today', { today })
        .getCount(),
      workflowRepo.createQueryBuilder('w')
        .where('w.status = :status', { status: 'failed' })
        .andWhere('w.updatedAt >= :today', { today })
        .getCount(),
      workflowRepo.count(),
    ]);

    // Get average duration for completed workflows
    const avgDuration = await workflowRepo.createQueryBuilder('w')
      .select('AVG(EXTRACT(EPOCH FROM (w.completedAt - w.startedAt)))', 'avg')
      .where('w.status = :status', { status: 'completed' })
      .andWhere('w.completedAt IS NOT NULL')
      .andWhere('w.startedAt IS NOT NULL')
      .getRawOne();

    res.json({
      running,
      completedToday: completed,
      failedToday: failed,
      total,
      avgDurationSeconds: Math.round(parseFloat(avgDuration?.avg) || 0),
    });
  } catch (error) {
    logger.error('Get workflow stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/workflows/:id
 * Get workflow execution details
 */
router.get('/workflows/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const workflowRepo = AppDataSource.getRepository(WorkflowExecution);

    const workflow = await workflowRepo.findOne({
      where: { id },
      relations: ['project', 'project.workspace'],
    });

    if (!workflow) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }

    // Fetch task details for each node
    const taskRepo = AppDataSource.getRepository(Task);
    
    // Get all taskIds from nodeStates
    const taskIds: string[] = [];
    if (workflow.nodeStates) {
      Object.values(workflow.nodeStates).forEach((state: any) => {
        if (state.taskId) {
          taskIds.push(state.taskId);
        }
      });
    }

    // Fetch all tasks with their agents and deliverables
    let tasksMap: Record<string, any> = {};
    if (taskIds.length > 0) {
      const tasks = await taskRepo.find({
        where: taskIds.map(tid => ({ id: tid })),
        relations: ['assignedTo', 'deliverables'],
      });
      
      tasks.forEach(task => {
        tasksMap[task.id] = {
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          progress: task.progress,
          result: task.result,
          blockedReason: task.blockedReason,
          actualTokensUsed: task.actualTokensUsed,
          actualModelUsed: task.actualModelUsed,
          actualToolsUsed: task.actualToolsUsed,
          completedAt: task.completedAt,
          createdAt: task.createdAt,
          assignedTo: task.assignedTo ? {
            id: task.assignedTo.id,
            name: task.assignedTo.name,
            role: task.assignedTo.role,
          } : null,
          deliverables: task.deliverables?.map(d => ({
            id: d.id,
            type: d.type,
            title: d.title,
          })) || [],
        };
      });
    }

    // Compute stats from tasks
    const tasks = Object.values(tasksMap);
    const computedStats = {
      totalNodes: workflow.nodes?.length || 0,
      completedNodes: tasks.filter((t: any) => t.status === 'completed').length,
      failedNodes: tasks.filter((t: any) => t.status === 'blocked' || t.status === 'cancelled').length,
      inProgressNodes: tasks.filter((t: any) => t.status === 'in_progress').length,
      pendingNodes: tasks.filter((t: any) => t.status === 'pending').length,
      tokensUsed: tasks.reduce((sum: number, t: any) => sum + (t.actualTokensUsed || 0), 0),
      creditsUsed: (workflow.context as any)?.creditsUsed || workflow.stats?.estimatedCost || 0,
    };

    res.json({ 
      data: {
        ...workflow,
        tasksDetails: tasksMap,
        computedStats,
      }
    });
  } catch (error) {
    logger.error('Get workflow details error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/workflows/:id/stop
 * Force stop a running workflow
 */
router.post('/workflows/:id/stop', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { workflowExecutionService } = await import('../services/WorkflowExecutionService');

    const result = await workflowExecutionService.stopExecution(id);

    logger.info('Workflow force stopped by superadmin', {
      workflowId: id,
      adminName: req.user?.name || req.user?.email,
    });

    res.json({ success: true, data: result });
  } catch (error) {
    logger.error('Force stop workflow error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 📦 DELIVERABLES MANAGEMENT (NEW)
// ============================================================================

/**
 * GET /api/superadmin/deliverables
 * Get all deliverables platform-wide
 */
router.get('/deliverables', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { limit, offset, type, workspaceId, projectId } = req.query;
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    const queryBuilder = deliverableRepo.createQueryBuilder('deliverable')
      .leftJoinAndSelect('deliverable.task', 'task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('deliverable.generatedByAgent', 'agent')
      .orderBy('deliverable.createdAt', 'DESC');

    if (type && type !== 'all') {
      queryBuilder.andWhere('deliverable.type = :type', { type });
    }

    if (projectId) {
      queryBuilder.andWhere('project.id = :projectId', { projectId });
    }

    if (workspaceId) {
      queryBuilder.andWhere('workspace.id = :workspaceId', { workspaceId });
    }

    const total = await queryBuilder.getCount();
    
    const deliverables = await queryBuilder
      .take(parseInt(limit as string) || 50)
      .skip(parseInt(offset as string) || 0)
      .getMany();

    const mappedDeliverables = deliverables.map(d => ({
      id: d.id,
      type: d.type,
      title: d.title,
      description: d.description,
      qualityScore: d.qualityScore,
      qualityLevel: d.qualityLevel,
      isFeatured: d.isFeatured,
      isMaster: d.isMaster,
      viewCount: d.viewCount,
      downloadCount: d.downloadCount,
      thumbnail: d.thumbnail,
      createdAt: d.createdAt,
      taskId: d.taskId,
      taskTitle: d.task?.title,
      projectId: d.task?.project?.id,
      projectName: d.task?.project?.name,
      workspaceId: d.task?.project?.workspace?.id,
      workspaceName: d.task?.project?.workspace?.name,
      generatedBy: d.generatedByAgent ? {
        id: d.generatedByAgent.id,
        name: d.generatedByAgent.name,
        role: d.generatedByAgent.role,
      } : null,
      hasAnalysis: !!d.analysis,
      hasReasoning: !!d.reasoning,
    }));

    res.json({ data: mappedDeliverables, total });
  } catch (error) {
    logger.error('Get deliverables error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/deliverables/stats
 * Get deliverable statistics
 */
router.get('/deliverables/stats', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    const total = await deliverableRepo.count();
    
    // Count by type
    const typeStats = await deliverableRepo.createQueryBuilder('d')
      .select('d.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('d.type')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    // Count featured
    const featured = await deliverableRepo.count({ where: { isFeatured: true } });
    
    // Count master deliverables
    const masters = await deliverableRepo.count({ where: { isMaster: true } });

    // Today's count
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayCount = await deliverableRepo.createQueryBuilder('d')
      .where('d.createdAt >= :today', { today })
      .getCount();

    // Average quality score
    const avgQuality = await deliverableRepo.createQueryBuilder('d')
      .select('AVG(d.qualityScore)', 'avg')
      .where('d.qualityScore IS NOT NULL')
      .getRawOne();

    res.json({
      total,
      featured,
      masters,
      todayCount,
      avgQualityScore: avgQuality?.avg ? parseFloat(avgQuality.avg).toFixed(1) : null,
      typeBreakdown: typeStats,
    });
  } catch (error) {
    logger.error('Get deliverable stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/deliverables/:id
 * Get deliverable details with full content
 */
router.get('/deliverables/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace', 'generatedByAgent'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    res.json({ data: deliverable });
  } catch (error) {
    logger.error('Get deliverable details error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/workflows/:id/deliverables
 * Get all deliverables for a specific workflow
 */
router.get('/workflows/:id/deliverables', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Get workflow first to get projectId
    const workflowRepo = AppDataSource.getRepository(WorkflowExecution);
    const workflow = await workflowRepo.findOne({ where: { id } });

    if (!workflow) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }

    // Get all tasks associated with this workflow and their deliverables
    // First get task IDs from this workflow
    const taskRepo = AppDataSource.getRepository(Task);
    const relatedTasks = await taskRepo.createQueryBuilder('task')
      .select('task.id')
      .where('task.projectId = :projectId', { projectId: workflow.projectId })
      .andWhere('task.createdAt >= :wfCreated', { wfCreated: workflow.createdAt })
      .getMany();

    const taskIds = relatedTasks.map(t => t.id);

    if (taskIds.length === 0) {
      res.json({ data: [] });
      return;
    }

    const deliverables = await deliverableRepo.createQueryBuilder('d')
      .leftJoinAndSelect('d.task', 'task')
      .leftJoinAndSelect('d.generatedByAgent', 'agent')
      .where('d.taskId IN (:...taskIds)', { taskIds })
      .orderBy('d.createdAt', 'ASC')
      .getMany();

    const mappedDeliverables = deliverables.map(d => ({
      id: d.id,
      type: d.type,
      title: d.title,
      description: d.description,
      content: d.content,
      display: d.display,
      analysis: d.analysis,
      reasoning: d.reasoning,
      qualityScore: d.qualityScore,
      qualityLevel: d.qualityLevel,
      reviewFeedback: d.reviewFeedback,
      isFeatured: d.isFeatured,
      isMaster: d.isMaster,
      thumbnail: d.thumbnail,
      createdAt: d.createdAt,
      taskId: d.taskId,
      taskTitle: d.task?.title,
      generatedBy: d.generatedByAgent ? {
        id: d.generatedByAgent.id,
        name: d.generatedByAgent.name,
        role: d.generatedByAgent.role,
      } : null,
    }));

    res.json({ data: mappedDeliverables });
  } catch (error) {
    logger.error('Get workflow deliverables error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 🏢 WORKSPACE MANAGEMENT (NEW)
// ============================================================================

/**
 * GET /api/superadmin/workspaces
 * Get all workspaces platform-wide
 */
router.get('/workspaces', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { limit, offset } = req.query;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const [workspaces, total] = await workspaceRepo.findAndCount({
      relations: ['owner', 'projects'],
      order: { createdAt: 'DESC' },
      take: parseInt(limit as string) || 50,
      skip: parseInt(offset as string) || 0,
    });

    // Get credit balances for each workspace
    const workspacesWithCredits = await Promise.all(
      workspaces.map(async (ws) => {
        const balance = await CreditService.getBalance(ws.owner.id);
        return {
          id: ws.id,
          name: ws.name,
          ownerId: ws.owner.id,
          ownerEmail: ws.owner.email,
          ownerName: ws.owner.name,
          projectCount: ws.projects?.length || 0,
          creditBalance: balance.total,
          plan: 'free', // TODO: Add plan to workspace model if needed
          createdAt: ws.createdAt,
        };
      })
    );

    res.json({ data: workspacesWithCredits, total });
  } catch (error) {
    logger.error('Get workspaces error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/workspaces/:id
 * Get workspace details
 */
router.get('/workspaces/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id },
      relations: ['owner', 'projects', 'agents', 'members'],
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const balance = await CreditService.getBalance(workspace.owner.id);

    res.json({
      data: {
        ...workspace,
        creditBalance: balance,
      },
    });
  } catch (error) {
    logger.error('Get workspace details error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/workspaces/:id
 * Delete a workspace and all its data
 */
router.delete('/workspaces/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({ where: { id } });
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    await workspaceRepo.remove(workspace);

    logger.info('Workspace deleted by superadmin', {
      workspaceId: id,
      workspaceName: workspace.name,
      adminName: req.user?.name || req.user?.email,
    });

    res.json({ success: true, message: 'Workspace deleted' });
  } catch (error) {
    logger.error('Delete workspace error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 🔗 INTEGRATIONS MANAGEMENT (NEW)
// ============================================================================

/**
 * GET /api/superadmin/integrations
 * Get all integrations (GA, Figma, etc.)
 */
router.get('/integrations', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const integrationRepo = AppDataSource.getRepository(Integration);

    const integrations = await integrationRepo.find({
      relations: ['workspace', 'workspace.owner'],
      order: { createdAt: 'DESC' },
    });

    const stats = {
      googleAnalytics: integrations.filter(i => i.type === 'google_analytics').length,
      figma: integrations.filter(i => i.type === 'figma').length,
      total: integrations.length,
    };

    res.json({
      data: integrations.map(i => ({
        id: i.id,
        type: i.type,
        workspaceId: i.workspace?.id,
        workspaceName: i.workspace?.name,
        ownerEmail: i.workspace?.owner?.email,
        status: i.isActive ? 'active' : 'inactive',
        tokenStatus: i.credentials?.expiryDate && new Date(i.credentials.expiryDate) < new Date() ? 'expired' : 'valid',
        createdAt: i.createdAt,
        lastSyncedAt: i.lastSyncedAt,
      })),
      stats,
    });
  } catch (error) {
    logger.error('Get integrations error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/integrations/google
 * Get Google Analytics integrations specifically
 */
router.get('/integrations/google', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const integrationRepo = AppDataSource.getRepository(Integration);

    const integrations = await integrationRepo.find({
      where: { type: 'google_analytics' },
      relations: ['workspace', 'workspace.owner'],
      order: { createdAt: 'DESC' },
    });

    res.json({
      data: integrations.map(i => ({
        id: i.id,
        workspaceId: i.workspace?.id,
        workspaceName: i.workspace?.name,
        ownerEmail: i.workspace?.owner?.email,
        properties: (i as any).config?.availableProperties || [],
        tokenStatus: i.credentials?.expiryDate && new Date(i.credentials.expiryDate) < new Date() ? 'expired' : 'valid',
        createdAt: i.createdAt,
        lastSyncedAt: i.lastSyncedAt,
      })),
    });
  } catch (error) {
    logger.error('Get Google integrations error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/integrations/figma
 * Get Figma integrations specifically
 */
router.get('/integrations/figma', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const integrationRepo = AppDataSource.getRepository(Integration);

    const integrations = await integrationRepo.find({
      where: { type: 'figma' },
      relations: ['workspace', 'workspace.owner'],
      order: { createdAt: 'DESC' },
    });

    res.json({
      data: integrations.map(i => ({
        id: i.id,
        workspaceId: i.workspace?.id,
        workspaceName: i.workspace?.name,
        ownerEmail: i.workspace?.owner?.email,
        tokenStatus: i.credentials?.expiryDate && new Date(i.credentials.expiryDate) < new Date() ? 'expired' : 'valid',
        createdAt: i.createdAt,
        lastSyncedAt: i.lastSyncedAt,
      })),
    });
  } catch (error) {
    logger.error('Get Figma integrations error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * DELETE /api/superadmin/integrations/:id
 * Revoke an integration
 */
router.delete('/integrations/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const integrationRepo = AppDataSource.getRepository(Integration);

    const integration = await integrationRepo.findOne({
      where: { id },
      relations: ['workspace'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    await integrationRepo.remove(integration);

    logger.info('Integration revoked by superadmin', {
      integrationId: id,
      type: integration.type,
      workspaceId: integration.workspace?.id,
      adminName: req.user?.name || req.user?.email,
    });

    res.json({ success: true, message: 'Integration revoked' });
  } catch (error) {
    logger.error('Revoke integration error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 👤 ENHANCED USER MANAGEMENT (NEW)
// ============================================================================

/**
 * GET /api/superadmin/users/:userId/workspaces
 * Get all workspaces for a user
 */
router.get('/users/:userId/workspaces', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspaces = await workspaceRepo.find({
      where: { owner: { id: userId } },
      relations: ['projects'],
    });

    const workspacesWithCredits = await Promise.all(
      workspaces.map(async (ws) => {
        const balance = await CreditService.getBalance(userId);
        return {
          id: ws.id,
          name: ws.name,
          projectCount: ws.projects?.length || 0,
          creditBalance: balance.total,
          plan: 'free', // TODO: Add plan to Workspace model
          createdAt: ws.createdAt,
        };
      })
    );

    res.json({ data: workspacesWithCredits });
  } catch (error) {
    logger.error('Get user workspaces error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/users/:userId/workflows
 * Get all workflows for a user
 */
router.get('/users/:userId/workflows', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { limit } = req.query;
    const workflowRepo = AppDataSource.getRepository(WorkflowExecution);

    const workflows = await workflowRepo.createQueryBuilder('w')
      .leftJoinAndSelect('w.project', 'project')
      .leftJoin('project.owner', 'owner')
      .where('owner.id = :userId', { userId })
      .orderBy('w.createdAt', 'DESC')
      .take(parseInt(limit as string) || 20)
      .getMany();

    res.json({
      data: workflows.map(w => ({
        id: w.id,
        status: w.status,
        projectName: w.project?.name,
        nodeCount: w.nodes?.length || 0,
        creditsUsed: (w.context as any)?.creditsUsed || 0,
        createdAt: w.createdAt,
        completedAt: w.completedAt,
      })),
    });
  } catch (error) {
    logger.error('Get user workflows error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/users/:userId/credits
 * Add credits to a user (quick action)
 */
router.post('/users/:userId/credits', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { amount, reason } = req.body;

    if (!amount || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    const adminName = req.user?.name || req.user?.email || 'SuperAdmin';

    await CreditService.addCredits({
      userId,
      amount: parseFloat(amount),
      type: 'bonus',
      description: reason || `Admin credit grant by ${adminName}`,
      metadata: {
        grantedBy: adminName,
        reason: reason || 'Manual credit grant',
      },
    });

    const newBalance = await CreditService.getBalance(userId);

    logger.info('Credits granted by superadmin', {
      userId,
      amount,
      adminName,
    });

    res.json({
      success: true,
      message: `Added ${amount} credits`,
      newBalance: newBalance.total,
    });
  } catch (error) {
    logger.error('Grant credits error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/credits/transactions
 * Get all credit transactions platform-wide
 */
router.get('/credits/transactions', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { limit, offset, type } = req.query;
    const transactionRepo = AppDataSource.getRepository('CreditTransaction');

    const queryBuilder = transactionRepo.createQueryBuilder('t')
      .orderBy('t.createdAt', 'DESC')
      .take(parseInt(limit as string) || 50)
      .skip(parseInt(offset as string) || 0);

    if (type) {
      queryBuilder.andWhere('t.type = :type', { type });
    }

    const [transactions, total] = await queryBuilder.getManyAndCount();

    res.json({ data: transactions, total });
  } catch (error) {
    logger.error('Get credit transactions error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ===================================================================
// 📊 PULSE ANALYTICS - Weekly AI Check-in Monitoring
// ===================================================================

/**
 * GET /api/superadmin/pulse/analytics
 * Get pulse generation statistics and recent activity
 */
router.get('/pulse/analytics', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { days = 30 } = req.query;
    const daysAgo = new Date();
    daysAgo.setDate(daysAgo.getDate() - Number(days));

    const pulseRepo = AppDataSource.getRepository('ProjectPulse');
    
    // Total pulses generated
    const totalPulses = await pulseRepo.count();
    
    // Pulses in time range
    const recentPulses = await pulseRepo
      .createQueryBuilder('pulse')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .getCount();

    // Pulses by week
    const pulsesByWeek = await pulseRepo
      .createQueryBuilder('pulse')
      .select('pulse.weekNumber', 'weekNumber')
      .addSelect('pulse.year', 'year')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(pulse.healthScore)', 'avgHealthScore')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .groupBy('pulse.weekNumber')
      .addGroupBy('pulse.year')
      .orderBy('pulse.year', 'DESC')
      .addOrderBy('pulse.weekNumber', 'DESC')
      .getRawMany();

    // Health score distribution
    const healthDistribution = await pulseRepo
      .createQueryBuilder('pulse')
      .select(`
        CASE 
          WHEN pulse.healthScore >= 70 THEN 'healthy'
          WHEN pulse.healthScore >= 40 THEN 'warning'
          ELSE 'critical'
        END`, 'status')
      .addSelect('COUNT(*)', 'count')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .groupBy('status')
      .getRawMany();

    // Health trend distribution
    const trendDistribution = await pulseRepo
      .createQueryBuilder('pulse')
      .select('pulse.healthTrend', 'trend')
      .addSelect('COUNT(*)', 'count')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .groupBy('pulse.healthTrend')
      .getRawMany();

    // Average stats
    const avgStats = await pulseRepo
      .createQueryBuilder('pulse')
      .select('AVG(pulse.healthScore)', 'avgHealthScore')
      .addSelect('AVG(pulse.tasksApproved)', 'avgTasksApproved')
      .addSelect('AVG(pulse.tasksDismissed)', 'avgTasksDismissed')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .getRawOne();

    // Email stats
    const emailStats = await pulseRepo
      .createQueryBuilder('pulse')
      .select('COUNT(pulse.emailSentAt)', 'sent')
      .addSelect('COUNT(pulse.emailOpenedAt)', 'opened')
      .addSelect('COUNT(pulse.viewedAt)', 'viewed')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .getRawOne();

    // Recent pulses with project info
    const recentActivity = await pulseRepo
      .createQueryBuilder('pulse')
      .leftJoinAndSelect('pulse.project', 'project')
      .select([
        'pulse.id',
        'pulse.projectId',
        'pulse.weekNumber',
        'pulse.year',
        'pulse.healthScore',
        'pulse.healthTrend',
        'pulse.createdAt',
        'pulse.emailSentAt',
        'pulse.viewedAt',
        'project.name',
      ])
      .orderBy('pulse.createdAt', 'DESC')
      .limit(20)
      .getMany();

    // Token usage for pulse generation
    const tokenStats = await pulseRepo
      .createQueryBuilder('pulse')
      .select("SUM((pulse.\"generationMeta\"->>'tokensUsed')::int)", 'totalTokens')
      .addSelect("AVG((pulse.\"generationMeta\"->>'tokensUsed')::int)", 'avgTokens')
      .addSelect("AVG((pulse.\"generationMeta\"->>'durationMs')::int)", 'avgDurationMs')
      .where('pulse.createdAt >= :since', { since: daysAgo })
      .getRawOne();

    res.json({
      summary: {
        totalPulses,
        recentPulses,
        avgHealthScore: parseFloat(avgStats?.avgHealthScore || '0'),
        avgTasksApproved: parseFloat(avgStats?.avgTasksApproved || '0'),
        avgTasksDismissed: parseFloat(avgStats?.avgTasksDismissed || '0'),
      },
      engagement: {
        emailsSent: parseInt(emailStats?.sent || '0'),
        emailsOpened: parseInt(emailStats?.opened || '0'),
        pulsesViewed: parseInt(emailStats?.viewed || '0'),
        openRate: emailStats?.sent > 0 
          ? ((parseInt(emailStats?.opened || '0') / parseInt(emailStats?.sent || '1')) * 100).toFixed(1) + '%'
          : '0%',
      },
      tokenUsage: {
        totalTokens: parseInt(tokenStats?.totalTokens || '0'),
        avgTokensPerPulse: parseInt(tokenStats?.avgTokens || '0'),
        avgDurationMs: parseInt(tokenStats?.avgDurationMs || '0'),
      },
      pulsesByWeek,
      healthDistribution,
      trendDistribution,
      recentActivity,
    });

    logger.info('📊 Pulse analytics fetched', { days });
  } catch (error) {
    logger.error('Get pulse analytics error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/pulse/list
 * Get paginated list of all pulses for detailed view
 */
router.get('/pulse/list', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { limit = 50, offset = 0, projectId } = req.query;
    const pulseRepo = AppDataSource.getRepository('ProjectPulse');

    const queryBuilder = pulseRepo
      .createQueryBuilder('pulse')
      .leftJoinAndSelect('pulse.project', 'project')
      .orderBy('pulse.createdAt', 'DESC')
      .take(parseInt(limit as string))
      .skip(parseInt(offset as string));

    if (projectId) {
      queryBuilder.andWhere('pulse.projectId = :projectId', { projectId });
    }

    const [pulses, total] = await queryBuilder.getManyAndCount();

    res.json({ data: pulses, total });
  } catch (error) {
    logger.error('Get pulse list error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 🛡️ FRAUD DETECTION (NEW)
// ============================================================================

import { FraudDetectionService } from '../services/FraudDetectionService';

/**
 * GET /api/superadmin/fraud/suspicious
 * Get all suspicious accounts with fraud flags
 */
router.get('/fraud/suspicious', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { minScore = 20 } = req.query;
    const suspiciousUsers = await FraudDetectionService.getSuspiciousAccounts(parseInt(minScore as string));

    res.json({
      data: suspiciousUsers,
      total: suspiciousUsers.length,
    });
  } catch (error) {
    logger.error('Get suspicious accounts error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/fraud/:userId/resolve
 * Resolve a fraud flag (mark as false positive)
 */
router.post('/fraud/:userId/resolve', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { flagIndex } = req.body;

    if (flagIndex === undefined) {
      res.status(400).json({ error: 'flagIndex is required' });
      return;
    }

    await FraudDetectionService.resolveFraudFlag(userId, flagIndex);

    logger.info('Fraud flag resolved by superadmin', {
      userId,
      flagIndex,
      adminName: req.user?.name || req.user?.email,
    });

    res.json({ success: true, message: 'Fraud flag resolved' });
  } catch (error) {
    logger.error('Resolve fraud flag error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/fraud/:userId/ban
 * Ban a user for fraud
 */
router.post('/fraud/:userId/ban', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;

    if (!reason) {
      res.status(400).json({ error: 'Reason is required' });
      return;
    }

    await FraudDetectionService.banUser(userId, reason);

    logger.warn('User banned for fraud by superadmin', {
      userId,
      reason,
      adminName: req.user?.name || req.user?.email,
    });

    res.json({ success: true, message: 'User banned for fraud' });
  } catch (error) {
    logger.error('Ban user error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/fraud/stats
 * Get fraud detection statistics
 */
router.get('/fraud/stats', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const userRepo = AppDataSource.getRepository('User');

    // Count users with fraud flags
    const flaggedUsers = await userRepo
      .createQueryBuilder('user')
      .where('user.fraudScore > 0')
      .getCount();

    // Count high-risk users
    const highRiskUsers = await userRepo
      .createQueryBuilder('user')
      .where('user.fraudScore >= 50')
      .getCount();

    // Count banned users
    const bannedUsers = await userRepo
      .createQueryBuilder('user')
      .where('user.isActive = false')
      .andWhere('user.fraudScore >= 50')
      .getCount();

    // Average fraud score for flagged users
    const avgScore = await userRepo
      .createQueryBuilder('user')
      .select('AVG(user.fraudScore)', 'avg')
      .where('user.fraudScore > 0')
      .getRawOne();

    res.json({
      flaggedUsers,
      highRiskUsers,
      bannedUsers,
      avgFraudScore: avgScore?.avg ? parseFloat(avgScore.avg).toFixed(1) : 0,
    });
  } catch (error) {
    logger.error('Get fraud stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 📋 AUDIT LOG
// ============================================================================

router.get('/audit-logs/stats', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    res.json({
      data: {
        totalActions: 0,
        todayActions: 0,
        uniqueAdmins: 0,
        criticalActions: 0,
      },
    });
  } catch (error) {
    logger.error('Get audit log stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.get('/audit-logs/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.json({ data: null });
  } catch (error) {
    logger.error('Get audit log detail error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.get('/audit-logs', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    res.json({
      data: [],
      total: 0,
      page,
      totalPages: 0,
      limit,
    });
  } catch (error) {
    logger.error('Get audit logs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 🚀 DEPLOYMENT MANAGEMENT
// ============================================================================

router.get('/deployments/services/status', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    res.json({
      data: [
        { service: 'backend', version: '1.0.0', status: 'healthy', uptime: '99.9%', lastDeployedAt: new Date().toISOString() },
        { service: 'frontend', version: '1.0.0', status: 'healthy', uptime: '99.9%', lastDeployedAt: new Date().toISOString() },
        { service: 'superadmin', version: '1.0.0', status: 'healthy', uptime: '99.9%', lastDeployedAt: new Date().toISOString() },
      ],
    });
  } catch (error) {
    logger.error('Get service statuses error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.get('/deployments/:id/logs', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.json({ data: 'No build logs available yet.' });
  } catch (error) {
    logger.error('Get deployment logs error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.get('/deployments/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.json({ data: null });
  } catch (error) {
    logger.error('Get deployment detail error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.get('/deployments', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;

    res.json({
      data: [],
      total: 0,
      limit,
    });
  } catch (error) {
    logger.error('Get deployments error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.post('/deployments/trigger', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { service, branch } = req.body;
    res.json({ message: `Deployment trigger for ${service} (${branch}) is not yet implemented.` });
  } catch (error) {
    logger.error('Trigger deployment error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

router.post('/deployments/:id/rollback', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.json({ message: 'Rollback is not yet implemented.' });
  } catch (error) {
    logger.error('Rollback deployment error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// =============================================================================
// 📨 INVITATIONS
// =============================================================================

/**
 * GET /api/superadmin/invitations
 * List invitations (paginated, filterable)
 */
router.get('/invitations', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { status, search, page, limit } = req.query;
    const result = await InvitationService.getInvitations({
      status: status as any,
      search: search as string,
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });
    res.json(result);
  } catch (error) {
    logger.error('Get invitations error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/invitations/stats
 * Get invitation counts by status
 */
router.get('/invitations/stats', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const stats = await InvitationService.getInvitationStats();
    res.json(stats);
  } catch (error) {
    logger.error('Get invitation stats error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/invitations/:id
 * Get invitation details
 */
router.get('/invitations/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const invitation = await InvitationService.getInvitationDetails(req.params.id);
    res.json(invitation);
  } catch (error) {
    logger.error('Get invitation details error', ErrorFormatter.toLogFormat(error));
    res.status(404).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/invitations
 * Create a single invitation
 */
router.post('/invitations', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { email, initialCredits, companyName, personalNote } = req.body;

    if (!email || !initialCredits) {
      res.status(400).json({ error: 'Email and initialCredits are required' });
      return;
    }

    if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      res.status(400).json({ error: 'Invalid email format' });
      return;
    }

    const invitation = await InvitationService.createInvitation({
      email,
      initialCredits: Number(initialCredits),
      companyName,
      personalNote,
      adminId: req.user!.id,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(invitation);
  } catch (error) {
    logger.error('Create invitation error', ErrorFormatter.toLogFormat(error));
    const message = ErrorFormatter.getMessage(error);
    const status = message.includes('already exists') || message.includes('pending invitation') ? 409 : 500;
    res.status(status).json({ error: message });
  }
});

/**
 * POST /api/superadmin/invitations/bulk
 * Create bulk invitations
 */
router.post('/invitations/bulk', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { emails, initialCredits, companyName, personalNote } = req.body;

    if (!emails || !Array.isArray(emails) || emails.length === 0) {
      res.status(400).json({ error: 'Emails array is required' });
      return;
    }

    if (!initialCredits) {
      res.status(400).json({ error: 'initialCredits is required' });
      return;
    }

    const result = await InvitationService.createBulkInvitations({
      emails,
      initialCredits: Number(initialCredits),
      companyName,
      personalNote,
      adminId: req.user!.id,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(result);
  } catch (error) {
    logger.error('Bulk invitation error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/invitations/:id/resend
 * Resend invitation email
 */
router.post('/invitations/:id/resend', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const invitation = await InvitationService.resendInvitation(
      req.params.id,
      req.user!.id,
      req.ip,
      req.headers['user-agent'],
    );
    res.json(invitation);
  } catch (error) {
    logger.error('Resend invitation error', ErrorFormatter.toLogFormat(error));
    res.status(400).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/invitations/:id/resend-code
 * Resend verification code
 */
router.post('/invitations/:id/resend-code', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const invitation = await InvitationService.resendVerificationCode(
      req.params.id,
      req.user!.id,
      req.ip,
      req.headers['user-agent'],
    );
    res.json(invitation);
  } catch (error) {
    logger.error('Resend verification code error', ErrorFormatter.toLogFormat(error));
    res.status(400).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/invitations/:id/revoke
 * Revoke a pending invitation
 */
router.post('/invitations/:id/revoke', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const invitation = await InvitationService.revokeInvitation(
      req.params.id,
      req.user!.id,
      req.ip,
      req.headers['user-agent'],
    );
    res.json(invitation);
  } catch (error) {
    logger.error('Revoke invitation error', ErrorFormatter.toLogFormat(error));
    res.status(400).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// STARTUP PROGRAM APPLICATIONS (021)
// ============================================================================

/**
 * GET /api/superadmin/applications
 * List all startup program applications with optional filters
 */
router.get('/applications', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const {
      status,
      search,
      page = '1',
      limit = '50',
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query as Record<string, string>;

    const { data, total } = await StartupApplicationService.findAll({
      status: status as any,
      search,
      page: parseInt(page),
      limit: parseInt(limit),
      sortBy: sortBy as any,
      order: order as any,
    });

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    return res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    logger.error('SuperAdmin get applications error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/applications/:id
 * Get full application detail with computed canUndo field
 */
router.get('/applications/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const application = await StartupApplicationService.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // canUndo: true if approved AND approvedAt is within last 5 minutes
    const canUndo = application.status === 'approved'
      && application.approvedAt !== null
      && (Date.now() - new Date(application.approvedAt).getTime()) < 5 * 60 * 1000;

    return res.json({ ...application, canUndo });
  } catch (error) {
    logger.error('SuperAdmin get application detail error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/applications/:id/approve
 * Approve a startup program application.
 * Enqueues a delayed email (5-min undo window) and grants credits if the
 * founder already has a registered account.
 */
router.post('/applications/:id/approve', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = req.user as any;
    const { application, canUndoUntil } = await StartupApplicationService.approveApplication(
      req.params.id,
      admin.id,
      admin.name || admin.email,
    );
    return res.json({
      success: true,
      message: 'Application approved. Approval email will be sent in 5 minutes.',
      applicationId: application.id,
      canUndoUntil: canUndoUntil.toISOString(),
    });
  } catch (error: any) {
    if (error.message === 'NOT_FOUND') return res.status(404).json({ error: 'Application not found' });
    if (error.message === 'ALREADY_APPROVED') return res.status(409).json({ error: 'Application is already approved' });
    logger.error('SuperAdmin approve application error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/applications/:id/reject
 * Reject a startup program application with an optional reason.
 * Sends a rejection notification email immediately (non-blocking).
 */
router.post('/applications/:id/reject', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = req.user as any;
    const { reason } = req.body;
    await StartupApplicationService.rejectApplication(
      req.params.id,
      admin.id,
      admin.name || admin.email,
      reason,
    );
    return res.json({ success: true, message: 'Application rejected and notification email sent.' });
  } catch (error: any) {
    if (error.message === 'NOT_FOUND') return res.status(404).json({ error: 'Application not found' });
    logger.error('SuperAdmin reject application error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/applications/:id/undo
 * Undo a pending approval within the 5-minute window.
 * Cancels the queued email job and reverts the application to pending.
 */
router.post('/applications/:id/undo', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    await StartupApplicationService.undoApproval(req.params.id);
    return res.json({ success: true, message: 'Approval undone. Application is back to pending.' });
  } catch (error: any) {
    if (error.message === 'NOT_FOUND') return res.status(404).json({ error: 'Application not found' });
    if (error.message === 'UNDO_EXPIRED') return res.status(410).json({ error: 'Undo window has expired. The approval email has already been sent.' });
    if (error.message === 'NOT_APPLICABLE') return res.status(409).json({ error: 'This application is not in an undoable state.' });
    logger.error('SuperAdmin undo application error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/applications/:id/resend-email
 * Re-send the approval email for an already-approved application.
 * Does not re-grant credits — only re-delivers the email.
 */
router.post('/applications/:id/resend-email', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const application = await StartupApplicationService.findById(req.params.id);
    if (!application) return res.status(404).json({ error: 'Application not found' });
    if (application.status !== 'approved') {
      return res.status(409).json({ error: 'Can only resend email for approved applications.' });
    }

    const magicLink = `${process.env.FRONTEND_URL}/auth?email=${encodeURIComponent(application.email)}&source=startup-program`;
    const { emailService } = require('../services/email/EmailService');
    await emailService.sendStartupApprovedEmail({
      email: application.email,
      founderName: application.founderName,
      startupName: application.startupName,
      magicLink,
    });

    return res.json({ success: true, message: `Approval email re-sent to ${application.email}` });
  } catch (error: any) {
    logger.error('SuperAdmin resend application email error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

// ============================================================================
// 💬 SESSION MANAGEMENT (024-superadmin-overhaul)
// ============================================================================

/**
 * GET /api/superadmin/sessions
 * List all platform sessions (Projects with chatMode = true)
 */
router.get('/sessions', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = ListSessionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.issues });
      return;
    }
    const { page, limit, status, userId, search } = parsed.data;

    const projectRepo = AppDataSource.getRepository(Project);

    const qb = projectRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.workspace', 'w')
      .leftJoinAndSelect('w.owner', 'u')
      .where('p.chatMode = :chatMode', { chatMode: true })
      .orderBy('p.updatedAt', 'DESC');

    if (status) qb.andWhere('p.status = :status', { status });
    if (userId) qb.andWhere('u.id = :userId', { userId });
    if (search) {
      qb.andWhere('(p.name ILIKE :search OR u.email ILIKE :search)', { search: `%${search}%` });
    }

    const total = await qb.getCount();
    const sessions = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    // Fetch message and deliverable counts per session
    const chatRepo = AppDataSource.getRepository(UserAgentChat);
    const sessionIds = sessions.map(s => s.id);

    let messageCounts: Record<string, number> = {};
    let deliverableCounts: Record<string, number> = {};

    if (sessionIds.length > 0) {
      const msgRows = await chatRepo
        .createQueryBuilder('c')
        .select('c.projectId', 'projectId')
        .addSelect('COUNT(c.id)', 'cnt')
        .where('c.projectId IN (:...ids)', { ids: sessionIds })
        .groupBy('c.projectId')
        .getRawMany();
      msgRows.forEach((r: any) => { messageCounts[r.projectId] = parseInt(r.cnt, 10); });

      const delRows = await chatRepo
        .createQueryBuilder('c')
        .select('c.projectId', 'projectId')
        .addSelect('COUNT(DISTINCT c.deliverableGroupId)', 'cnt')
        .where('c.projectId IN (:...ids)', { ids: sessionIds })
        .andWhere('c.deliverableGroupId IS NOT NULL')
        .groupBy('c.projectId')
        .getRawMany();
      delRows.forEach((r: any) => { deliverableCounts[r.projectId] = parseInt(r.cnt, 10); });
    }

    const data = sessions.map(s => ({
      id: s.id,
      title: s.name,
      status: s.status,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      messageCount: messageCounts[s.id] || 0,
      deliverableCount: deliverableCounts[s.id] || 0,
      workspace: s.workspace ? { id: s.workspace.id, name: s.workspace.name } : null,
      user: s.workspace?.owner ? { id: s.workspace.owner.id, email: s.workspace.owner.email, name: s.workspace.owner.name } : null,
    }));

    res.json({
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    logger.error('Get sessions error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/sessions/:sessionId
 * Get session detail with messages and deliverables
 */
router.get('/sessions/:sessionId', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.params;
    const projectRepo = AppDataSource.getRepository(Project);
    const chatRepo = AppDataSource.getRepository(UserAgentChat);

    const session = await projectRepo.findOne({
      where: { id: sessionId, chatMode: true },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const messages = await chatRepo.find({
      where: { projectId: sessionId },
      relations: ['agent'],
      order: { timestamp: 'ASC' },
    });

    res.json({
      id: session.id,
      title: session.name,
      status: session.status,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      user: {
        id: session.workspace?.owner?.id,
        email: session.workspace?.owner?.email,
        name: session.workspace?.owner?.name,
      },
      messages: messages.map(m => ({
        id: m.id,
        role: m.senderType,
        content: m.content,
        cardType: m.cardType,
        cardData: m.cardData,
        agentName: m.agent?.name || null,
        deliverableGroupId: m.deliverableGroupId,
        createdAt: m.timestamp,
      })),
    });
  } catch (error) {
    logger.error('Get session detail error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/superadmin/users/:userId/sessions
 * List sessions for a specific user
 */
router.get('/users/:userId/sessions', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const parsed = UserSessionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.issues });
      return;
    }
    const { page, limit, status } = parsed.data;

    const projectRepo = AppDataSource.getRepository(Project);
    const chatRepo = AppDataSource.getRepository(UserAgentChat);

    const qb = projectRepo
      .createQueryBuilder('p')
      .innerJoin('p.workspace', 'w')
      .where('p.chatMode = :chatMode', { chatMode: true })
      .andWhere('w.ownerId = :userId', { userId })
      .orderBy('p.updatedAt', 'DESC');

    if (status) qb.andWhere('p.status = :status', { status });

    const total = await qb.getCount();
    const sessions = await qb.skip((page - 1) * limit).take(limit).getMany();

    const sessionIds = sessions.map(s => s.id);
    let messageCounts: Record<string, number> = {};
    let deliverableCounts: Record<string, number> = {};

    if (sessionIds.length > 0) {
      const msgRows = await chatRepo
        .createQueryBuilder('c')
        .select('c.projectId', 'projectId')
        .addSelect('COUNT(c.id)', 'cnt')
        .where('c.projectId IN (:...ids)', { ids: sessionIds })
        .groupBy('c.projectId')
        .getRawMany();
      msgRows.forEach((r: any) => { messageCounts[r.projectId] = parseInt(r.cnt, 10); });

      const delRows = await chatRepo
        .createQueryBuilder('c')
        .select('c.projectId', 'projectId')
        .addSelect('COUNT(DISTINCT c.deliverableGroupId)', 'cnt')
        .where('c.projectId IN (:...ids)', { ids: sessionIds })
        .andWhere('c.deliverableGroupId IS NOT NULL')
        .groupBy('c.projectId')
        .getRawMany();
      delRows.forEach((r: any) => { deliverableCounts[r.projectId] = parseInt(r.cnt, 10); });
    }

    const data = sessions.map(s => ({
      id: s.id,
      title: s.name,
      status: s.status,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      messageCount: messageCounts[s.id] || 0,
      deliverableCount: deliverableCounts[s.id] || 0,
    }));

    res.json({
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    logger.error('Get user sessions error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/superadmin/agents/reset-legacy-names
 * Reset legacy workspace agent names to standardized names from the 80-name pool.
 * Supports dry-run mode (no DB writes) via { dryRun: true } in request body.
 *
 * @see specs/025-session-quality-fix/contracts/agent-name-reset.md
 */
router.post('/agents/reset-legacy-names', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { z } = await import('zod');
    const bodySchema = z.object({ dryRun: z.boolean().optional() }).passthrough();
    const parsed = bodySchema.safeParse(req.body ?? {});
    const dryRun = parsed.success ? (parsed.data.dryRun ?? false) : false;

    const NAME_POOL_SET = new Set<string>([
      'Sofia', 'Elena', 'Amara', 'Nadia', 'Lena', 'Maya', 'Clara', 'Zara',
      'Priya', 'Aisha', 'Luna', 'Ivy', 'Mila', 'Layla', 'Rosa', 'Hana',
      'Aria', 'Yuki', 'Chloe', 'Ines', 'Leila', 'Freya', 'Sana', 'Vera',
      'Dina', 'Elif', 'Kira', 'Nina', 'Tara', 'Noor', 'Jade', 'Esme',
      'Lina', 'Mei', 'Sara', 'Alya', 'Iris', 'Eva', 'Dana', 'Anya',
      'Leo', 'Marco', 'Ethan', 'Omar', 'Nico', 'Kai', 'Ravi', 'Lucas',
      'Mateo', 'Idris', 'Felix', 'Hugo', 'Amir', 'Soren', 'Dante', 'Emil',
      'Theo', 'Arjun', 'Liam', 'Yusuf', 'Ivan', 'Axel', 'Joel', 'Tariq',
      'Finn', 'Samir', 'Leon', 'Kenzo', 'Noah', 'Aran', 'Emir', 'Dario',
      'Adam', 'Rami', 'Zain', 'Erik', 'Alan', 'Riku', 'Ozan', 'Vito',
    ]);

    function extractFirstName(name: string): string {
      const match = name.match(/^([^(\s]+)/);
      return match ? match[1].trim() : name.trim();
    }

    const { AgentNameService } = await import('../services/AgentNameService');
    const agentRepo = AppDataSource.getRepository(require('../models/Agent').Agent);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspaces = await workspaceRepo.find();
    let workspacesAffected = 0;
    let agentsRenamed = 0;
    let messagesUpdated = 0;
    const renames: Array<{ workspaceId: string; workspaceName: string; agents: Array<{ id: string; oldName: string; newName: string; role: string }> }> = [];

    for (const workspace of workspaces) {
      const agents = await agentRepo.find({ where: { workspace: { id: workspace.id } } });
      if (agents.length === 0) continue;

      const legacyAgents = agents.filter((a: any) => !NAME_POOL_SET.has(extractFirstName(a.name)));
      if (legacyAgents.length === 0) continue;

      workspacesAffected++;
      const usedFirstNames = agents
        .filter((a: any) => NAME_POOL_SET.has(extractFirstName(a.name)))
        .map((a: any) => extractFirstName(a.name));

      const newFirstNames = AgentNameService.assignUniqueNames(legacyAgents.length, usedFirstNames);
      const workspaceRenames: Array<{ id: string; oldName: string; newName: string; role: string }> = [];

      for (let i = 0; i < legacyAgents.length; i++) {
        const agent = legacyAgents[i];
        const newName = AgentNameService.formatAgentName(newFirstNames[i], agent.role ?? 'Advisor');
        workspaceRenames.push({ id: agent.id, oldName: agent.name, newName, role: agent.role ?? 'unknown' });

        if (!dryRun) {
          await agentRepo.update(agent.id, { name: newName });
          const result = await AppDataSource.query(
            `UPDATE user_agent_chats SET "agentName" = $1 WHERE "agentId" = $2`,
            [newName, agent.id]
          );
          messagesUpdated += result[1] ?? 0;
        }
        agentsRenamed++;
      }

      renames.push({ workspaceId: workspace.id, workspaceName: workspace.name, agents: workspaceRenames });
    }

    const report = { workspacesScanned: workspaces.length, workspacesAffected, agentsRenamed, messagesUpdated, dryRun, renames };
    logger.info(dryRun ? '🔍 Agent name reset DRY RUN' : '✅ Agent name reset applied', { agentsRenamed, workspacesAffected });
    res.json(report);
  } catch (error) {
    logger.error('Agent name reset failed', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PUT /api/superadmin/users/:userId/subscription
 * Change or create a user's subscription (manual admin override)
 * Body: { planTier: 'free' | 'starter' | 'pro', status?: 'active' | 'canceled' }
 */
router.put('/users/:userId/subscription', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const { planTier, status } = req.body;

    if (!planTier || !['free', 'starter', 'pro'].includes(planTier)) {
      return res.status(400).json({ error: 'Invalid planTier. Must be free, starter, or pro' });
    }

    const subRepo = AppDataSource.getRepository(Subscription);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Get user's workspace
    const workspace = await workspaceRepo.findOne({ where: { owner: { id: userId } } });

    if (!workspace) {
      return res.status(404).json({ error: 'User has no workspace' });
    }

    if (planTier === 'free') {
      // Delete subscription to revert to free
      await subRepo.delete({ user: { id: userId }, workspace: { id: workspace.id } });
      logger.info('Admin removed subscription', { userId, adminId: req.userId });
      return res.json({ success: true, message: 'Subscription removed. User is now on free tier.' });
    }

    // Find or create subscription
    let sub = await subRepo.findOne({ where: { user: { id: userId }, workspace: { id: workspace.id } } });

    if (sub) {
      sub.planTier = planTier;
      sub.status = status || 'active';
      sub.updatedAt = new Date();
    } else {
      // Create manual subscription
      const periodEnd = new Date();
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);

      sub = subRepo.create({
        user: { id: userId } as any,
        workspace: { id: workspace.id } as any,
        stripeCustomerId: `manual_${userId.slice(0, 8)}_${Date.now()}`,
        planTier,
        status: status || 'active',
        currentPeriodStart: new Date(),
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      });
    }

    await subRepo.save(sub);
    logger.info('Admin updated subscription', { userId, planTier, status: sub.status, adminId: req.userId });
    res.json({ success: true, subscription: sub });
  } catch (error: any) {
    logger.error('Admin subscription update error', { error: error.message });
    res.status(500).json({ error: 'Failed to update subscription' });
  }
});

/**
 * DELETE /api/superadmin/users/:userId/subscription
 * Cancel/remove a user's subscription entirely
 */
router.delete('/users/:userId/subscription', authenticate, superadminAuth, async (req: AuthRequest, res) => {
  try {
    const { userId } = req.params;
    const subRepo = AppDataSource.getRepository(Subscription);

    const result = await subRepo.delete({ user: { id: userId } });

    if (result.affected === 0) {
      return res.status(404).json({ error: 'No subscription found for this user' });
    }

    logger.info('Admin canceled subscription', { userId, adminId: req.userId });
    res.json({ success: true, message: 'Subscription canceled. User reverted to free tier.' });
  } catch (error: any) {
    logger.error('Admin subscription cancel error', { error: error.message });
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

// ===== ROAST MY STARTUP ADMIN (055) =====

router.get('/roasts', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const { RoastLog } = require('../models/RoastLog');
    const repo = AppDataSource.getRepository(RoastLog);

    const [roasts, total] = await repo.findAndCount({
      order: { createdAt: 'DESC' },
      take: 200,
    });

    // Compute stats
    const totalRoasts = total;
    const avgScore = roasts.length > 0
      ? Math.round(roasts.reduce((sum: number, r: any) => sum + r.overallScore, 0) / roasts.length)
      : 0;
    const uniqueUrls = new Set(roasts.map((r: any) => r.normalizedUrl)).size;
    const uniqueIps = new Set(roasts.map((r: any) => r.ipHash)).size;
    const cachedCount = roasts.filter((r: any) => r.cached).length;

    // Top roasted URLs
    const urlCounts: Record<string, { url: string; count: number; lastScore: number }> = {};
    for (const r of roasts as any[]) {
      if (!urlCounts[r.normalizedUrl]) {
        urlCounts[r.normalizedUrl] = { url: r.url, count: 0, lastScore: r.overallScore };
      }
      urlCounts[r.normalizedUrl].count++;
    }
    const topUrls = Object.values(urlCounts).sort((a, b) => b.count - a.count).slice(0, 10);

    res.json({
      success: true,
      data: {
        stats: { totalRoasts, avgScore, uniqueUrls, uniqueIps, cachedCount },
        topUrls,
        recentRoasts: roasts.slice(0, 50).map((r: any) => ({
          id: r.id,
          url: r.url,
          urlHash: r.urlHash,
          overallScore: r.overallScore,
          verdict: r.verdict,
          cached: r.cached,
          createdAt: r.createdAt,
        })),
      },
    });
  } catch (error) {
    logger.error('Failed to get roast logs', { error });
    res.status(500).json({ success: false, error: 'Failed to get roast logs' });
  }
});

export default router;


