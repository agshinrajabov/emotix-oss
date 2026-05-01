import backgroundAgentQueue from '../config/queue';
import { BackgroundAgentService } from '../services/BackgroundAgentService';
import { logger } from '../config/logger';

/**
 * Background Agent Worker
 * Processes background agent jobs from Bull queue
 */

backgroundAgentQueue.process('execute-agent', async (job) => {
  const { agentId, workspaceId, agentType } = job.data;

  logger.info('Processing background agent job', {
    jobId: job.id,
    agentId,
    workspaceId,
    agentType,
  });

  try {
    const result = await BackgroundAgentService.executeAgent(agentId);
    
    return result;
  } catch (error: any) {
    logger.error('Background agent job failed', {
      jobId: job.id,
      agentId,
      error: error.message,
    });
    throw error;
  }
});

logger.info('Background agent worker started');

export default backgroundAgentQueue;

