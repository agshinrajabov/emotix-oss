/**
 * 🔍 AgentAccountabilityService
 * 
 * Centralized service for tracking agent→deliverable relationships.
 * Provides full provenance and traceability for every deliverable.
 * 
 * Key Features:
 * - Track which agent created which deliverable
 * - Record human review influence
 * - Generate provenance reports
 * - Answer: "Which agent created this? What input did they receive?"
 */

import { AppDataSource } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';

/**
 * Agent attribution metadata for deliverables
 */
export interface AgentAttribution {
  agentId: string;
  agentRole: string;
  agentName: string;
  executedAt: string;
  toolsUsed: string[];
  humanReviewApplied?: string;
  qualityScore?: number;
  resolutionMethod?: 'exact' | 'normalized' | 'semantic' | 'keyword' | 'fallback';
}

/**
 * Provenance record for full traceability
 */
export interface DeliverableProvenance {
  deliverableId: string;
  deliverableTitle: string;
  deliverableType: string;
  createdAt: string;
  
  // Agent attribution
  agent: AgentAttribution;
  
  // Task context
  task: {
    taskId: string;
    taskTitle: string;
    taskDescription?: string;
    requiredTool?: string;
  };
  
  // Input context
  inputContext: {
    previousDeliverables: string[];
    humanFeedback?: string[];
    projectConstraints?: string[];
  };
  
  // Validation status
  intentValidation?: {
    matchScore: number;
    verdict: 'valid' | 'mismatch_warning' | 'mismatch_block';
    declaredIntent: string;
    detectedIntent: string;
  };
}

export class AgentAccountabilityService {
  private deliverableRepo = AppDataSource.getRepository(Deliverable);
  private taskRepo = AppDataSource.getRepository(Task);
  private agentRepo = AppDataSource.getRepository(Agent);

  /**
   * Record agent attribution for a deliverable
   */
  async recordAttribution(
    deliverableId: string,
    attribution: Partial<AgentAttribution>
  ): Promise<void> {
    try {
      const deliverable = await this.deliverableRepo.findOne({
        where: { id: deliverableId },
        relations: ['task', 'generatedByAgent'],
      });

      if (!deliverable) {
        logger.warn('Cannot record attribution: Deliverable not found', { deliverableId });
        return;
      }

      // Get agent details if not provided
      let agentDetails = attribution;
      if (attribution.agentId && (!attribution.agentRole || !attribution.agentName)) {
        const agent = await this.agentRepo.findOne({ where: { id: attribution.agentId } });
        if (agent) {
          agentDetails = {
            ...attribution,
            agentRole: attribution.agentRole || agent.role,
            agentName: attribution.agentName || agent.name,
          };
        }
      }

      // Store attribution in deliverable content metadata
      const currentContent = deliverable.content || { data: {}, formats: {}, metadata: {} };
      const updatedContent = {
        ...currentContent,
        metadata: {
          ...currentContent.metadata,
          agentAttribution: {
            ...agentDetails,
            recordedAt: new Date().toISOString(),
          },
        },
      };

      await this.deliverableRepo.update(deliverableId, { content: updatedContent });

      logger.info('✅ Agent attribution recorded', {
        deliverableId,
        agentId: agentDetails.agentId,
        agentRole: agentDetails.agentRole,
      });
    } catch (error) {
      logger.error('❌ Failed to record agent attribution', {
        deliverableId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  /**
   * Get full provenance for a deliverable
   */
  async getProvenance(deliverableId: string): Promise<DeliverableProvenance | null> {
    try {
      const deliverable = await this.deliverableRepo.findOne({
        where: { id: deliverableId },
        relations: ['task', 'task.parentTask', 'generatedByAgent'],
      });

      if (!deliverable) {
        return null;
      }

      const content = deliverable.content as any;
      const agentAttribution = content?.metadata?.agentAttribution;
      const intentValidation = content?.metadata?.intentValidation;

      // Build agent attribution
      let agent: AgentAttribution;
      if (agentAttribution) {
        agent = agentAttribution;
      } else if (deliverable.generatedByAgent) {
        agent = {
          agentId: deliverable.generatedByAgent.id,
          agentRole: deliverable.generatedByAgent.role,
          agentName: deliverable.generatedByAgent.name,
          executedAt: deliverable.createdAt.toISOString(),
          toolsUsed: content?.metadata?.toolUsed ? [content.metadata.toolUsed] : [],
        };
      } else {
        agent = {
          agentId: 'unknown',
          agentRole: 'unknown',
          agentName: 'Unknown Agent',
          executedAt: deliverable.createdAt.toISOString(),
          toolsUsed: [],
        };
      }

      // Build task context
      const task = deliverable.task ? {
        taskId: deliverable.task.id,
        taskTitle: deliverable.task.title,
        taskDescription: deliverable.task.description || undefined,
        requiredTool: (deliverable.task as any).requiredTool || undefined,
      } : {
        taskId: 'unknown',
        taskTitle: 'Unknown Task',
      };

      // Build input context
      const inputContext: DeliverableProvenance['inputContext'] = {
        previousDeliverables: [],
      };

      // Check for related deliverables in content
      if (content?.data?.relatedDeliverables) {
        inputContext.previousDeliverables = content.data.relatedDeliverables.map((d: any) => d.title || d.id);
      }

      return {
        deliverableId: deliverable.id,
        deliverableTitle: deliverable.title,
        deliverableType: deliverable.type,
        createdAt: deliverable.createdAt.toISOString(),
        agent,
        task,
        inputContext,
        intentValidation: intentValidation ? {
          matchScore: intentValidation.contentAnalysis?.matchScore || 0,
          verdict: intentValidation.verdict || 'valid',
          declaredIntent: intentValidation.contentAnalysis?.declaredIntent || 'unknown',
          detectedIntent: intentValidation.contentAnalysis?.detectedIntent || 'unknown',
        } : undefined,
      };
    } catch (error) {
      logger.error('❌ Failed to get deliverable provenance', {
        deliverableId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return null;
    }
  }

  /**
   * Get all deliverables created by a specific agent
   */
  async getDeliverablesByAgent(agentId: string): Promise<Deliverable[]> {
    return this.deliverableRepo.find({
      where: { generatedBy: agentId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * Get attribution summary for a task's delivery package
   */
  async getPackageAttributionSummary(taskId: string): Promise<{
    totalDeliverables: number;
    agentContributions: Array<{
      agentId: string;
      agentRole: string;
      agentName: string;
      deliverableCount: number;
      deliverableTypes: string[];
    }>;
  }> {
    const deliverables = await this.deliverableRepo.find({
      where: { taskId },
      relations: ['generatedByAgent'],
    });

    const agentMap = new Map<string, {
      agentId: string;
      agentRole: string;
      agentName: string;
      deliverables: Deliverable[];
    }>();

    for (const d of deliverables) {
      const agent = d.generatedByAgent;
      if (!agent) continue;

      const existing = agentMap.get(agent.id);
      if (existing) {
        existing.deliverables.push(d);
      } else {
        agentMap.set(agent.id, {
          agentId: agent.id,
          agentRole: agent.role,
          agentName: agent.name,
          deliverables: [d],
        });
      }
    }

    return {
      totalDeliverables: deliverables.length,
      agentContributions: Array.from(agentMap.values()).map(a => ({
        agentId: a.agentId,
        agentRole: a.agentRole,
        agentName: a.agentName,
        deliverableCount: a.deliverables.length,
        deliverableTypes: [...new Set(a.deliverables.map(d => d.type))],
      })),
    };
  }
}

// Export singleton
export const agentAccountabilityService = new AgentAccountabilityService();
