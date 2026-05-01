/**
 * Customer Journey Map Tool - JSON Data Generator
 *
 * This tool uses AI to generate structured JSON data for customer journey maps.
 * The data is then rendered using our professional toolkit templates.
 *
 * NEW APPROACH:
 * - AI generates comprehensive JSON data (NOT SVG)
 * - Our toolkit renders the professional visualization
 * - Consistent, high-quality output every time
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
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
import { CustomerJourneyMapData } from '../toolkit/types';

interface JourneyMapArgs {
  persona: string;
  scenario: string;
  stages?: string[];
  goals?: string[];
  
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

export async function executeCreateJourneyMap(args: JourneyMapArgs): Promise<CustomerJourneyMapData> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for journey-aware generation
    let journeyContext: GenericToolContext | null = null;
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
          journeyContext = ContextBuilder.forTool('create_journey_map', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for journey map', {
            projectName: journeyContext?.projectName,
            industry: journeyContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for journey map', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🛡️ PRODUCTION: Debug incoming args
    logger.info('🗺️ Journey Map Tool - Received args', {
      argsType: typeof args,
      argsKeys: args ? Object.keys(args) : [],
      personaType: typeof args?.persona,
      scenarioType: typeof args?.scenario,
      rawArgs: JSON.stringify(args).substring(0, 200),
      hasWorkflowContext: !!ctx,
    });
    
    // Dynamic persona and scenario from workflow context — use project details for specificity
    const projectName = ctx?.projectName || journeyContext?.projectName || 'the product';
    const industry = journeyContext?.industry || '';
    const demographics = journeyContext?.targetAudience?.demographics || '';
    const persona = args.persona || (demographics
      ? `A ${demographics} user of ${projectName}`
      : projectName !== 'the product'
        ? `A target user of ${projectName}${industry ? ` in the ${industry} industry` : ''}`
        : 'General User');
    const scenario = args.scenario || ctx?.taskTitle || ctx?.taskDescription || `End-to-end experience using ${projectName}`;
    
    logger.info('🗺️ Generating Customer Journey Map data', {
      persona: typeof persona === 'string' ? persona.substring(0, 50) : String(persona).substring(0, 50),
      scenario: typeof scenario === 'string' ? scenario.substring(0, 50) : String(scenario).substring(0, 50),
      projectName: ctx?.projectName,
    });

    const trackingContext = getTrackingContext();

    // 📊 Emit progress: Starting journey map generation
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'generating_journey_map',
          message: 'AI is mapping the customer journey with stages, emotions, and touchpoints...',
          percentage: 30,
          toolName: 'create_journey_map',
        },
      });
    }

    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate journey map',
      taskDescription: `Journey map for: ${(scenario || 'user journey').substring(0, 50)}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are a UX researcher. Generate a compact, data-focused customer journey map. Stages presented as compact data cards, not narrative sections. Each field should be brief and scannable.

═══════════════════════════════════════
JOURNEY MAP REQUIREMENTS
═══════════════════════════════════════

📋 PERSONA:
- Full name, age, specific occupation
- 2-3 specific, measurable goals
- 1-sentence background context

📖 STAGES (5-6 stages, each as a DATA CARD):

1. **Stage Name & Duration**
   - How long this stage takes (minutes/hours/days)

2. **actions**: optional, 1-line summary per stage (max 10 words)

3. **thoughts**: optional, 1-line internal monologue (max 10 words)

4. **Emotions**
   - emotionName: "Excited", "Frustrated", "Confused", "Relieved", "Anxious"
   - emotionScore: -2 to +2 (use the full range!)
   - emotionTrigger: What caused this feeling (1 short phrase)

5. **touchpoints**: short bullet list (3-5 words each)

6. **quote**: 1 short realistic sentence

7. **painPoints**: short bullet list (5-10 words each)

8. **opportunities**: short bullet list (5-10 words each)

OUTPUT FORMAT (JSON):
{
  "title": "Customer Journey Map: [Scenario Title]",
  "persona": {
    "name": "Full Name",
    "age": 34,
    "occupation": "Specific Job Title at Company Type",
    "background": "1 sentence context",
    "goals": ["Specific goal 1", "Specific goal 2", "Specific goal 3"]
  },
  "stages": [
    {
      "name": "Stage Name",
      "duration": "15 minutes" or "2 days",
      "description": "Brief 1-line stage summary",
      "touchpoints": ["Mobile app", "Push notification"],
      "actions": ["Searches for pricing info"],
      "thoughts": ["Is this worth the cost?"],
      "emotionName": "Frustrated",
      "emotionScore": -1,
      "emotionTrigger": "Pricing page too complex",
      "painPoints": ["No clear plan comparison visible"],
      "opportunities": ["Add side-by-side plan table"],
      "quote": "Why can't I just see the prices?"
    }
  ],
  "summary": "1-2 sentence journey summary highlighting key moments",
  "criticalMoments": ["Stage where they might abandon", "Stage with highest drop-off risk"],
  "quickWins": ["Easy improvement 1", "Quick fix 2"]
}

CRITICAL RULES:
- Keep every bullet item SHORT and scannable
- emotionScore uses FULL RANGE: -2, -1, 0, 1, 2
- Include TIMING for each stage
- touchpoints: 3-5 words each
- painPoints and opportunities: 5-10 words each
- actions and thoughts: max 10 words each, 1 line per stage
- quote: 1 short realistic sentence per stage
- Do NOT write narrative paragraphs — use compact labeled data only`,
      userPrompt: `Create a compact, data-focused customer journey map for:

Persona: ${persona}
Scenario: ${scenario}
${args.stages ? `Suggested Stages: ${args.stages.join(', ')}` : ''}
${args.goals ? `Goals: ${args.goals.join(', ')}` : ''}
Product: ${projectName}
${industry ? `Industry: ${industry}` : ''}
${demographics ? `Target Demographics: ${demographics}` : ''}
${journeyContext?.targetAudience?.painPoints?.length ? `Known Pain Points: ${journeyContext.targetAudience.painPoints.join('; ')}` : ''}
${journeyContext?.goals?.primary ? `Product Goal: ${journeyContext.goals.primary}` : ''}
${journeyContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(journeyContext.completedInsights) : ''}

CRITICAL: This journey MUST be specific to "${projectName}". Every stage, touchpoint, and pain point must reference the actual product features, screens, or interactions. Do NOT generate generic stages like "Awareness → Consideration → Decision" — instead describe the specific journey through THIS product (e.g., "Downloads the app → Completes onboarding → Creates first project → Invites team").

Keep all fields brief and scannable. No narrative paragraphs — compact data cards only.`,
      priority: 'quality', // 🚀 ENHANCED: Use quality for richer journeys
      temperature: 0.85,
      jsonMode: true,
    });

    const response = { choices: [{ message: { content: aiResp.content } }] };

    // 🛡️ PRODUCTION: Use JSONRepair for robust journey map parsing
    const jsonContent = response.choices[0]?.message?.content;
    if (!jsonContent) {
      throw new Error('Failed to generate journey map data');
    }

    // 🔍 DEBUG: Log raw DeepSeek response for debugging
    logger.info('🔍 Journey Map raw response', {
      contentLength: jsonContent.length,
      contentPreview: jsonContent.substring(0, 500),
      contentEnd: jsonContent.length > 500 ? jsonContent.substring(jsonContent.length - 200) : '',
    });

    const repairResult = JSONRepair.repairAndParse(jsonContent);
    if (!repairResult.success) {
      logger.error('❌ Failed to parse journey map JSON after repair', {
        strategies: repairResult.strategies,
        contentPreview: jsonContent.substring(0, 200),
      });
      throw new Error('Failed to parse journey map data');
    }

    let journeyData: CustomerJourneyMapData = repairResult.data as CustomerJourneyMapData;

    // 🔍 DEBUG: Log repairResult to understand structure
    logger.info('🔍 JourneyMap repairResult debug', {
      success: repairResult.success,
      strategies: repairResult.strategies,
      hasStages: !!(repairResult.data as any)?.stages,
      stagesType: typeof (repairResult.data as any)?.stages,
      stagesIsArray: Array.isArray((repairResult.data as any)?.stages),
      stagesLength: Array.isArray((repairResult.data as any)?.stages) ? (repairResult.data as any).stages.length : 'N/A',
      hasPersona: !!(repairResult.data as any)?.persona,
      personaType: typeof (repairResult.data as any)?.persona,
      dataKeys: repairResult.data ? Object.keys(repairResult.data).join(', ') : 'N/A',
    });

    // 🛡️ PRODUCTION FIX: Validate parsed data structure before accessing properties
    if (!journeyData || typeof journeyData !== 'object') {
      logger.error('❌ Parsed journey map data is not an object', {
        dataType: typeof journeyData,
        dataPreview: JSON.stringify(journeyData).substring(0, 200),
      });
      throw new Error('Invalid journey map data structure');
    }

    // 🔥 CRITICAL FIX: Check for alternative field names
    const alternativePersonaFields = ['user', 'profile', 'customer'];
    if (!journeyData.persona || typeof journeyData.persona !== 'object') {
      logger.warn('⚠️ Journey map persona missing, checking alternatives', {
        hasPersona: !!journeyData.persona,
        personaType: typeof journeyData.persona,
      });
      
      // Try alternative field names
      for (const field of alternativePersonaFields) {
        if ((journeyData as any)[field] && typeof (journeyData as any)[field] === 'object') {
          logger.info('✅ Found persona in alternative field', { field });
          journeyData.persona = (journeyData as any)[field];
          break;
        }
      }
      
      // If still missing, create default
      if (!journeyData.persona || typeof journeyData.persona !== 'object') {
        journeyData.persona = {
          name: args.persona || 'User',
          goals: args.goals || [],
        };
      }
    }

    if (!journeyData.persona.name) {
      journeyData.persona.name = args.persona || 'User';
    }

    // 🔥 CRITICAL FIX: Validate stages array
    const alternativeStagesFields = ['journey', 'steps', 'phases'];
    if (!journeyData.stages || !Array.isArray(journeyData.stages) || journeyData.stages.length === 0) {
      logger.warn('⚠️ Journey map stages missing or invalid, checking alternatives', {
        hasStages: !!journeyData.stages,
        stagesType: typeof journeyData.stages,
        stagesLength: Array.isArray(journeyData.stages) ? journeyData.stages.length : 0,
      });
      
      // Try alternative field names
      for (const field of alternativeStagesFields) {
        if (Array.isArray((journeyData as any)[field]) && (journeyData as any)[field].length > 0) {
          logger.info('✅ Found stages in alternative field', { field, count: (journeyData as any)[field].length });
          journeyData.stages = (journeyData as any)[field];
          break;
        }
      }
      
      // If still empty, throw error as journey map without stages is useless
      if (!Array.isArray(journeyData.stages) || journeyData.stages.length === 0) {
        logger.error('❌ No valid stages found in journey map data');
        throw new Error('Journey map data must include stages array');
      }
    }

    if (!journeyData.title) {
      journeyData.title = `Customer Journey Map: ${args.scenario}`;
    }

    logger.info('✅ Customer Journey Map data generated', {
      personaName: journeyData.persona.name,
      stageCount: journeyData.stages.length,
      totalTouchpoints: journeyData.stages.reduce((sum, s) => sum + (s.touchpoints?.length || 0), 0),
    });

    // 📊 Emit progress: Journey map complete
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'journey_map_complete',
          message: `Journey map created with ${journeyData.stages.length} stages for ${journeyData.persona.name}`,
          percentage: 100,
          toolName: 'create_journey_map',
        },
      });
    }

    return journeyData;
  } catch (error) {
    logger.error('❌ Journey Map generation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      args,
    });
    throw error;
  }
}
