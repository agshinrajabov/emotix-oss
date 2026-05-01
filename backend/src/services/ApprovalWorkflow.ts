import { AppDataSource } from '../config/database';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { Agent } from '../models/Agent';
import { Task } from '../models/Task';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { agentCommunicator } from './AgentCommunicator';
// 🗑️ Cleaned up: OpenAI Agents SDK removed

/**
 * ⚠️ DEPRECATED - Approval Workflow Service
 * 
 * This service has been DISABLED. Agents now work independently without approval requirements.
 * 
 * Previous functionality:
 * - Handled agent-to-agent approval requests and decision making
 * - Required junior agents to get approval from senior agents
 * 
 * Current behavior:
 * - All agents work independently
 * - No approval requests are created or processed
 * - Tasks are marked as completed directly
 * 
 * This file is kept for reference but all methods are disabled.
 */
class ApprovalWorkflow {
  /**
   * ⚠️ DISABLED - Request approval from a supervisor/approver agent
   * 
   * This method is no longer used. Agents work independently without approvals.
   */
  async requestApproval(
    requester: Agent,
    approver: Agent,
    decision: string,
    context: any,
    task?: Task
  ): Promise<ApprovalRequest> {
    logger.warn('⚠️ requestApproval called but approval system is DISABLED', {
      requesterId: requester.id,
      requesterName: requester.name,
      approverId: approver.id,
      approverName: approver.name,
      message: 'Agents now work independently without approval requirements',
    });

    // Return a mock approval request (not saved to database)
    // Since approval system is disabled, we just create a mock object and return it
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);
    const mockApprovalRequest = approvalRepository.create({
      workspace: requester.workspace,
      requester,
      approver,
      task: task || null,
      decision,
      context,
      status: 'approved', // Auto-approve since system is disabled
    });

    logger.info('Mock approval auto-approved (approval system disabled)', {
      requesterId: requester.id,
      requesterName: requester.name,
      approverId: approver.id,
      approverName: approver.name,
      decision: decision.substring(0, 100),
    });

    // No messages, no WebSocket events, no agent triggering
    // Just return the mock approval
    return mockApprovalRequest;
  }

  /**
   * Handle approval response from approver agent
   */
  async handleApprovalResponse(
    requestId: string,
    approved: boolean,
    feedback: string
  ): Promise<ApprovalRequest> {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    const approvalRequest = await approvalRepository.findOne({
      where: { id: requestId },
      relations: ['requester', 'approver', 'workspace', 'task'],
    });

    if (!approvalRequest) {
      throw new Error(`Approval request ${requestId} not found`);
    }

    if (approvalRequest.status !== 'pending') {
      throw new Error(`Approval request ${requestId} is not pending`);
    }

    approvalRequest.status = approved ? 'approved' : 'rejected';
    approvalRequest.approverFeedback = feedback;
    approvalRequest.respondedAt = new Date();

    await approvalRepository.save(approvalRequest);

    logger.info('Approval response recorded', {
      requestId,
      approved,
      approverId: approvalRequest.approver.id,
      approverName: approvalRequest.approver.name,
    });

    // Send response message back to requester
    const responseEmoji = approved ? '✅' : '❌';
    await agentCommunicator.sendMessage(
      approvalRequest.approver.id,
      approvalRequest.requester.id,
      `${responseEmoji} Approval ${approved ? 'Granted' : 'Denied'}\n\n${feedback}`,
      'approval_response'
    );

    // Update task status and resume execution if this approval was for a task
    if (approvalRequest.task) {
      const taskRepository = AppDataSource.getRepository(Task);
      
      // Reload task with all relations to ensure we have complete data for resumption
      const fullTask = await taskRepository.findOne({
        where: { id: approvalRequest.task.id },
        relations: ['project', 'project.workspace', 'assignedTo', 'assignedTo.workspace'],
      });

      if (!fullTask) {
        throw new Error(`Task ${approvalRequest.task.id} not found when trying to resume`);
      }

      if (approved) {
        // ✅ APPROVED: Resume task execution with approval
        // 🔥 CRITICAL FIX: Keep task in pending_approval until resumeTaskExecution completes
        // This prevents the original runTask from marking the task as blocked before
        // the approval workflow's tool outputs are processed
        fullTask.status = 'pending_approval';
        await taskRepository.save(fullTask);
        
        logger.info('Task status kept as pending_approval - resuming execution', {
          taskId: fullTask.id,
          taskTitle: fullTask.title,
          requesterId: approvalRequest.requester.id,
          note: 'Task will be marked as in_progress after resumeTaskExecution completes',
        });

        // Resume task execution - import and call orchestrator
        // This triggers the agent to continue working after receiving approval
        // 🔥 CRITICAL FIX: Await resumeTaskExecution to ensure tool outputs are processed
        // The resumeTaskExecution will create deliverables and update task status
        try {
          await this.resumeTaskExecution(fullTask, approvalRequest.requester, feedback);
          
          // After resumeTaskExecution completes, check if task has deliverables
          // If yes, mark as completed; if no, mark as in_progress (resumeTaskExecution will handle it)
          const updatedTask = await taskRepository.findOne({
            where: { id: fullTask.id },
            relations: ['deliverables'],
          });
          
          if (updatedTask) {
            const hasDeliverables = (updatedTask.deliverables?.length || 0) > 0;
            
            if (hasDeliverables && updatedTask.status === 'pending_approval') {
              updatedTask.status = 'completed';
              updatedTask.completedAt = new Date();
              await taskRepository.save(updatedTask);
              
              logger.info('✅ Task marked as completed after approval workflow', {
                taskId: updatedTask.id,
                taskTitle: updatedTask.title,
                deliverablesCount: updatedTask.deliverables?.length || 0,
              });
            } else if (updatedTask.status === 'pending_approval') {
              // If no deliverables yet, mark as in_progress (resumeTaskExecution may still be processing)
              updatedTask.status = 'in_progress';
              await taskRepository.save(updatedTask);
              
              logger.info('Task status updated to in_progress after approval workflow', {
                taskId: updatedTask.id,
                taskTitle: updatedTask.title,
                note: 'Deliverables may still be processing',
              });
            }
          }
        } catch (err) {
          logger.error('Failed to resume task execution after approval', {
            taskId: fullTask.id,
            error: err instanceof Error ? err.message : 'Unknown error',
          });
          // Don't throw - let the original runTask handle the error
          // But mark task as blocked if resumeTaskExecution failed
          const failedTask = await taskRepository.findOne({
            where: { id: fullTask.id },
          });
          if (failedTask && failedTask.status === 'pending_approval') {
            failedTask.status = 'blocked';
            failedTask.blockedReason = `Approval workflow failed: ${err instanceof Error ? err.message : 'Unknown error'}`;
            await taskRepository.save(failedTask);
          }
        }
      } else {
        // ❌ REJECTED: Senior agent requested changes/edits
        // 🔄 ITERATIVE APPROVAL: Mark task back to in_progress so junior can revise and re-request approval
        fullTask.status = 'in_progress';
        fullTask.blockedReason = null; // Clear any previous blocked reason
        await taskRepository.save(fullTask);
        
        logger.info('🔄 Approval REJECTED - Task marked back to in_progress for revision', {
          taskId: fullTask.id,
          taskTitle: fullTask.title,
          requesterId: approvalRequest.requester.id,
          approverId: approvalRequest.approver.id,
          feedback,
          note: 'Junior agent can revise and re-request approval (iterative workflow)',
        });

        // 🔥 NEW: Trigger junior agent to revise based on feedback
        // This allows iterative approval workflow: junior → senior → junior → senior
        try {
          await this.triggerRevisionTask(fullTask, approvalRequest.requester, feedback);
          
          logger.info('✅ Revision task triggered for junior agent', {
            taskId: fullTask.id,
            agentId: approvalRequest.requester.id,
            agentName: approvalRequest.requester.name,
          });
        } catch (err) {
          logger.error('❌ Failed to trigger revision task', {
            taskId: fullTask.id,
            error: err instanceof Error ? err.message : 'Unknown error',
          });
          // Don't throw - just log the error. Task is already in_progress.
        }
      }
    }

    // Emit WebSocket event
    emitToWorkspace(approvalRequest.workspace.id, 'approval_response', {
      requestId,
      approved,
      requester: {
        id: approvalRequest.requester.id,
        name: approvalRequest.requester.name,
      },
      approver: {
        id: approvalRequest.approver.id,
        name: approvalRequest.approver.name,
      },
      feedback,
      taskId: approvalRequest.task?.id,
    });

    return approvalRequest;
  }

  /**
   * Get pending approval requests for an approver
   */
  async getPendingApprovals(approverId: string): Promise<ApprovalRequest[]> {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    return approvalRepository.find({
      where: {
        approver: { id: approverId },
        status: 'pending',
      },
      relations: ['requester', 'approver', 'task', 'workspace'],
      order: {
        createdAt: 'DESC',
      },
    });
  }

  /**
   * Get all approval requests for a workspace
   */
  async getWorkspaceApprovals(workspaceId: string, limit = 50): Promise<ApprovalRequest[]> {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    return approvalRepository.find({
      where: {
        workspace: { id: workspaceId },
      },
      relations: ['requester', 'approver', 'task'],
      order: {
        createdAt: 'DESC',
      },
      take: limit,
    });
  }

  /**
   * Cancel an approval request
   */
  async cancelApproval(requestId: string): Promise<void> {
    const approvalRepository = AppDataSource.getRepository(ApprovalRequest);

    const approvalRequest = await approvalRepository.findOne({
      where: { id: requestId },
      relations: ['workspace'],
    });

    if (!approvalRequest) {
      throw new Error(`Approval request ${requestId} not found`);
    }

    approvalRequest.status = 'cancelled';
    await approvalRepository.save(approvalRequest);

    emitToWorkspace(approvalRequest.workspace.id, 'approval_cancelled', {
      requestId,
    });
  }

  /**
   * ⚠️ DISABLED - Automatically trigger approver agent
   * 
   * This method is no longer used since approval system is disabled.
   */
  // @ts-ignore - Method kept for reference but not used
  private async triggerApproverAgent(
    approvalRequest: ApprovalRequest,
    approver: Agent,
    requester: Agent,
    decision: string,
    context: any,
    task?: Task
  ): Promise<void> {
    try {
      logger.info('🤖 [APPROVAL WORKFLOW] Triggering approver agent to auto-evaluate', {
        requestId: approvalRequest.id,
        approverId: approver.id,
        approverName: approver.name,
        approverRole: approver.role,
        approverSeniority: approver.seniorityLevel,
        requesterId: requester.id,
        requesterName: requester.name,
        requesterRole: requester.role,
        decision: decision.substring(0, 100),
        taskId: task?.id,
        taskTitle: task?.title,
      });

      // Dynamically import to avoid circular dependency
      // const { agentOrchestrator } = await import('./AgentOrchestrator'); // 🔥 DEPRECATED

      // Get or create the approver agent instance
      logger.info('📡 [APPROVAL WORKFLOW] Creating/fetching approver agent instance', {
        approverId: approver.id,
        approverName: approver.name,
      });
      
      // Load approver with workspace relation (required by createAgent)
      const agentRepo = AppDataSource.getRepository(Agent);
      const approverWithWorkspace = await agentRepo.findOne({
        where: { id: approver.id },
        relations: ['workspace'],
      });

      if (!approverWithWorkspace) {
        logger.error('❌ [APPROVAL WORKFLOW] Approver agent not found in database', {
          approverId: approver.id,
          approverName: approver.name,
        });
        throw new Error(`Approver agent ${approver.name} (${approver.id}) not found`);
      }

      // 🔥 REMOVED: No agent instances - using DirectOpenAI
      // const approverAgentInstance = await agentOrchestrator.createAgent(approverWithWorkspace);
      // const approverAgentInstance = { tools: [] }; // Stub - 🔥 DEPRECATED
      
      logger.info('✅ [APPROVAL WORKFLOW] DEPRECATED - Using stub (approval workflow disabled)', {
        approverId: approver.id,
        approverName: approver.name,
      });

      // Construct a prompt for the approver to evaluate the request
      const evaluationPrompt = `
🔔 APPROVAL REQUEST FROM ${requester.name}

⚠️ IMPORTANT: You MUST use the 'respondToApprovalRequest' tool to record your decision.
❌ Simply saying "APPROVE" or "REJECT" in text will NOT work.

REQUEST DETAILS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 Request ID: ${approvalRequest.id}
👤 Requester: ${requester.name} (${requester.role}, ${requester.seniorityLevel})

📝 DECISION TO EVALUATE:
${decision}

${context && typeof context === 'object' && context.reasoning ? `
💭 REASONING:
${context.reasoning}
` : ''}

${context && typeof context === 'object' && context.context ? `
📌 ADDITIONAL CONTEXT:
${context.context}
` : ''}

${task ? `
📁 RELATED TASK:
- Title: ${task.title}
- Description: ${task.description || 'N/A'}
- Priority: ${task.priority || 'N/A'}
- Deadline: ${task.deadline || 'N/A'}
` : ''}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

YOUR TASK AS ${approver.name.toUpperCase()} (${approver.role}):
1. Carefully evaluate ${requester.name}'s request
2. Consider the reasoning, context, and task details
3. Make a decision: APPROVE or REJECT
4. **CRITICALLY IMPORTANT**: Call the 'respondToApprovalRequest' tool with:
   - requestId: "${approvalRequest.id}"
   - approved: true (to approve) or false (to reject)
   - feedback: Your detailed explanation (minimum 20 characters)

⚠️ REMINDER: You MUST call the tool. Text responses like "I approve" or "APPROVE" will be ignored by the system.
`.trim();

      // Run the approver agent with the evaluation prompt
      logger.info('🚀 [APPROVAL WORKFLOW] DEPRECATED - Not running approver agent (approval workflow disabled)', {
        requestId: approvalRequest.id,
        approverId: approver.id,
        approverName: approver.name,
        promptLength: evaluationPrompt.length,
      });
      
      // 🔥 REMOVED: SDK run() call - approval workflow is deprecated
      // const result = await run(approverAgentInstance, evaluationPrompt, {
      //   maxTurns: 30,
      // });

      logger.info('✅ [APPROVAL WORKFLOW] DEPRECATED - Skipped approver agent evaluation', {
        requestId: approvalRequest.id,
        approverId: approver.id,
        approverName: approver.name,
      });

    } catch (error) {
      logger.error('❌ Failed to trigger approver agent', {
        requestId: approvalRequest.id,
        approverId: approver.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * Trigger junior agent to revise task based on senior's rejection feedback
   * This enables iterative approval workflow: junior → senior → junior → senior
   */
  private async triggerRevisionTask(task: Task, agent: Agent, rejectionFeedback: string): Promise<void> {
    try {
      logger.info('🔄 Triggering revision task after approval rejection', {
        taskId: task.id,
        taskTitle: task.title,
        agentId: agent.id,
        agentName: agent.name,
      });

      // Dynamically import AgentOrchestrator to avoid circular dependency
      const { agentOrchestrator } = await import('./AgentOrchestrator');

      // Create a revision prompt for the agent
      const revisionPrompt = `
⚠️ APPROVAL REJECTED - REVISION REQUIRED

Your previous approach was reviewed by your supervisor and requires changes before proceeding.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SUPERVISOR FEEDBACK:
${rejectionFeedback}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

ORIGINAL TASK:
- Title: ${task.title}
- Description: ${task.description}

YOUR NEXT STEPS:
1. Carefully review the supervisor's feedback
2. Revise your approach based on their suggestions
3. Request approval again with your updated plan using the 'requestApproval' tool
4. If approved, proceed with the work using appropriate tools

⚠️ IMPORTANT: You MUST request approval again after making revisions. Do NOT proceed without re-approval.
`.trim();

      // Trigger agent to work on revision
      // This will start a new agent run with the revision context
      await agentOrchestrator.runTask(task.id, agent.id, revisionPrompt);

      logger.info('✅ Revision task triggered successfully', {
        taskId: task.id,
        agentId: agent.id,
      });
    } catch (error) {
      logger.error('❌ Failed to trigger revision task', {
        taskId: task.id,
        agentId: agent.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * Resume task execution after approval is granted
   * This triggers the agent to continue working on the task
   */
  private async resumeTaskExecution(task: Task, agent: Agent, approvalFeedback: string): Promise<void> {
    try {
      logger.info('🔄 Resuming task execution after approval', {
        taskId: task.id,
        taskTitle: task.title,
        agentId: agent.id,
        agentName: agent.name,
      });

      // Dynamically import AgentOrchestrator to avoid circular dependency
      const { agentOrchestrator } = await import('./AgentOrchestrator');

      // Create a continuation prompt for the agent
      const continuationContext = `
You received approval for your planned approach! ✅

Approver's feedback: "${approvalFeedback}"

Now continue with the actual work. Execute your approved plan and complete the task with real, detailed results.

Do NOT request approval again - you already have it. Just do the work and provide comprehensive findings.
`.trim();

      // Run the task with continuation context
      await agentOrchestrator.runTask(task.id, continuationContext);

      logger.info('✅ Task execution resumed successfully', {
        taskId: task.id,
        agentId: agent.id,
      });

    } catch (error) {
      logger.error('Failed to resume task execution', {
        taskId: task.id,
        agentId: agent.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }
}

export const approvalWorkflow = new ApprovalWorkflow();

