/**
 * Mind Map Tool - JSON Data Generator
 *
 * Generates structured mind map data for brainstorming and information organization.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { MindMapData } from '../toolkit/types';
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

interface MindMapArgs {
  centralIdea: string;
  context: string;
  branchCount?: number;
  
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

export async function executeCreateMindMap(args: MindMapArgs): Promise<MindMapData> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for mind map
    let mapContext: GenericToolContext | null = null;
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
          mapContext = ContextBuilder.forTool('create_mind_map', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for mind map', {
            projectName: mapContext?.projectName,
            industry: mapContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for mind map', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // Dynamic centralIdea: args → taskTitle → projectName → default
    const centralIdea = args.centralIdea || ctx?.taskTitle || ctx?.projectName || 'Product Research';
    
    // Dynamic context: args → taskDescription → derive from projectName → default
    const context = args.context || ctx?.taskDescription || 
      (ctx?.projectName ? `Exploring key aspects of ${ctx.projectName}` : 'Exploring key aspects and considerations');
    
    const branchCount = args.branchCount || 5;

    logger.info('🧠 Generating Mind Map data', {
      centralIdea: centralIdea.substring(0, 50),
      context: context.substring(0, 50),
      hasWorkflowContext: !!ctx,
      projectName: ctx?.projectName,
    });

    const trackingContext = getTrackingContext();
    
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate mind map',
      taskDescription: `Mind map for: ${centralIdea.substring(0, 50)}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are an expert UX researcher creating ACTIONABLE mind maps.

═══════════════════════════════════════
MIND MAP REQUIREMENTS
═══════════════════════════════════════

📋 STRUCTURE:
- 5-6 main branches (not 4, not 7)
- Each branch has 3-4 children
- Total: 15-24 nodes

🎨 COLORS (use varied colors):
- #6172F3 (Blue) - Research/Analysis
- #10B981 (Green) - Positive/Opportunity
- #F59E0B (Yellow) - Caution/Consider
- #EF4444 (Red) - Problem/Risk
- #8B5CF6 (Purple) - Creative/Ideas
- #06B6D4 (Cyan) - Technical/Process

🧑 HUMAN-CENTERED CONTENT:

Each BRANCH should include:
- label: Clear category name (max 30 chars)
- color: Hex color code
- priority: "high" / "medium" / "low"
- whyItMatters: One sentence explaining importance
- children: Array of child nodes

Each CHILD should include:
- label: Specific item (max 40 chars)
- notes: Why this matters + actionable insight (max 100 chars)
- example: Real-world example or company
- actionType: "research" / "implement" / "discuss" / "validate"

OUTPUT FORMAT (JSON):
{
  "title": "Mind Map: [Topic]",
  "centralIdea": "Core concept in one phrase",
  "summary": "2-3 sentence overview of what this map covers",
  "branches": [
    {
      "label": "Branch Name",
      "color": "#6172F3",
      "priority": "high",
      "whyItMatters": "One sentence on importance",
      "children": [
        {
          "label": "Specific item",
          "notes": "Why it matters + actionable insight",
          "example": "Like Spotify does...",
          "actionType": "implement"
        }
      ]
    }
  ],
  "nextSteps": ["Immediate action 1", "Research topic 2", "Discuss with team 3"]
}

CRITICAL RULES:
- Include REAL examples (companies, products, specific cases)
- Make notes ACTIONABLE (not just descriptive)
- Vary priority levels across branches
- Include "nextSteps" for follow-up actions

Make it PRACTICAL and ACTIONABLE, not just organized!`,
      userPrompt: `Create an actionable mind map for:

Central Idea: ${centralIdea}
Context: ${context}
${branchCount ? `Target ${branchCount} main branches.` : ''}
${mapContext?.projectName ? `Product: ${mapContext.projectName}` : ''}
${mapContext?.industry ? `Industry: ${mapContext.industry}` : ''}
${mapContext?.goals?.primary ? `Product Goal: ${mapContext.goals.primary}` : ''}
${mapContext?.targetAudience?.demographics ? `Target Audience: ${mapContext.targetAudience.demographics}` : ''}
${mapContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(mapContext.completedInsights) : ''}

Include real-world examples, prioritize branches by importance, and make every node actionable with specific next steps.`,
      priority: 'quality', // 🚀 ENHANCED: Use quality for richer content
      temperature: 0.85,
      jsonMode: true,
    });



    // 🛡️ PRODUCTION: Use JSONRepair for robust mind map parsing
    const jsonContent = aiResp.content;
    if (!jsonContent) {
      throw new Error('Failed to generate mind map data');
    }

    // 🔍 DEBUG: Log raw DeepSeek response for debugging
    logger.info('🔍 Mind Map raw response', {
      contentLength: jsonContent.length,
      contentPreview: jsonContent.substring(0, 500),
      contentEnd: jsonContent.length > 500 ? jsonContent.substring(jsonContent.length - 200) : '',
    });

    const repairResult = JSONRepair.repairAndParse(jsonContent);
    if (!repairResult.success) {
      logger.error('❌ Failed to parse mind map JSON after repair', {
        strategies: repairResult.strategies,
        contentPreview: jsonContent.substring(0, 200),
      });
      throw new Error('Failed to parse mind map data');
    }

    let mindMapData: MindMapData = repairResult.data as MindMapData;

    // 🔍 DEBUG: Log repairResult to understand structure
    logger.info('🔍 MindMap repairResult debug', {
      success: repairResult.success,
      strategies: repairResult.strategies,
      hasBranches: !!(repairResult.data as any)?.branches,
      branchesType: typeof (repairResult.data as any)?.branches,
      branchesIsArray: Array.isArray((repairResult.data as any)?.branches),
      branchesLength: Array.isArray((repairResult.data as any)?.branches) ? (repairResult.data as any).branches.length : 'N/A',
      dataKeys: repairResult.data ? Object.keys(repairResult.data).join(', ') : 'N/A',
    });

    // 🛡️ PRODUCTION FIX: Validate parsed data structure before accessing properties
    if (!mindMapData || typeof mindMapData !== 'object') {
      logger.error('❌ Parsed mind map data is not an object', {
        dataType: typeof mindMapData,
        dataPreview: JSON.stringify(mindMapData).substring(0, 200),
      });
      throw new Error('Invalid mind map data structure');
    }

    // 🔥 CRITICAL FIX: Validate branches array
    const alternativeBranchFields = ['nodes', 'topics', 'categories', 'sections'];
    if (!mindMapData.branches || !Array.isArray(mindMapData.branches) || mindMapData.branches.length === 0) {
      logger.warn('⚠️ Mind map branches missing or invalid, checking alternatives', {
        hasBranches: !!mindMapData.branches,
        branchesType: typeof mindMapData.branches,
        branchesLength: Array.isArray(mindMapData.branches) ? mindMapData.branches.length : 0,
      });
      
      // Try alternative field names
      for (const field of alternativeBranchFields) {
        if (Array.isArray((mindMapData as any)[field]) && (mindMapData as any)[field].length > 0) {
          logger.info('✅ Found branches in alternative field', { field, count: (mindMapData as any)[field].length });
          mindMapData.branches = (mindMapData as any)[field];
          break;
        }
      }
      
      // If still empty, throw error
      if (!Array.isArray(mindMapData.branches) || mindMapData.branches.length === 0) {
        logger.error('❌ No valid branches found in mind map data');
        throw new Error('Mind map data must include branches array');
      }
    }

    if (!mindMapData.title) {
      mindMapData.title = `Mind Map: ${centralIdea}`;
    }


    if (!mindMapData.centralIdea) {
      mindMapData.centralIdea = centralIdea;
    }


    logger.info('✅ Mind Map data generated', {
      title: mindMapData.title,
      branchCount: mindMapData.branches.length,
      totalNodes: mindMapData.branches.reduce((sum, b) => sum + (b.children?.length || 0), mindMapData.branches.length),
    });

    return mindMapData;
  } catch (error) {
    logger.error('❌ Mind Map generation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      args,
    });
    throw error;
  }
}
