import express, { Response } from 'express';
import { AppDataSource } from '../config/database';
import { SupportTicket } from '../models/SupportTicket';
import { SupportTicketReply } from '../models/SupportTicketReply';
import { authenticate, AuthRequest } from '../middleware/auth';
import { UploadService, UploadType } from '../services/UploadService';
import { logger } from '../config/logger';

const router = express.Router();

/**
 * @route POST /api/support/tickets
 * @desc Submit a support ticket with optional file attachments
 * @access Private
 */
router.post(
  '/tickets',
  authenticate,
  UploadService.createUploadMiddleware(UploadType.SUPPORT, 'attachments', 5),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { category, subject, message, email } = req.body;

      // Validate required fields
      if (!category || !subject || !message || !email) {
        res.status(400).json({
          error: 'Missing required fields: category, subject, message, email'
        });
        return;
      }

      // Validate category
      const validCategories = ['technical', 'billing', 'feature', 'general'];
      if (!validCategories.includes(category)) {
        res.status(400).json({
          error: 'Invalid category. Must be one of: technical, billing, feature, general'
        });
        return;
      }

      const ticketRepository = AppDataSource.getRepository(SupportTicket);

      // Process uploaded files
      let attachments = null;
      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        attachments = (req.files as Express.Multer.File[]).map((file: Express.Multer.File) => 
          UploadService.getFileInfo(file, UploadType.SUPPORT)
        );
      }

      // Create ticket
      const ticket = ticketRepository.create({
        userId: req.user!.id,
        category,
        subject,
        message,
        email,
        attachments,
        status: 'open'
      });

      await ticketRepository.save(ticket);

      // TODO: Send email notification to support team
      // TODO: Send confirmation email to user

      res.status(201).json({
        message: 'Support ticket submitted successfully',
        data: {
          id: ticket.id,
          category: ticket.category,
          subject: ticket.subject,
          status: ticket.status,
          createdAt: ticket.createdAt
        }
      });
    } catch (error: unknown) {
      logger.error('Error submitting support ticket', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: req.userId,
      });
      
      // Clean up uploaded files if ticket creation failed
      if (req.files && Array.isArray(req.files)) {
        UploadService.cleanupFiles(req.files);
      }

      if (error instanceof Error) {
        res.status(500).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Failed to submit support ticket' });
      }
    }
  }
);

/**
 * @route GET /api/support/tickets
 * @desc Get all support tickets for the authenticated user
 * @access Private
 */
router.get('/tickets', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const ticketRepository = AppDataSource.getRepository(SupportTicket);

    const tickets = await ticketRepository.find({
      where: { userId: req.user!.id },
      order: { createdAt: 'DESC' }
    });

    res.json({ data: tickets });
  } catch (error: unknown) {
    logger.error('Error fetching support tickets', { 
      error: error instanceof Error ? error.message : String(error),
    });
    if (error instanceof Error) {
      res.status(500).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to fetch support tickets' });
    }
  }
});

/**
 * @route GET /api/support/tickets/:id
 * @desc Get a specific support ticket
 * @access Private
 */
router.get('/tickets/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const ticketRepository = AppDataSource.getRepository(SupportTicket);

    const ticket = await ticketRepository.findOne({
      where: { id, userId: req.user!.id },
      relations: ['user'],
    });

    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found' });
      return;
    }

    res.json({ data: ticket });
  } catch (error: unknown) {
    logger.error('Error fetching support ticket', { error });
    if (error instanceof Error) {
      res.status(500).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to fetch support ticket' });
    }
  }
});

/**
 * @route POST /api/support/tickets/:id/reply
 * @desc Add a reply to a support ticket
 * @access Private
 */
router.post(
  '/tickets/:id/reply',
  authenticate,
  UploadService.createUploadMiddleware(UploadType.SUPPORT, 'attachments', 5),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { message } = req.body;

      if (!message || message.trim().length === 0) {
        res.status(400).json({ error: 'Message is required' });
      }

      const ticketRepository = AppDataSource.getRepository(SupportTicket);
      const replyRepository = AppDataSource.getRepository(SupportTicketReply);

      // Verify ticket exists and user owns it
      const ticket = await ticketRepository.findOne({
        where: { id, userId: req.user!.id },
      });

      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found' });
      return;
      }

      // Process uploaded files
      let attachments = null;
      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        attachments = (req.files as Express.Multer.File[]).map((file: Express.Multer.File) =>
          UploadService.getFileInfo(file, UploadType.SUPPORT)
        );
      }

      // Create reply
      const reply = replyRepository.create({
        ticketId: id,
        userId: req.user!.id,
        message: message.trim(),
        attachments,
        isAdminReply: false,
        isInternal: false,
      });

      await replyRepository.save(reply);

      // Update ticket status to "in_progress" if it was "open"
      if (ticket.status === 'open') {
        ticket.status = 'in_progress';
        await ticketRepository.save(ticket);
      }

      logger.info('Support ticket reply created', {
        ticketId: id,
        replyId: reply.id,
        userId: req.user!.id,
      });

      res.status(201).json({
        message: 'Reply added successfully',
        data: reply,
      });
    } catch (error: unknown) {
      logger.error('Error adding support ticket reply', { error });

      // Clean up uploaded files if reply creation failed
      if (req.files && Array.isArray(req.files)) {
        UploadService.cleanupFiles(req.files);
      }

      if (error instanceof Error) {
        res.status(500).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Failed to add reply' });
      }
    }
  }
);

/**
 * @route GET /api/support/tickets/:id/replies
 * @desc Get all replies for a support ticket
 * @access Private
 */
router.get('/tickets/:id/replies', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const ticketRepository = AppDataSource.getRepository(SupportTicket);
    const replyRepository = AppDataSource.getRepository(SupportTicketReply);

    // Verify ticket exists and user owns it
    const ticket = await ticketRepository.findOne({
      where: { id, userId: req.user!.id },
    });

    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found' });
      return;
    }

    // Get all replies (exclude internal notes for non-admin users)
    const replies = await replyRepository.find({
      where: { ticketId: id, isInternal: false },
      relations: ['user'],
      order: { createdAt: 'ASC' },
    });

    res.json({ data: replies });
  } catch (error: unknown) {
    logger.error('Error fetching ticket replies', { error });
    if (error instanceof Error) {
      res.status(500).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to fetch replies' });
    }
  }
});

export default router;

