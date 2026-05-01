import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { logger } from '../config/logger';
import { approvalWorkflow } from '../services/ApprovalWorkflow';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

/**
 * GET /api/approvals/workspace/:workspaceId
 * Get all approval requests for a workspace
 */
router.get('/workspace/:workspaceId', async (req: AuthRequest, res: Response) => {
  try {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    const approvals = await approvalRepository.find({
      where: { workspace: { id: req.params.workspaceId } },
      relations: ['requester', 'approver', 'task', 'task.project', 'workspace', 'workspace.owner'],
      order: { createdAt: 'DESC' },
      take: 100, // Limit to last 100 approvals
    });

    // Verify ownership
    if (approvals.length > 0 && approvals[0].workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    res.json({ data: approvals });
  } catch (error) {
    logger.error('Get approvals error', {
      userId: req.userId,
      workspaceId: req.params.workspaceId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch approvals' });
  }
});

/**
 * GET /api/approvals/pending/workspace/:workspaceId
 * Get pending approval requests for a workspace
 */
router.get('/pending/workspace/:workspaceId', async (req: AuthRequest, res: Response) => {
  try {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    const pendingApprovals = await approvalRepository.find({
      where: { 
        workspace: { id: req.params.workspaceId },
        status: 'pending',
      },
      relations: ['requester', 'approver', 'task', 'task.project', 'workspace', 'workspace.owner'],
      order: { createdAt: 'ASC' },
    });

    // Verify ownership
    if (pendingApprovals.length > 0 && pendingApprovals[0].workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    res.json({ data: pendingApprovals });
  } catch (error) {
    logger.error('Get pending approvals error', {
      userId: req.userId,
      workspaceId: req.params.workspaceId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch pending approvals' });
  }
});

/**
 * POST /api/approvals/:approvalId/respond
 * Respond to an approval request (approve or reject)
 */
router.post('/:approvalId/respond', async (req: AuthRequest, res: Response) => {
  try {
    const { approved, feedback } = req.body;

    if (typeof approved !== 'boolean') {
      res.status(400).json({ error: 'approved must be a boolean' });
      return;
    }

    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);
    
    const approvalRequest = await approvalRepository.findOne({
      where: { id: req.params.approvalId },
      relations: ['workspace', 'workspace.owner', 'requester', 'approver', 'task'],
    });

    if (!approvalRequest) {
      res.status(404).json({ error: 'Approval request not found' });
      return;
    }

    // Verify ownership
    if (approvalRequest.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Update approval request
    const updated = await approvalWorkflow.handleApprovalResponse(
      req.params.approvalId,
      approved,
      feedback || ''
    );

    logger.info('Approval request responded', {
      userId: req.userId,
      approvalId: req.params.approvalId,
      approved,
      approverId: approvalRequest.approver.id,
      requesterId: approvalRequest.requester.id,
    });

    res.json({
      data: updated,
      message: `Approval request ${approved ? 'approved' : 'rejected'}`,
    });
  } catch (error) {
    logger.error('Respond to approval error', {
      userId: req.userId,
      approvalId: req.params.approvalId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Failed to respond to approval request' 
    });
  }
});

export default router;
