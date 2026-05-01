import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { AnalyticsService } from '../services/AnalyticsService';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import { validateUUID } from '../middleware/validateUUID';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/analytics/workspace/:workspaceId
 * Get comprehensive analytics for a workspace
 */
router.get('/workspace/:workspaceId', validateUUID('workspaceId'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { workspaceId } = req.params;
    const userId = req.userId!;
    const { startDate, endDate } = req.query;

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: {
        id: workspaceId,
        owner: { id: userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found or access denied' });
      return;
    }

    // Parse date range if provided
    let dateRange: { startDate: Date; endDate: Date } | undefined;
    if (startDate && endDate) {
      dateRange = {
        startDate: new Date(String(startDate)),
        endDate: new Date(String(endDate)),
      };
    }

    // Get analytics
    const analytics = await AnalyticsService.getWorkspaceAnalytics(workspaceId, dateRange);

    logger.info('Analytics fetched successfully', {
      workspaceId,
      userId,
      hasDateRange: !!dateRange,
      totalTasks: analytics.taskMetrics.totalTasks,
    });

    res.json({
      data: analytics,
      message: 'Analytics retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to fetch workspace analytics', {
      workspaceId: req.params.workspaceId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({
      error: 'Failed to fetch analytics',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/analytics/workspace/:workspaceId/export
 * Export analytics as CSV
 */
router.get(
  '/workspace/:workspaceId/export',
  validateUUID('workspaceId'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { workspaceId } = req.params;
      const userId = req.userId!;
      const { format = 'csv' } = req.query;

      // Verify workspace ownership
      const workspaceRepo = AppDataSource.getRepository(Workspace);
      const workspace = await workspaceRepo.findOne({
        where: {
          id: workspaceId,
          owner: { id: userId },
        },
      });

      if (!workspace) {
        res.status(404).json({ error: 'Workspace not found or access denied' });
        return;
      }

      // Get analytics
      const analytics = await AnalyticsService.getWorkspaceAnalytics(workspaceId);

      if (format === 'csv') {
        // Generate CSV
        const csv = generateCSV(analytics);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="analytics-${workspaceId}-${new Date().toISOString()}.csv"`
        );
        res.send(csv);
      } else {
        res.status(400).json({ error: 'Unsupported export format' });
      }
    } catch (error) {
      logger.error('Failed to export analytics', {
        workspaceId: req.params.workspaceId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to export analytics' });
    }
  }
);

/**
 * GET /api/analytics/project/:projectId
 * Get comprehensive analytics for a specific project
 */
router.get('/project/:projectId', validateUUID('projectId'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    // Verify project belongs to a workspace owned by user
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({
      where: {
        id: projectId,
        workspace: { owner: { id: userId } },
      },
      relations: ['workspace'],
    });

    if (!project) {
      res.status(404).json({ error: 'Project not found or access denied' });
      return;
    }

    const { startDate, endDate } = req.query;
    let dateRange: { startDate: Date; endDate: Date } | undefined;
    if (startDate && endDate) {
      dateRange = {
        startDate: new Date(String(startDate)),
        endDate: new Date(String(endDate)),
      };
    }

    // Get analytics for project
    const analytics = await AnalyticsService.getWorkspaceAnalytics(project.workspace.id, dateRange, projectId);

    res.json({
      data: analytics,
      message: 'Project analytics retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to fetch project analytics', {
      projectId: req.params.projectId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

/**
 * GET /api/analytics/project/:projectId/export
 * Export project analytics as CSV
 */
router.get(
  '/project/:projectId/export',
  validateUUID('projectId'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { projectId } = req.params;
      const userId = req.userId!;

      const projectRepo = AppDataSource.getRepository(Project);
      const project = await projectRepo.findOne({
        where: {
          id: projectId,
          workspace: { owner: { id: userId } },
        },
        relations: ['workspace'],
      });

      if (!project) {
        res.status(404).json({ error: 'Project not found or access denied' });
        return;
      }

      const analytics = await AnalyticsService.getWorkspaceAnalytics(project.workspace.id, undefined, projectId);
      const csv = generateCSV(analytics);

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="project-analytics-${projectId}-${new Date().toISOString()}.csv"`
      );
      res.send(csv);
    } catch (error) {
      logger.error('Failed to export project analytics', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to export analytics' });
    }
  }
);

function generateCSV(analytics: any): string {
  const lines: string[] = [];

  // Overview
  lines.push('=== Workspace Overview ===');
  lines.push('Total Agents,' + analytics.overview.totalAgents);
  lines.push('Total Projects,' + analytics.overview.totalProjects);
  lines.push('Total Tasks,' + analytics.overview.totalTasks);
  lines.push('Active Tasks,' + analytics.overview.activeTasks);
  lines.push('');

  // Task Metrics
  lines.push('=== Task Metrics ===');
  lines.push('Total Tasks,' + analytics.taskMetrics.totalTasks);
  lines.push('Completed Tasks,' + analytics.taskMetrics.completedTasks);
  lines.push('Completion Rate (%),' + analytics.taskMetrics.completionRate);
  lines.push(
    'Avg Completion Time (hours),' + analytics.taskMetrics.avgCompletionTimeHours
  );
  lines.push('');

  // Agent Performance
  lines.push('=== Agent Performance ===');
  lines.push('Agent Name,Role,Tasks Assigned,Tasks Completed,Success Rate (%),Total Cost ($)');
  analytics.agentMetrics.forEach((agent: any) => {
    lines.push(
      `${agent.agentName},${agent.role},${agent.tasksAssigned},${agent.tasksCompleted},${agent.successRate},${agent.totalCost}`
    );
  });
  lines.push('');

  // Cost Metrics
  lines.push('=== Cost Metrics ===');
  lines.push('Total Cost ($),' + analytics.costMetrics.totalCost);
  lines.push('Total Tokens,' + analytics.costMetrics.totalTokens);
  lines.push('Avg Cost Per Task ($),' + analytics.costMetrics.avgCostPerTask);
  lines.push('');

  // Quality Metrics
  lines.push('=== Quality Metrics ===');
  lines.push('Avg Quality Score,' + analytics.qualityMetrics.avgQualityScore);
  lines.push('Total Evaluated,' + analytics.qualityMetrics.totalEvaluated);
  lines.push('Excellent Rate (%),' + analytics.qualityMetrics.excellentRate);
  lines.push('');

  return lines.join('\n');
}

export default router;
