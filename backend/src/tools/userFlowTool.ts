/**
 * User Flow Tool - JSON Data Generator
 *
 * Generates structured user flow data that gets rendered by our toolkit.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { UserFlowData } from '../toolkit/types';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * Get tracking context for cost tracking
 */
function getTrackingContext(): { workspaceId?: string; agentId?: string; taskId?: string } {
  try {
    const { AgentOrchestrator } = require('../services/AgentOrchestrator');
    for (const [agentId, task] of AgentOrchestrator.currentTaskContext.entries()) {
      if (task && task.project?.workspace?.id) {
        return {
          workspaceId: task.project.workspace.id,
          agentId: AgentOrchestrator.currentAgentContext.get(task.id) || agentId,
          taskId: task.id,
        };
      }
    }
    return {};
  } catch (error) {
    logger.warn('⚠️ Could not get tracking context for tool', { error: error instanceof Error ? error.message : 'Unknown' });
    return {};
  }
}

interface UserFlowArgs {
  taskName: string;
  userGoal: string;
  startPoint: string;
  endPoint: string;
  includeErrorStates?: boolean;
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
}

export async function executeCreateUserFlow(args: UserFlowArgs): Promise<UserFlowData> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for flow-aware generation
    let flowContext: GenericToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          flowContext = ContextBuilder.forTool('create_user_flow', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for user flow', {
            projectName: flowContext?.projectName,
            industry: flowContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for user flow', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // Dynamic taskName: args → taskTitle → projectName → default
    const taskName = args.taskName || ctx?.taskTitle || ctx?.projectName || 'User Registration Flow';
    const userGoal = args.userGoal || ctx?.taskDescription || 'Complete the registration process';
    const startPoint = args.startPoint || 'Landing Page';
    const endPoint = args.endPoint || 'Success Confirmation';
    const includeErrorStates = args.includeErrorStates ?? true;

    logger.info('🔄 Generating User Flow data', {
      task: taskName.substring(0, 50),
      goal: userGoal.substring(0, 50),
      hasWorkflowContext: !!ctx,
      projectName: ctx?.projectName,
    });

    const trackingContext = getTrackingContext();

    // 📊 Emit progress: Starting user flow generation
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'generating_user_flow',
          message: 'AI is designing the user flow with decision points and error states...',
          percentage: 35,
          toolName: 'create_user_flow',
        },
      });
    }

    // ✅ UnifiedAIService - ENHANCED for human-centered user flows
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate user flow',
      taskDescription: `Flow for: ${args.taskName}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are a master UX designer creating HUMAN-CENTERED user flow diagrams.

═══════════════════════════════════════
USER FLOW REQUIREMENTS
═══════════════════════════════════════

📋 NODE TYPES:
- "start": Entry point (green) - Where the journey begins
- "end": Exit point (red) - Success or failure states
- "action": User action (blue) - Something user actively does
- "decision": Decision point (orange) - Where user makes a choice
- "screen": Screen/page (purple) - A distinct view or interface
- "system": System process (cyan) - Background processing

🧑 HUMAN-CENTERED NODES:
Each node should include:
- id: Unique identifier
- type: Node type (see above)
- label: Short name (max 5 words)
- description: First-person narrative ("I click the button and...")
- emotion: How user feels at this step ("Confident" / "Confused" / "Frustrated" / "Excited" / "Anxious")
- duration: Estimated time ("5 seconds" / "2 minutes" / "30 seconds")
- frictionScore: 1-5 (1=easy, 5=very frustrating)
- cognitiveLoad: "low" / "medium" / "high"
- uxTip: One actionable improvement suggestion

📊 FLOW REQUIREMENTS:
- Include 10-15 nodes for comprehensive coverage
- Include 2-3 decision points with Yes/No branches
- Show at least one error/recovery path
- Include system processing states where relevant

🔗 EDGES:
Each edge should include:
- from: Source node ID
- to: Target node ID
- label: Action or condition ("Click", "Submit", "Yes", "No")
- condition: For decision branches ("Form valid", "Email sent")

📈 SUMMARY DATA:
- happyPathSteps: Number of steps in ideal path
- totalSteps: All possible steps
- avgFriction: Average friction across happy path
- criticalPoints: Array of high-friction node IDs

OUTPUT FORMAT (JSON):
{
  "title": "User Flow: [Task Name]",
  "description": "Brief description of what user is trying to accomplish",
  "narrative": "First-person story: I start at... then I... and finally I...",
  "nodes": [
    {
      "id": "unique_id",
      "type": "start|action|decision|screen|system|end",
      "label": "Short Label",
      "description": "First-person: I see the login screen and...",
      "emotion": "Confident|Confused|Frustrated|Excited|Anxious|Neutral",
      "duration": "10 seconds",
      "frictionScore": 2,
      "cognitiveLoad": "low|medium|high",
      "uxTip": "Simplify this step by..."
    }
  ],
  "edges": [
    {
      "from": "node_id",
      "to": "node_id",
      "label": "Action description",
      "condition": "If applicable"
    }
  ],
  "summary": {
    "happyPathSteps": 8,
    "totalSteps": 12,
    "avgFriction": 2.3,
    "criticalPoints": ["node_id_1", "node_id_2"]
  }
}

REMEMBER: This is a HUMAN using the product. Include their feelings and frustrations!`,
      userPrompt: `Create a human-centered user flow for:

Task: ${taskName}
User Goal: ${userGoal}
Start Point: ${startPoint}
End Point: ${endPoint}
${includeErrorStates ? 'Include error states and recovery paths.' : ''}
${flowContext?.projectName ? `Product: ${flowContext.projectName}` : ''}
${flowContext?.industry ? `Industry: ${flowContext.industry}` : ''}
${flowContext?.targetAudience?.demographics ? `Target User: ${flowContext.targetAudience.demographics}` : ''}
${flowContext?.goals?.primary ? `Product Goal: ${flowContext.goals.primary}` : ''}
${flowContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(flowContext.completedInsights) : ''}

Tell the user's STORY through the flow. Show their emotions, confusion points, and moments of success. Include UX improvement suggestions for each step.`,
      priority: 'quality',
      temperature: 0.8,
      jsonMode: true,
      responseSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          narrative: { type: 'string' },
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                type: { type: 'string', enum: ['start', 'end', 'action', 'decision', 'screen', 'system'] },
                label: { type: 'string' },
                description: { type: 'string' },
                emotion: { type: 'string' },
                duration: { type: 'string' },
                frictionScore: { type: 'number' },
                cognitiveLoad: { type: 'string', enum: ['low', 'medium', 'high'] },
                uxTip: { type: 'string' },
              },
              required: ['id', 'type', 'label'],
            },
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                label: { type: 'string' },
                condition: { type: 'string' },
              },
              required: ['from', 'to'],
            },
          },
          summary: {
            type: 'object',
            properties: {
              happyPathSteps: { type: 'number' },
              totalSteps: { type: 'number' },
              avgFriction: { type: 'number' },
              criticalPoints: { type: 'array', items: { type: 'string' } },
            },
          },
        },
        required: ['title', 'description', 'nodes', 'edges'],
      },
    });

    // 🛡️ PRODUCTION: Use JSONRepair for robust user flow parsing
    const jsonContent = aiResp.content;
    if (!jsonContent) {
      throw new Error('Failed to generate user flow data');
    }

    const repairResult = JSONRepair.repairAndParse(jsonContent);
    if (!repairResult.success) {
      logger.error('❌ Failed to parse user flow JSON after repair', {
        strategies: repairResult.strategies,
        contentPreview: jsonContent.substring(0, 200),
      });
      throw new Error('Failed to parse user flow data');
    }

    const flowData: UserFlowData = repairResult.data as UserFlowData;

    // 🛡️ PRODUCTION FIX: Validate parsed data structure before accessing properties
    if (!flowData || typeof flowData !== 'object') {
      logger.error('❌ Parsed user flow data is not an object', {
        dataType: typeof flowData,
        dataPreview: JSON.stringify(flowData).substring(0, 200),
      });
      throw new Error('Invalid user flow data structure');
    }

    // 🔥 CRITICAL FIX: Check for alternative field names for nodes
    const alternativeNodesFields = ['steps', 'screens', 'states', 'points'];
    if (!flowData.nodes || !Array.isArray(flowData.nodes) || flowData.nodes.length === 0) {
      logger.warn('⚠️ User flow nodes missing or invalid, checking alternatives', {
        hasNodes: !!flowData.nodes,
        nodesType: typeof flowData.nodes,
        nodesLength: Array.isArray(flowData.nodes) ? flowData.nodes.length : 0,
      });
      
      // Try alternative field names
      for (const field of alternativeNodesFields) {
        if (Array.isArray((flowData as any)[field]) && (flowData as any)[field].length > 0) {
          logger.info('✅ Found nodes in alternative field', { field, count: (flowData as any)[field].length });
          flowData.nodes = (flowData as any)[field];
          break;
        }
      }
      
      // If still empty, create minimal default flow instead of failing
      if (!Array.isArray(flowData.nodes) || flowData.nodes.length === 0) {
        logger.warn('⚠️ No nodes found in user flow data, creating default path to prevent crash');
        
        flowData.nodes = [
          {
            id: 'start',
            type: 'start',
            label: startPoint,
            description: 'User starts at the beginning.',
            emotion: 'Neutral',
            duration: '0s',
            frictionScore: 1,
            cognitiveLoad: 'low',
            uxTip: 'Ensure clear call to action.'
          },
          {
            id: 'end',
            type: 'end', 
            label: endPoint,
            description: 'User completes the goal.',
            emotion: 'Confident',
            duration: '0s',
            frictionScore: 1,
            cognitiveLoad: 'low',
            uxTip: 'Provide success feedback.'
          }
        ];
        
        // Ensure edges connect default nodes
        if (!flowData.edges || !Array.isArray(flowData.edges)) {
          flowData.edges = [];
        }
        
        flowData.edges.push({
          from: 'start',
          to: 'end',
          label: 'Complete Flow',
          condition: 'Default'
        });
      }
    }

    // 🔥 CRITICAL FIX: Check for alternative field names for edges
    const alternativeEdgesFields = ['connections', 'links', 'transitions', 'paths'];
    if (!flowData.edges || !Array.isArray(flowData.edges) || flowData.edges.length === 0) {
      logger.warn('⚠️ User flow edges missing or invalid, checking alternatives', {
        hasEdges: !!flowData.edges,
        edgesType: typeof flowData.edges,
        edgesLength: Array.isArray(flowData.edges) ? flowData.edges.length : 0,
      });
      
      // Try alternative field names
      for (const field of alternativeEdgesFields) {
        if (Array.isArray((flowData as any)[field]) && (flowData as any)[field].length > 0) {
          logger.info('✅ Found edges in alternative field', { field, count: (flowData as any)[field].length });
          flowData.edges = (flowData as any)[field];
          break;
        }
      }
      
      // If still empty, create minimal edges (connect nodes sequentially)
      if (!Array.isArray(flowData.edges) || flowData.edges.length === 0) {
        logger.warn('⚠️ No edges found, flow may be disconnected');
        flowData.edges = [];
      }
    }

    if (!flowData.title) {
      flowData.title = `User Flow: ${taskName}`;
    }


    if (!flowData.description) {
      flowData.description = `User flow for ${userGoal}`;
    }


    logger.info('✅ User Flow data generated', {
      title: flowData.title,
      nodeCount: flowData.nodes.length,
      edgeCount: flowData.edges.length,
    });

    // 📊 Emit progress: User flow complete
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'user_flow_complete',
          message: `User flow created with ${flowData.nodes.length} steps and ${flowData.edges.length} transitions`,
          percentage: 100,
          toolName: 'create_user_flow',
        },
      });
    }

    return flowData;
  } catch (error) {
    logger.error('❌ User Flow generation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      args,
    });
    throw error;
  }
}
