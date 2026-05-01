import { Router } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { UserAgentChat } from '../models/UserAgentChat';
import { Project } from '../models/Project';
import { Workspace } from '../models/Workspace';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { SessionService } from '../services/SessionService';
import { formatRoleLabel } from '../utils/formatRoleLabel';
import { IntentDetectionService } from '../services/IntentDetectionService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { chatMessageLimiter } from '../middleware/rateLimiter';
import {
  CreateSessionSchema,
  SendMessageSchema,
  UpdateCardSchema,
  renameSessionSchema,
} from '../schemas/session.schemas';
import { ShareToggleSchema, ExportSessionSchema } from '../schemas/session-export.schemas';
import { validateUUID } from '../middleware/validateUUID';
import crypto from 'crypto';
import { CardExportService } from '../services/CardExportService';
import { PDFService } from '../services/PDFService';

const router = Router();
const chatRepo = () => AppDataSource.getRepository(UserAgentChat);
const projectRepo = () => AppDataSource.getRepository(Project);

// 061 fix: validate UUID params to prevent PostgreSQL "invalid input syntax" crashes
const validateSessionId = validateUUID('sessionId');

/** Verify the user owns the workspace containing this project */
async function verifyOwnership(sessionId: string, userId: string): Promise<boolean> {
  const project = await projectRepo().findOne({
    where: { id: sessionId },
    relations: ['workspace'],
  });
  return project?.workspace?.ownerId === userId;
}

/**
 * GET /api/sessions/public/:shareToken
 * Public endpoint — no auth required. Retrieves a shared card by its share token.
 */
router.get('/public/:shareToken', async (req, res) => {
  try {
    const { shareToken } = req.params;

    const msg = await chatRepo()
      .createQueryBuilder('msg')
      .where("msg.metadata->>'shareToken' = :token", { token: shareToken })
      .leftJoinAndSelect('msg.agent', 'agent')
      .getOne();

    if (!msg || msg.metadata?.isPublic === false) {
      return res.status(404).json({ error: 'Share link not found or no longer available' });
    }

    // Increment view count
    msg.metadata = {
      ...(msg.metadata ?? {}),
      viewCount: (msg.metadata?.viewCount || 0) + 1,
    };
    await chatRepo().save(msg);

    // Fetch session title from project
    let sessionTitle = 'Session';
    if (msg.projectId) {
      const project = await projectRepo().findOne({ where: { id: msg.projectId } });
      if (project) sessionTitle = (project as any).title || (project as any).name || 'Session';
    }

    return res.json({
      id: msg.id,
      cardType: msg.cardType,
      cardData: msg.cardData,
      content: msg.content,
      agentName: msg.agent?.name || 'Agent',
      agentRole: msg.agent?.role || 'Assistant',
      createdAt: msg.timestamp,
      sessionTitle,
    });
  } catch (err: any) {
    logger.error('Error fetching shared card', { error: err.message });
    return res.status(500).json({ error: 'Failed to fetch shared card' });
  }
});

/**
 * GET /api/sessions/public/session/:shareToken
 * Public endpoint — no auth required. Retrieves all cards from a shared session.
 */
router.get('/public/session/:shareToken', async (req, res) => {
  try {
    const { shareToken } = req.params;

    // Use raw query for JSONB since TypeORM QueryBuilder can have quoting issues
    const projects = await projectRepo().query(
      `SELECT * FROM projects WHERE "productAnalysis"->>'shareToken' = $1 LIMIT 1`,
      [shareToken]
    );
    const project = projects[0];

    if (!project || project.productAnalysis?.isPublic !== true) {
      return res.status(404).json({ error: 'Share link not found or no longer available' });
    }

    const messages = await chatRepo()
      .createQueryBuilder('msg')
      .leftJoinAndSelect('msg.agent', 'agent')
      .where('msg.projectId = :projectId', { projectId: project.id })
      .andWhere('msg.cardType IS NOT NULL')
      .andWhere('msg.cardData IS NOT NULL')
      .orderBy('msg.timestamp', 'ASC')
      .getMany();

    // Sort by card type priority
    const sorted = sortCardsByPriority(messages);

    return res.json({
      sessionTitle: project.title || project.name || 'Session',
      createdAt: project.createdAt,
      cards: sorted.map((msg) => ({
        cardType: msg.cardType,
        cardData: msg.cardData,
        agentName: msg.agent?.name || 'Agent',
        agentRole: msg.agent?.role || 'Assistant',
      })),
    });
  } catch (err: any) {
    logger.error('Error fetching shared session', { error: err.message, stack: err.stack });
    return res.status(500).json({ error: 'Failed to fetch shared session' });
  }
});

/**
 * GET /api/sessions
 * List all chat sessions for the authenticated user
 */
router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const sessions = await SessionService.getSessions(req.userId!);

    const sessionSummaries = await Promise.all(
      sessions.map(async (s) => {
        const lastMsg = await chatRepo().findOne({
          where: { projectId: s.id },
          order: { timestamp: 'DESC' },
        });
        const msgCount = await chatRepo().count({ where: { projectId: s.id } });

        return {
          id: s.id,
          name: s.name,
          lastMessage: lastMsg?.content?.slice(0, 80) ?? null,
          messageCount: msgCount,
          agentCount: 0,
          updatedAt: s.updatedAt,
          createdAt: s.createdAt,
        };
      })
    );

    return res.json({ sessions: sessionSummaries });
  } catch (err: any) {
    logger.error('Error listing sessions', { error: err.message });
    return res.status(500).json({ error: 'Failed to list sessions' });
  }
});

/**
 * POST /api/sessions
 * Create a new chat session
 */
router.post('/', authenticate, async (req: AuthRequest, res) => {
  const parsed = CreateSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Validation error',
      details: parsed.error.errors,
    });
  }

  try {
    // Get first workspace for user — auto-create if missing
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    let workspace = await workspaceRepo.findOne({
      where: { ownerId: req.userId! } as any,
    });

    if (!workspace) {
      logger.info('🏗️ Auto-creating default workspace for user', { userId: req.userId });
      workspace = workspaceRepo.create({
        name: 'My Workspace',
        description: null,
        ownerId: req.userId!,
        backgroundTheme: 'default-office',
        isActive: true,
      });
      await workspaceRepo.save(workspace);

      // Seed default agent team
      const agentRepo = AppDataSource.getRepository(Agent);
      const defaultAgents = [
        { name: 'Maya',  role: 'Product Manager',        color: '#6172F3' },
        { name: 'Kai',   role: 'Product Designer',       color: '#8B5CF6' },
        { name: 'Lena',  role: 'Competitive Strategist',  color: '#EC4899' },
        { name: 'Arjun', role: 'Software Developer',     color: '#0891B2' },
      ];

      for (let i = 0; i < defaultAgents.length; i++) {
        const def = defaultAgents[i];
        const agent = agentRepo.create({
          workspace: { id: workspace.id },
          name: def.name,
          role: def.role,
          seniorityLevel: 'senior',
          color: def.color,
          profilePicture: null,
          avatarConfig: null,
          position: { x: 100 + i * 200, y: 200, rotation: 0 },
          personalityTraits: { communicationStyle: 'friendly', decisionMaking: 'data-driven', workStyle: 'thorough' },
          llmProvider: 'openai',
          llmModel: 'gpt-4o-mini',
          systemPrompt: `You are ${def.name}, a ${def.role}. You help founders validate and build their product ideas.`,
          temperature: 0.7,
          skills: [],
          canApproveDecisions: false,
          status: 'idle',
          isActive: true,
          isVisible: true,
          isAutoCreated: false,
        });
        await agentRepo.save(agent);
      }

      logger.info('✅ Default workspace + 4 agents created', { workspaceId: workspace.id, userId: req.userId });
    }

    const session = await SessionService.createSession(req.userId!, workspace.id, parsed.data);

    return res.status(201).json({
      session: {
        id: session.id,
        name: session.name,
        workspaceId: workspace.id,
        agents: [],
        welcomeMessage: session.chatWelcomeMessage ?? null,
        messageCount: 0,
        agentCount: 0,
        updatedAt: session.updatedAt,
        createdAt: session.createdAt,
      },
    });
  } catch (err: any) {
    logger.error('Error creating session', { error: err.message });
    return res.status(500).json({ error: 'Failed to create session' });
  }
});

/**
 * GET /api/sessions/:sessionId
 * Get session details + recent messages
 */
router.get('/:sessionId', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  try {
    const { session, messages, agents } = await SessionService.getSession(
      req.params.sessionId,
      req.userId!
    );

    return res.json({
      session: {
        id: session.id,
        name: session.name,
        welcomeMessage: session.chatWelcomeMessage ?? null,
        updatedAt: session.updatedAt,
        createdAt: session.createdAt,
        agents: agents.map((a) => ({
          id: a.id,
          name: a.name,
          role: a.role,
          color: (a as any).color ?? '#6172f3',
          status: 'idle',
        })),
        messageCount: messages.length,
        agentCount: agents.length,
        recentMessages: messages.map(formatMessage),
      },
    });
  } catch (err: any) {
    if (err.message === 'Session not found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (err.message === 'Access denied') {
      return res.status(403).json({ error: 'Access denied' });
    }
    logger.error('Error getting session', { error: err.message });
    return res.status(500).json({ error: 'Failed to get session' });
  }
});

/**
 * POST /api/sessions/:sessionId/suggestions
 * Re-generate follow-up suggestions for an existing session on load
 */
router.post('/:sessionId/suggestions', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  try {
    await SessionService.regenerateSuggestionsForSession(req.params.sessionId, req.userId!);
    return res.json({ ok: true });
  } catch (err: any) {
    if (err.message === 'Session not found') return res.status(404).json({ error: 'Session not found' });
    if (err.message === 'Access denied') return res.status(403).json({ error: 'Access denied' });
    logger.warn('Failed to regenerate suggestions', { sessionId: req.params.sessionId, error: err.message });
    return res.json({ ok: true }); // Fail silently — suggestions are non-critical
  }
});

/**
 * GET /api/sessions/:sessionId/messages
 * Paginated message history
 */
router.get('/:sessionId/messages', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 50), 200);
    const before = req.query.before as string | undefined;

    const { messages, hasMore, nextCursor } = await SessionService.getMessages(
      req.params.sessionId,
      req.userId!,
      limit,
      before
    );

    return res.json({
      messages: messages.map(formatMessage),
      hasMore,
      nextCursor,
    });
  } catch (err: any) {
    logger.error('Error fetching messages', { error: err.message });
    return res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

/**
 * POST /api/sessions/:sessionId/messages
 * Send a message to the session
 */
router.post('/:sessionId/messages', validateSessionId, authenticate, chatMessageLimiter, async (req: AuthRequest, res) => {
  const parsed = SendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Validation error',
      details: parsed.error.errors,
    });
  }

  // Verify workspace ownership
  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const { userMessage, agentTarget, clarification } = await SessionService.sendMessage(
      req.params.sessionId,
      req.userId!,
      parsed.data
    );

    // Fire intent detection asynchronously (non-blocking)
    getWorkspaceId(req.params.sessionId).then((workspaceId) => {
      if (!workspaceId) return;
      IntentDetectionService.detectIntegration(
        parsed.data.content,
        req.params.sessionId,
        workspaceId
      ).then((result) => {
        if (!result) return;
        // Save intent card
        const intentMessageId = crypto.randomUUID();
        chatRepo()
          .save(
            chatRepo().create({
              user: { id: req.userId! },
              agent: null,
              senderType: 'system',
              content: result.detectedIntent,
              projectId: req.params.sessionId,
              cardType: 'intent_integration',
              cardData: {
                type: 'intent_integration',
                ...result,
                agentName: 'System',
                agentRole: 'integration',
                generatedAt: new Date().toISOString(),
                editable: false,
                exportable: false,
              } as any,
              mentions: null,
            })
          )
          .then((intentMsg) => {
            emitToWorkspace(workspaceId, 'session:intent_detected', {
              sessionId: req.params.sessionId,
              messageId: userMessage.id,
              intentCardMessageId: intentMsg.id,
              integrationId: result.integrationId,
              integrationName: result.integrationName,
              detectedIntent: result.detectedIntent,
              confidence: result.confidence,
              actions: result.actions,
            });
          });
      });

      // Fire cross-project detection asynchronously (non-blocking)
      const referencedProjectIds = parsed.data.referencedProjectIds;
      if (referencedProjectIds && referencedProjectIds.length > 0) {
        SessionService.detectCrossProjectOverlap(
          req.params.sessionId,
          referencedProjectIds,
          parsed.data.content,
          workspaceId
        ).catch((err) => {
          logger.error('Cross-project detection failed (route)', {
            sessionId: req.params.sessionId,
            error: err instanceof Error ? err.message : String(err),
          });
        });
      }
    });

    return res.status(202).json({
      userMessage: formatMessage(userMessage),
      estimatedResponseTime: 30,
      ...(clarification ? { clarification } : {}),
    });
  } catch (err: any) {
    if (err.message === 'Session not found') {
      return res.status(404).json({ error: 'Session not found' });
    }
    logger.error('Error sending message', { error: err.message });
    return res.status(500).json({ error: 'Failed to send message' });
  }
});

/**
 * PATCH /api/sessions/:sessionId/messages/:messageId/card
 * Update card data (user edits a result card)
 */
router.patch('/:sessionId/messages/:messageId/card', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  const parsed = UpdateCardSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation error', details: parsed.error.errors });
  }

  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const msg = await chatRepo().findOne({
      where: { id: req.params.messageId, projectId: req.params.sessionId },
    });

    if (!msg) {
      return res.status(404).json({ error: 'Message not found' });
    }

    // Deep merge cardData
    const merged = { ...(msg.cardData as unknown as Record<string, unknown> ?? {}), ...parsed.data.cardData };
    msg.cardData = merged as any;
    await chatRepo().save(msg);

    return res.json({ message: formatMessage(msg) });
  } catch (err: any) {
    logger.error('Error updating card', { error: err.message });
    return res.status(500).json({ error: 'Failed to update card' });
  }
});

/**
 * POST /api/sessions/:sessionId/messages/:messageId/export
 * Export a result card
 */
router.post('/:sessionId/messages/:messageId/export', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { format } = req.body;
  if (!['pdf', 'markdown', 'csv'].includes(format)) {
    return res.status(400).json({ error: 'Invalid format. Must be pdf, markdown, or csv.' });
  }

  try {
    const msg = await chatRepo().findOne({
      where: { id: req.params.messageId, projectId: req.params.sessionId },
      relations: ['agent'],
    });

    if (!msg) return res.status(404).json({ error: 'Message not found' });

    if (format === 'markdown') {
      const md = cardToMarkdown(msg);
      res.setHeader('Content-Type', 'text/markdown');
      res.setHeader('Content-Disposition', `attachment; filename="export.md"`);
      return res.send(md);
    }

    if (format === 'csv') {
      const csv = cardToCsv(msg);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="export.csv"`);
      return res.send(csv);
    }

    // PDF — generate actual PDF via CardExportService + PDFService
    try {
      const html = CardExportService.cardToHTML(
        msg.cardType || 'generic_result',
        msg.cardData || {},
        {
          agentName: msg.agent?.name,
          agentRole: msg.agent?.role,
          createdAt: msg.timestamp?.toISOString(),
        },
      );
      const pdfBuffer = await PDFService.generatePDF(html);
      const filename = `${msg.cardType || 'card'}_export.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(pdfBuffer);
    } catch (pdfErr: any) {
      logger.error('PDF generation failed, falling back to markdown', {
        error: pdfErr.message,
        messageId: req.params.messageId,
      });
      const md = cardToMarkdown(msg);
      res.setHeader('Content-Type', 'text/markdown');
      res.setHeader('Content-Disposition', `attachment; filename="export.md"`);
      res.setHeader('X-PDF-Fallback', 'true');
      return res.send(md);
    }
  } catch (err: any) {
    logger.error('Error exporting card', { error: err.message });
    return res.status(500).json({ error: 'Failed to export card' });
  }
});

/**
 * POST /api/sessions/:sessionId/messages/:messageId/share
 * Toggle sharing for a card. Body: { enable: boolean } (defaults to true).
 * When enable=true: generates token if needed, sets isPublic=true, returns shareUrl.
 * When enable=false: sets isPublic=false, returns { isPublic: false }.
 */
router.post('/:sessionId/messages/:messageId/share', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const { enable } = ShareToggleSchema.parse(req.body || {});

    const msg = await chatRepo().findOne({
      where: { id: req.params.messageId, projectId: req.params.sessionId },
    });

    if (!msg) return res.status(404).json({ error: 'Message not found' });

    if (enable) {
      const metadata = (msg.metadata ?? {}) as Record<string, any>;
      metadata.shareToken = metadata.shareToken || crypto.randomUUID();
      metadata.isPublic = true;
      msg.metadata = metadata;
      await chatRepo().save(msg);

      return res.json({
        shareUrl: `https://app.emotix.co/share/${metadata.shareToken}`,
        shareToken: metadata.shareToken,
        isPublic: true,
      });
    } else {
      const metadata = (msg.metadata ?? {}) as Record<string, any>;
      metadata.isPublic = false;
      msg.metadata = metadata;
      await chatRepo().save(msg);

      return res.json({ isPublic: false });
    }
  } catch (err: any) {
    logger.error('Error toggling share link', { error: err.message });
    return res.status(500).json({ error: 'Failed to toggle share link' });
  }
});

/**
 * POST /api/sessions/:sessionId/export
 * Export all result cards in a session as PDF or Markdown.
 */
router.post('/:sessionId/export', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  const parsed = ExportSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation error', details: parsed.error.errors });
  }

  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const { format } = parsed.data;

    const project = await projectRepo().findOne({ where: { id: req.params.sessionId } });
    if (!project) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const sessionTitle = (project as any).title || project.name || 'Session';

    const messages = await chatRepo()
      .createQueryBuilder('msg')
      .leftJoinAndSelect('msg.agent', 'agent')
      .where('msg.projectId = :projectId', { projectId: req.params.sessionId })
      .andWhere('msg.cardType IS NOT NULL')
      .andWhere('msg.cardData IS NOT NULL')
      .orderBy('msg.timestamp', 'ASC')
      .getMany();

    if (messages.length === 0) {
      return res.status(404).json({ error: 'No exportable cards found in this session' });
    }

    const sorted = sortCardsByPriority(messages);

    if (format === 'markdown') {
      const parts: string[] = [`# ${sessionTitle}\n`];
      for (const msg of sorted) {
        parts.push('---\n');
        parts.push(cardToMarkdown(msg));
        parts.push('');
      }
      const md = parts.join('\n');
      const safeTitle = sessionTitle.replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'session';
      res.setHeader('Content-Type', 'text/markdown');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_report.md"`);
      return res.send(md);
    }

    // PDF export
    const cards = sorted.map((msg) => ({
      cardType: msg.cardType || 'generic_result',
      cardData: msg.cardData || {},
      agentName: (msg.agent as any)?.name || 'Agent',
      agentRole: (msg.agent as any)?.role || 'Assistant',
      createdAt: msg.timestamp?.toISOString(),
    }));

    try {
      const html = CardExportService.sessionToHTML(cards, sessionTitle);
      const pdfBuffer = await PDFService.generatePDF(html);
      const safeTitle = sessionTitle.replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'session';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_report.pdf"`);
      return res.send(pdfBuffer);
    } catch (pdfErr: any) {
      logger.error('Session PDF generation failed, falling back to markdown', {
        error: pdfErr.message,
        sessionId: req.params.sessionId,
      });
      // Fallback to markdown
      const parts: string[] = [`# ${sessionTitle}\n`];
      for (const msg of sorted) {
        parts.push('---\n');
        parts.push(cardToMarkdown(msg));
        parts.push('');
      }
      const md = parts.join('\n');
      const safeTitle = sessionTitle.replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'session';
      res.setHeader('Content-Type', 'text/markdown');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_report.md"`);
      res.setHeader('X-PDF-Fallback', 'true');
      return res.send(md);
    }
  } catch (err: any) {
    logger.error('Error exporting session', { error: err.message, sessionId: req.params.sessionId });
    return res.status(500).json({ error: 'Failed to export session' });
  }
});

/**
 * POST /api/sessions/:sessionId/share
 * Toggle sharing for an entire session.
 * Body: { enable: boolean } (defaults to true).
 * When enable=true: generates share token if needed, sets isPublic=true, returns shareUrl.
 * When enable=false: sets isPublic=false.
 */
router.post('/:sessionId/share', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  const isOwner = await verifyOwnership(req.params.sessionId, req.userId!);
  if (!isOwner) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const { enable } = ShareToggleSchema.parse(req.body || {});

    const project = await projectRepo().findOne({ where: { id: req.params.sessionId } });
    if (!project) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const shareData = (project.productAnalysis ?? {}) as Record<string, any>;

    if (enable) {
      shareData.shareToken = shareData.shareToken || crypto.randomUUID();
      shareData.isPublic = true;
      shareData.sharedAt = new Date().toISOString();
      project.productAnalysis = shareData as any;
      await projectRepo().save(project);

      return res.json({
        shareUrl: `https://app.emotix.co/share/${shareData.shareToken}`,
        shareToken: shareData.shareToken,
        isPublic: true,
      });
    } else {
      shareData.isPublic = false;
      project.productAnalysis = shareData as any;
      await projectRepo().save(project);

      return res.json({ isPublic: false });
    }
  } catch (err: any) {
    logger.error('Error toggling session share', { error: err.message, sessionId: req.params.sessionId });
    return res.status(500).json({ error: 'Failed to toggle session share' });
  }
});

/**
 * PATCH /api/sessions/:sessionId
 * Rename a chat session
 */
router.patch('/:sessionId', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  try {
    const parsed = renameSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.errors,
      });
    }

    const result = await SessionService.renameSession(
      req.params.sessionId,
      req.userId!,
      parsed.data.name
    );

    return res.json(result);
  } catch (err: any) {
    if (err.statusCode === 404) return res.status(404).json({ error: 'Session not found' });
    if (err.statusCode === 403) return res.status(403).json({ error: 'Forbidden' });
    logger.error('Error renaming session', { error: err.message, sessionId: req.params.sessionId });
    return res.status(500).json({ error: 'Failed to rename session' });
  }
});

/**
 * DELETE /api/sessions/:sessionId
 * Delete a chat session and all associated data
 */
router.delete('/:sessionId', validateSessionId, authenticate, async (req: AuthRequest, res) => {
  try {
    const result = await SessionService.deleteSession(
      req.params.sessionId,
      req.userId!
    );

    return res.json({ success: true, message: 'Session deleted successfully' });
  } catch (err: any) {
    if (err.statusCode === 404) return res.status(404).json({ error: 'Session not found' });
    if (err.statusCode === 403) return res.status(403).json({ error: 'Forbidden' });
    logger.error('Error deleting session', { error: err.message, sessionId: req.params.sessionId });
    return res.status(500).json({ error: 'Failed to delete session' });
  }
});

// ---- Helpers ----

const CARD_ORDER = [
  'competitor_landscape',
  'comparison_matrix',
  'market_data',
  'persona_profile',
  'journey_map',
  'strategy_insight',
  'swot_analysis',
  'business_model_canvas',
  'monetization_analysis',
  'product_validation',
  'wireframe',
  'flowchart',
  'erd_diagram',
  'data_chart',
  'analytics_summary',
  'generic_result',
];

function sortCardsByPriority(messages: UserAgentChat[]): UserAgentChat[] {
  return [...messages].sort((a, b) => {
    const aIdx = CARD_ORDER.indexOf(a.cardType || '');
    const bIdx = CARD_ORDER.indexOf(b.cardType || '');
    const aPriority = aIdx === -1 ? CARD_ORDER.length : aIdx;
    const bPriority = bIdx === -1 ? CARD_ORDER.length : bIdx;
    return aPriority - bPriority;
  });
}

function formatMessage(msg: UserAgentChat) {
  return {
    id: msg.id,
    senderType: msg.senderType,
    content: msg.content,
    cardType: msg.cardType ?? null,
    cardData: msg.cardData ?? null,
    agentName: (msg.agent as any)?.name ?? null,
    agentRole: (msg.agent as any)?.role ? formatRoleLabel((msg.agent as any).role) : null,
    agentId: (msg.agent as any)?.id ?? null,
    mentions: msg.mentions ?? null,
    status: msg.cardType ? 'complete' : null,
    deliverableGroupId: msg.deliverableGroupId ?? null,
    deliverableSequence: msg.deliverableSequence ?? null,
    timestamp: msg.timestamp,
  };
}

async function getWorkspaceId(sessionId: string): Promise<string | null> {
  try {
    const project = await AppDataSource.getRepository(Project).findOne({
      where: { id: sessionId },
      relations: ['workspace'],
    });
    return (project?.workspace as any)?.id ?? null;
  } catch {
    return null;
  }
}

function cardToMarkdown(msg: UserAgentChat): string {
  const data = msg.cardData as any;
  if (!data) return msg.content;

  const lines: string[] = [];
  lines.push(`# ${data.agentName ?? 'Agent'} — ${msg.cardType}`);
  lines.push(`*Generated: ${data.generatedAt ?? new Date().toISOString()}*\n`);

  if (data.summary) lines.push(data.summary + '\n');

  // --- competitor_landscape (existing) ---
  if (data.competitors) {
    lines.push('## Competitors\n');
    for (const c of data.competitors) {
      lines.push(`### ${c.name}`);
      if (c.tagline) lines.push(`*${c.tagline}*`);
      if (c.pricing) lines.push(`Pricing: ${c.pricing}`);
      lines.push(`**Strengths:** ${c.strengths.join(', ')}`);
      lines.push(`**Weaknesses:** ${c.weaknesses.join(', ')}`);
      lines.push('');
    }
    if (data.marketGap) lines.push(`**Market gap:** ${data.marketGap}`);
  }

  // --- market_data / generic metrics (existing) ---
  if (data.metrics) {
    lines.push('## Market Metrics\n');
    for (const m of data.metrics) {
      lines.push(`- **${m.label}**: ${m.value}${m.subtext ? ` (${m.subtext})` : ''}`);
    }
  }

  // --- generic points (existing) ---
  if (data.points) {
    lines.push('## Strategic Insights\n');
    for (const p of data.points) {
      lines.push(`- [${p.priority.toUpperCase()}] **${p.label}**: ${p.insight}`);
    }
  }

  // --- swot_analysis ---
  if (msg.cardType === 'swot_analysis') {
    const sections = [
      { key: 'strengths', title: 'Strengths' },
      { key: 'weaknesses', title: 'Weaknesses' },
      { key: 'opportunities', title: 'Opportunities' },
      { key: 'threats', title: 'Threats' },
    ];
    for (const s of sections) {
      const items = data[s.key];
      if (Array.isArray(items) && items.length > 0) {
        lines.push(`\n## ${s.title}\n`);
        for (const item of items) {
          lines.push(`- ${typeof item === 'string' ? item : item.text ?? item.label ?? JSON.stringify(item)}`);
        }
      }
    }
  }

  // --- persona_profile ---
  if (msg.cardType === 'persona_profile') {
    const persona = data.persona ?? data;
    const name = persona.name ?? persona.personaName ?? 'Persona';
    lines.push(`\n## ${name}\n`);

    const demographics: string[] = [];
    if (persona.age) demographics.push(`Age: ${persona.age}`);
    if (persona.role ?? persona.occupation) demographics.push(`Role: ${persona.role ?? persona.occupation}`);
    if (persona.location) demographics.push(`Location: ${persona.location}`);
    if (persona.income) demographics.push(`Income: ${persona.income}`);
    if (demographics.length > 0) lines.push(demographics.join(' | ') + '\n');

    if (persona.bio ?? persona.description) lines.push(`${persona.bio ?? persona.description}\n`);

    if (Array.isArray(persona.goals) && persona.goals.length > 0) {
      lines.push('### Goals\n');
      for (const g of persona.goals) {
        lines.push(`- ${typeof g === 'string' ? g : g.text ?? g.label ?? JSON.stringify(g)}`);
      }
      lines.push('');
    }

    if (Array.isArray(persona.painPoints ?? persona.frustrations) && (persona.painPoints ?? persona.frustrations).length > 0) {
      lines.push('### Pain Points\n');
      for (const p of persona.painPoints ?? persona.frustrations) {
        lines.push(`- ${typeof p === 'string' ? p : p.text ?? p.label ?? JSON.stringify(p)}`);
      }
      lines.push('');
    }

    if (persona.quote) lines.push(`> ${persona.quote}\n`);
  }

  // --- comparison_matrix ---
  if (msg.cardType === 'comparison_matrix') {
    const headers: string[] = data.headers ?? data.columns ?? [];
    const rows: any[][] = data.rows ?? data.items ?? [];
    if (headers.length > 0 && rows.length > 0) {
      lines.push('');
      lines.push(`| ${headers.join(' | ')} |`);
      lines.push(`| ${headers.map(() => '---').join(' | ')} |`);
      for (const row of rows) {
        const cells = Array.isArray(row) ? row : headers.map((h: string) => row[h] ?? row[h.toLowerCase()] ?? '');
        lines.push(`| ${cells.join(' | ')} |`);
      }
      lines.push('');
    }
  }

  // --- journey_map ---
  if (msg.cardType === 'journey_map') {
    const phases: any[] = data.phases ?? data.stages ?? [];
    for (let i = 0; i < phases.length; i++) {
      const phase = phases[i];
      lines.push(`\n### Phase ${i + 1}: ${phase.name ?? phase.title ?? `Phase ${i + 1}`}\n`);
      if (phase.description) lines.push(`${phase.description}\n`);

      if (Array.isArray(phase.steps ?? phase.actions)) {
        lines.push('**Steps:**');
        for (const step of phase.steps ?? phase.actions) {
          lines.push(`- ${typeof step === 'string' ? step : step.text ?? step.label ?? JSON.stringify(step)}`);
        }
        lines.push('');
      }

      if (Array.isArray(phase.touchpoints)) {
        lines.push('**Touchpoints:**');
        for (const t of phase.touchpoints) {
          lines.push(`- ${typeof t === 'string' ? t : t.name ?? t.label ?? JSON.stringify(t)}`);
        }
        lines.push('');
      }

      if (phase.emotion ?? phase.sentiment) {
        lines.push(`**Emotion:** ${phase.emotion ?? phase.sentiment}\n`);
      }
    }
  }

  // --- wireframe ---
  if (msg.cardType === 'wireframe') {
    const pageName = data.pageName ?? data.title ?? 'Page';
    const deviceType = data.deviceType ?? data.device ?? 'desktop';
    lines.push(`\n## ${pageName} (${deviceType})\n`);

    if (Array.isArray(data.components ?? data.elements)) {
      lines.push('**Components:**\n');
      for (const comp of data.components ?? data.elements) {
        const type = comp.type ?? comp.componentType ?? 'element';
        const label = comp.label ?? comp.name ?? comp.text ?? '';
        lines.push(`- ${type}${label ? `: ${label}` : ''}`);
      }
      lines.push('');
    }

    if (Array.isArray(data.annotations ?? data.notes)) {
      lines.push('**Annotations:**\n');
      (data.annotations ?? data.notes).forEach((note: any, idx: number) => {
        lines.push(`${idx + 1}. ${typeof note === 'string' ? note : note.text ?? note.label ?? JSON.stringify(note)}`);
      });
      lines.push('');
    }
  }

  // --- business_model_canvas ---
  if (msg.cardType === 'business_model_canvas') {
    const canvasSections = [
      { key: 'keyPartners', title: 'Key Partners' },
      { key: 'keyActivities', title: 'Key Activities' },
      { key: 'keyResources', title: 'Key Resources' },
      { key: 'valuePropositions', title: 'Value Propositions' },
      { key: 'customerRelationships', title: 'Customer Relationships' },
      { key: 'channels', title: 'Channels' },
      { key: 'customerSegments', title: 'Customer Segments' },
      { key: 'costStructure', title: 'Cost Structure' },
      { key: 'revenueStreams', title: 'Revenue Streams' },
    ];
    for (const s of canvasSections) {
      const items = data[s.key] ?? data[s.key.toLowerCase()] ?? data[s.title.replace(/ /g, '_').toLowerCase()];
      if (items) {
        lines.push(`\n## ${s.title}\n`);
        if (Array.isArray(items)) {
          for (const item of items) {
            lines.push(`- ${typeof item === 'string' ? item : item.text ?? item.label ?? item.name ?? JSON.stringify(item)}`);
          }
        } else if (typeof items === 'string') {
          lines.push(items);
        }
      }
    }
  }

  // --- analytics_summary ---
  if ((msg.cardType as string) === 'analytics_summary') {
    if (Array.isArray(data.kpis ?? data.metrics)) {
      lines.push('\n## Key Metrics\n');
      for (const kpi of data.kpis ?? data.metrics ?? []) {
        const metric = kpi.metric ?? kpi.label ?? kpi.name ?? '';
        const value = kpi.value ?? '';
        const trend = kpi.trend ?? kpi.change ?? '';
        lines.push(`- **${metric}**: ${value}${trend ? ` (${trend})` : ''}`);
      }
      lines.push('');
    }

    if (Array.isArray(data.insights)) {
      lines.push('## Insights\n');
      for (const insight of data.insights) {
        lines.push(`- ${typeof insight === 'string' ? insight : insight.text ?? insight.label ?? JSON.stringify(insight)}`);
      }
      lines.push('');
    }
  }

  // --- market_data (extended) ---
  if (msg.cardType === 'market_data') {
    if (data.narrative) {
      lines.push(`\n${data.narrative}\n`);
    }
  }

  // --- product_validation ---
  if (msg.cardType === 'product_validation') {
    if (Array.isArray(data.results ?? data.criteria ?? data.validations)) {
      lines.push('\n## Validation Results\n');
      for (const item of data.results ?? data.criteria ?? data.validations) {
        const passed = item.passed ?? item.status === 'pass' ?? item.result === 'pass';
        const marker = passed ? '\u2705' : '\u274C';
        const label = item.label ?? item.criterion ?? item.name ?? '';
        const detail = item.detail ?? item.description ?? item.reason ?? '';
        lines.push(`- ${marker} **${label}**${detail ? `: ${detail}` : ''}`);
      }
      lines.push('');
    }

    if (data.score != null) {
      lines.push(`**Validation Score:** ${data.score}${data.maxScore ? `/${data.maxScore}` : ''}\n`);
    }
  }

  // --- monetization_analysis ---
  if (msg.cardType === 'monetization_analysis') {
    if (data.revenueModel ?? data.model ?? data.description) {
      lines.push(`\n## Revenue Model\n`);
      lines.push(`${data.revenueModel ?? data.model ?? data.description}\n`);
    }

    if (Array.isArray(data.pricingTiers ?? data.tiers ?? data.plans)) {
      const tiers = data.pricingTiers ?? data.tiers ?? data.plans;
      const tierHeaders = ['Tier', 'Price', 'Features'];
      lines.push(`\n## Pricing Tiers\n`);
      lines.push(`| ${tierHeaders.join(' | ')} |`);
      lines.push(`| ${tierHeaders.map(() => '---').join(' | ')} |`);
      for (const tier of tiers) {
        const name = tier.name ?? tier.tier ?? '';
        const price = tier.price ?? tier.cost ?? '';
        const features = Array.isArray(tier.features) ? tier.features.join(', ') : (tier.features ?? '');
        lines.push(`| ${name} | ${price} | ${features} |`);
      }
      lines.push('');
    }

    if (Array.isArray(data.revenueProjections ?? data.projections)) {
      lines.push('## Revenue Projections\n');
      for (const proj of data.revenueProjections ?? data.projections) {
        const period = proj.period ?? proj.year ?? proj.label ?? '';
        const revenue = proj.revenue ?? proj.value ?? '';
        lines.push(`- **${period}**: ${revenue}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

function csvEscape(value: any): string {
  const str = String(value ?? '');
  // Escape internal double quotes by doubling them, then wrap in double quotes
  return `"${str.replace(/"/g, '""')}"`;
}

function buildCsv(headers: string[], rows: any[][]): string {
  const BOM = '\uFEFF';
  const CRLF = '\r\n';
  const headerLine = headers.map(csvEscape).join(',');
  const dataLines = rows.map((r) => r.map(csvEscape).join(','));
  return BOM + [headerLine, ...dataLines].join(CRLF) + CRLF;
}

function cardToCsv(msg: UserAgentChat): string {
  const data = msg.cardData as any;
  if (!data) return msg.content;

  // --- competitor_landscape ---
  if (data.competitors) {
    const headers = ['Name', 'Tagline', 'Pricing', 'Strengths', 'Weaknesses', 'Market Position'];
    const rows = data.competitors.map((c: any) => [
      c.name,
      c.tagline ?? '',
      c.pricing ?? '',
      Array.isArray(c.strengths) ? c.strengths.join('; ') : (c.strengths ?? ''),
      Array.isArray(c.weaknesses) ? c.weaknesses.join('; ') : (c.weaknesses ?? ''),
      c.marketPosition ?? '',
    ]);
    return buildCsv(headers, rows);
  }

  // --- persona_profile ---
  if (msg.cardType === 'persona_profile') {
    const persona = data.persona ?? data;
    const headers = ['Name', 'Age', 'Occupation', 'Location', 'Goal', 'Frustration'];
    const goals = Array.isArray(persona.goals) ? persona.goals : [];
    const pains = Array.isArray(persona.painPoints ?? persona.frustrations) ? (persona.painPoints ?? persona.frustrations) : [];
    const maxLen = Math.max(goals.length, pains.length, 1);
    const rows: any[][] = [];
    for (let i = 0; i < maxLen; i++) {
      rows.push([
        i === 0 ? (persona.name ?? persona.personaName ?? '') : '',
        i === 0 ? (persona.age ?? '') : '',
        i === 0 ? (persona.occupation ?? persona.role ?? '') : '',
        i === 0 ? (persona.location ?? '') : '',
        typeof goals[i] === 'string' ? goals[i] : (goals[i]?.text ?? goals[i]?.label ?? ''),
        typeof pains[i] === 'string' ? pains[i] : (pains[i]?.text ?? pains[i]?.label ?? ''),
      ]);
    }
    return buildCsv(headers, rows);
  }

  // --- swot_analysis ---
  if (msg.cardType === 'swot_analysis') {
    const headers = ['Category', 'Item'];
    const rows: any[][] = [];
    const categories = [
      { key: 'strengths', label: 'Strength' },
      { key: 'weaknesses', label: 'Weakness' },
      { key: 'opportunities', label: 'Opportunity' },
      { key: 'threats', label: 'Threat' },
    ];
    for (const cat of categories) {
      const items = data[cat.key];
      if (Array.isArray(items)) {
        for (const item of items) {
          rows.push([cat.label, typeof item === 'string' ? item : (item.text ?? item.label ?? JSON.stringify(item))]);
        }
      }
    }
    if (rows.length > 0) return buildCsv(headers, rows);
  }

  // --- comparison_matrix ---
  if (msg.cardType === 'comparison_matrix') {
    const headers: string[] = data.headers ?? data.columns ?? [];
    const dataRows: any[][] = data.rows ?? data.items ?? [];
    if (headers.length > 0 && dataRows.length > 0) {
      const rows = dataRows.map((row: any) => {
        if (Array.isArray(row)) return row;
        return headers.map((h: string) => row[h] ?? row[h.toLowerCase()] ?? '');
      });
      return buildCsv(headers, rows);
    }
  }

  // --- wireframe ---
  if (msg.cardType === 'wireframe') {
    const components = data.components ?? data.elements ?? [];
    if (Array.isArray(components) && components.length > 0) {
      const headers = ['Component Type', 'Label'];
      const rows = components.map((c: any) => [
        c.type ?? c.componentType ?? 'element',
        c.label ?? c.name ?? c.text ?? '',
      ]);
      return buildCsv(headers, rows);
    }
  }

  // --- analytics_summary ---
  if ((msg.cardType as string) === 'analytics_summary') {
    const kpis = data.kpis ?? data.metrics ?? [];
    if (Array.isArray(kpis) && kpis.length > 0) {
      const headers = ['Metric', 'Value', 'Change', 'Period'];
      const rows = kpis.map((k: any) => [
        k.metric ?? k.label ?? k.name ?? '',
        k.value ?? '',
        k.trend ?? k.change ?? '',
        k.period ?? k.timeframe ?? '',
      ]);
      return buildCsv(headers, rows);
    }
  }

  // --- generic metrics fallback (existing) ---
  if (data.metrics) {
    const headers = ['Label', 'Value', 'Subtext'];
    const rows = data.metrics.map((m: any) => [m.label, m.value, m.subtext ?? '']);
    return buildCsv(headers, rows);
  }

  return msg.content;
}

export default router;
