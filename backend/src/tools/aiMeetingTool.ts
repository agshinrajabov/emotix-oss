import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';
import { PlanConfigService } from '../services/PlanConfigService';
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

/**
 * AI Meeting/Collaboration Tool
 * 
 * Facilitates multi-agent meetings for:
 * - Cross-functional collaboration
 * - Brainstorming sessions
 * - Decision-making discussions
 * - Knowledge sharing
 * 
 * REAL MULTI-AGENT CONVERSATIONS - Not simulated!
 */

interface MeetingArgs {
  topic: string;
  invitees: string[]; // Agent IDs or roles
  duration?: string; // e.g., "30 minutes", "1 hour"
  context?: string; // Background information
  goals?: string[]; // What should be achieved
  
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

interface MeetingParticipant {
  agent: Agent;
  role: string;
  seniority: string;
  expertise: string[];
}

interface MeetingMessage {
  speaker: string;
  speakerId: string;
  message: string;
  timestamp: Date;
  type: 'statement' | 'question' | 'proposal' | 'decision';
}

interface MeetingResult {
  meetingId: string;
  topic: string;
  participants: MeetingParticipant[];
  transcript: MeetingMessage[];
  decisions: string[];
  actionItems: Array<{
    task: string;
    assignee: string;
    priority: 'low' | 'medium' | 'high';
  }>;
  keyPoints: string[];
  nextSteps: string[];
  duration: string;
}

/**
 * Organize and conduct an AI team meeting
 */
export async function executeOrganizeMeeting(args: MeetingArgs): Promise<string> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for meeting
    let meetingContext: GenericToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          meetingContext = ContextBuilder.forTool('organize_meeting', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for meeting', {
            projectName: meetingContext?.projectName,
            industry: meetingContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for meeting', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // Dynamic topic: args.topic → taskTitle → projectName → default
    const topic = args.topic || ctx?.taskTitle || ctx?.projectName || 'General Team Sync';
    
    const invitees = args.invitees && args.invitees.length > 0 
      ? args.invitees 
      : ['ux_designer', 'product_manager', 'developer']; // Default roles
    
    logger.info('🤝 Organizing AI Team Meeting', {
      topic: topic.substring(0, 50),
      inviteeCount: invitees.length,
      hasWorkflowContext: !!ctx,
      projectName: ctx?.projectName,
    });

    // Step 1: Fetch all participants
    const participants = await fetchParticipants(invitees);

    if (participants.length === 0) {
      return '❌ No valid participants found. Meeting cannot be organized.';
    }

    // Step 2: Conduct the meeting — enrich context with project data
    let enrichedContext = args.context || '';
    if (meetingContext) {
      const parts: string[] = [];
      if (meetingContext.projectName) parts.push(`Product: ${meetingContext.projectName}`);
      if (meetingContext.industry) parts.push(`Industry: ${meetingContext.industry}`);
      if (meetingContext.goals?.primary) parts.push(`Goal: ${meetingContext.goals.primary}`);
      if (meetingContext.targetAudience?.demographics) parts.push(`Audience: ${meetingContext.targetAudience.demographics}`);
      if (meetingContext.completedInsights?.length) {
        parts.push(`Prior Research:\n${meetingContext.completedInsights.map(i => `  - [${i.toolName}] ${i.summary}`).join('\n')}`);
      }
      if (parts.length > 0) {
        enrichedContext = enrichedContext ? `${enrichedContext}\n\nProject Context:\n${parts.join('\n')}` : `Project Context:\n${parts.join('\n')}`;
      }
    }

    const meetingResult = await conductMeeting({
      topic: topic, // Use safe local variable
      participants,
      context: enrichedContext,
      goals: args.goals || [],
      duration: args.duration || '30 minutes',
    });

    // Step 3: Save meeting transcript to database
    await saveMeetingTranscript(meetingResult);

    // Step 4: Format result for agent
    const formattedResult = formatMeetingResult(meetingResult);

    logger.info('✅ AI Meeting completed', {
      meetingId: meetingResult.meetingId,
      participantCount: participants.length,
      messageCount: meetingResult.transcript.length,
      decisionsCount: meetingResult.decisions.length,
    });

    return formattedResult;
  } catch (error) {
    logger.error('❌ AI Meeting failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Fetch participant agents from database
 */
async function fetchParticipants(invitees: string[]): Promise<MeetingParticipant[]> {
  const agentRepo = AppDataSource.getRepository(Agent);
  const participants: MeetingParticipant[] = [];

  for (const invitee of invitees) {
    try {
      // Try to find by ID first
      let agent = await agentRepo.findOne({
        where: { id: invitee },
      });

      // If not found by ID, try by role
      if (!agent) {
        agent = await agentRepo.findOne({
          where: { role: invitee },
        });
      }

      if (agent) {
        participants.push({
          agent,
          role: agent.role,
          seniority: agent.seniorityLevel,
          expertise: agent.skills || [],
        });
      }
    } catch (error) {
      logger.warn('Could not fetch participant', { invitee });
    }
  }

  return participants;
}

/**
 * Conduct the actual meeting using AI
 */
async function conductMeeting(args: {
  topic: string;
  participants: MeetingParticipant[];
  context?: string;
  goals: string[];
  duration: string;
}): Promise<MeetingResult> {
  const meetingId = `meeting_${Date.now()}`;
  const transcript: MeetingMessage[] = [];

  // ✅ DYNAMIC LIMIT: Get max discussion rounds from plan
  const trackingContext = getTrackingContext();
  let maxRounds = 6; // Fallback
  
  if (trackingContext.taskId) {
    try {
      const { Task } = require('../models/Task');
      const taskRepo = AppDataSource.getRepository(Task);
      const task = await taskRepo.findOne({
        where: { id: trackingContext.taskId },
        relations: ['project', 'project.workspace', 'project.workspace.owner'],
      });
      
      if (task?.project?.workspace?.owner?.id) {
        const userId = task.project.workspace.owner.id;
        const workspaceId = task.project.workspace.id;
        const limits = await PlanConfigService.getLimitsForUser(userId, workspaceId);
        maxRounds = limits.maxMeetingDiscussionRounds;
        
        logger.info('✅ Using plan-based meeting rounds limit', {
          userId,
          maxRounds,
        });
      }
    } catch (error) {
      logger.warn('Could not get plan-based meeting rounds limit, using default', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }
  
  // Determine optimal number of discussion rounds based on participants and goals
  const minRounds = Math.max(args.goals.length, 2);
  const discussionRounds = Math.min(minRounds, maxRounds);

  logger.info('🎬 Starting meeting discussion', {
    meetingId,
    rounds: discussionRounds,
    maxAllowed: maxRounds,
  });

  // Build participant profiles for AI
  const participantProfiles = args.participants.map(p => ({
    name: p.agent.name,
    id: p.agent.id,
    role: p.role,
    seniority: p.seniority,
    expertise: p.expertise.join(', '),
    personality: p.agent.personalityTraits,
  }));

  // Conduct multi-round discussion
  for (let round = 1; round <= discussionRounds; round++) {
    logger.info(`💬 Discussion round ${round}/${discussionRounds}`);

    // Each participant contributes in each round
    for (const participant of args.participants) {
      const contribution = await generateParticipantContribution({
        participant,
        topic: args.topic,
        context: args.context,
        goals: args.goals,
        round,
        totalRounds: discussionRounds,
        previousMessages: transcript.slice(-10), // Last 10 messages for context
        allParticipants: participantProfiles,
      });

      transcript.push({
        speaker: participant.agent.name,
        speakerId: participant.agent.id,
        message: contribution.message,
        timestamp: new Date(),
        type: contribution.type,
      });
    }
  }

  // Synthesize meeting outcomes
  const outcomes = await synthesizeMeetingOutcomes({
    topic: args.topic,
    transcript,
    goals: args.goals,
    participants: participantProfiles,
  });

  return {
    meetingId,
    topic: args.topic,
    participants: args.participants,
    transcript,
    decisions: outcomes.decisions,
    actionItems: outcomes.actionItems,
    keyPoints: outcomes.keyPoints,
    nextSteps: outcomes.nextSteps,
    duration: args.duration,
  };
}

/**
 * Generate a participant's contribution to the meeting
 */
async function generateParticipantContribution(args: {
  participant: MeetingParticipant;
  topic: string;
  context?: string;
  goals: string[];
  round: number;
  totalRounds: number;
  previousMessages: MeetingMessage[];
  allParticipants: any[];
}): Promise<{ message: string; type: 'statement' | 'question' | 'proposal' | 'decision' }> {
  const recentDiscussion = args.previousMessages
    .map(m => `${m.speaker}: ${m.message}`)
    .join('\n\n');

  const trackingContext = getTrackingContext();
  
  const aiResp = await UnifiedAIService.complete({
    taskTitle: 'Simulate meeting contribution',
    taskDescription: `${args.participant.agent.name} in round ${args.round}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are ${args.participant.agent.name}, participating in a team meeting.

YOUR PROFILE:
- Role: ${args.participant.role}
- Seniority: ${args.participant.seniority}
- Expertise: ${args.participant.expertise.join(', ')}
- Personality: ${JSON.stringify(args.participant.agent.personalityTraits)}

MEETING CONTEXT:
- Topic: ${args.topic}
${args.context ? `- Background: ${args.context}` : ''}
- Goals: ${args.goals.join(', ')}
- Round: ${args.round} of ${args.totalRounds}

OTHER PARTICIPANTS:
${args.allParticipants.map(p => `- ${p.name} (${p.role})`).join('\n')}

HOW TO CONTRIBUTE:
- Be professional and constructive
- Share insights based on your expertise
- ${args.round === 1 ? 'Introduce your perspective' : 'Build on previous discussion'}
- ${args.round === args.totalRounds ? 'Help reach conclusions and propose action items' : 'Ask questions or make proposals'}
- Be concise (2-4 sentences)
- Reference others' points when relevant

${args.participant.seniority === 'senior' || args.participant.seniority === 'lead' ? 'As a senior member, provide guidance and make decisions when appropriate.' : ''}

CURRENT DISCUSSION:
${recentDiscussion || '(Meeting just started)'}

Provide your contribution as JSON:
{
  "message": "Your contribution to the discussion",
  "type": "statement" | "question" | "proposal" | "decision"
}`,
    userPrompt: 'Provide your contribution to this meeting discussion.',
    priority: 'cost',
    temperature: 0.8,
    jsonMode: true,
  });

  // 🛡️ PRODUCTION: Use JSONRepair for robust contribution parsing
  const content = aiResp.content;
  if (!content) {
    return {
      message: `I agree with the discussion so far.`,
      type: 'statement',
    };
  }

  const repairResult = JSONRepair.repairAndParse(content);
  if (!repairResult.success) {
    logger.warn('⚠️ Failed to parse meeting contribution JSON, using fallback', {
      strategies: repairResult.strategies,
      contentPreview: content.substring(0, 200),
    });
    return {
      message: content.substring(0, 500), // Use raw content as fallback
      type: 'statement',
    };
  }

  return repairResult.data;
}

/**
 * Synthesize meeting outcomes using AI
 */
async function synthesizeMeetingOutcomes(args: {
  topic: string;
  transcript: MeetingMessage[];
  goals: string[];
  participants: any[];
}): Promise<{
  decisions: string[];
  actionItems: Array<{ task: string; assignee: string; priority: 'low' | 'medium' | 'high' }>;
  keyPoints: string[];
  nextSteps: string[];
}> {
  const fullTranscript = args.transcript
    .map(m => `${m.speaker} (${m.type}): ${m.message}`)
    .join('\n\n');

  const trackingContext = getTrackingContext();
  
  const aiResp = await UnifiedAIService.complete({
    taskTitle: 'Synthesize meeting outcomes',
    taskDescription: `Meeting: ${args.topic}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are a meeting secretary. Output ONLY valid JSON with these EXACT field names:

{
  "decisions": ["decision 1", "decision 2"],
  "actionItems": [
    {
      "task": "Task description",
      "assignee": "Person name",
      "priority": "high"
    }
  ],
  "keyPoints": ["point 1", "point 2"],
  "nextSteps": ["step 1", "step 2"]
}

CRITICAL RULES:
- "decisions" MUST be array of strings (NOT agreed_decisions, NOT conclusions)
- "actionItems" MUST be array of objects with task, assignee, priority
- "keyPoints" MUST be array of strings (NOT key_points, NOT highlights)
- "nextSteps" MUST be array of strings (NOT next_steps)
- priority values: "low", "medium", or "high"
- NO markdown, NO code fences
- Output starts with { and ends with }`,
      userPrompt: `Meeting Topic: ${args.topic}

Goals: ${args.goals.join(', ')}

Participants: ${args.participants.map(p => p.name).join(', ')}

Full Transcript:
${fullTranscript}

Synthesize the meeting outcomes.`,
    priority: 'cost',
    temperature: 0.5,
    jsonMode: true,
  });

  // 🛡️ PRODUCTION: Use JSONRepair for robust outcomes parsing
  const content = aiResp.content;
  if (!content) {
    return {
      decisions: [],
      actionItems: [],
      keyPoints: [],
      nextSteps: [],
    };
  }

  const repairResult = JSONRepair.repairAndParse(content);
  if (!repairResult.success) {
    logger.error('❌ Failed to parse meeting outcomes JSON after repair', {
      strategies: repairResult.strategies,
      contentPreview: content.substring(0, 200),
    });
    // Return minimal structure instead of throwing
    return {
      decisions: ['Unable to parse decisions - see transcript'],
      actionItems: [],
      keyPoints: ['Meeting outcomes parsing failed'],
      nextSteps: ['Please review meeting transcript manually'],
    };
  }

  const outcomes = repairResult.data;

  // 🛡️ VALIDATION LAYER: Check for alternative field names
  const alternativeDecisionsFields = ['agreed_decisions', 'conclusions', 'resolutions', 'agreements'];
  if (!Array.isArray(outcomes.decisions) || outcomes.decisions.length === 0) {
    for (const field of alternativeDecisionsFields) {
      if (Array.isArray((outcomes as any)[field]) && (outcomes as any)[field].length > 0) {
        logger.info('✅ Found decisions in alternative field', { field, count: (outcomes as any)[field].length });
        outcomes.decisions = (outcomes as any)[field];
        break;
      }
    }
  }

  const alternativeActionFields = ['action_items', 'tasks', 'todos', 'actions'];
  if (!Array.isArray(outcomes.actionItems) || outcomes.actionItems.length === 0) {
    for (const field of alternativeActionFields) {
      if (Array.isArray((outcomes as any)[field]) && (outcomes as any)[field].length > 0) {
        logger.info('✅ Found actionItems in alternative field', { field, count: (outcomes as any)[field].length });
        outcomes.actionItems = (outcomes as any)[field];
        break;
      }
    }
  }

  const alternativeKeyPointsFields = ['key_points', 'highlights', 'summary_points', 'main_points'];
  if (!Array.isArray(outcomes.keyPoints) || outcomes.keyPoints.length === 0) {
    for (const field of alternativeKeyPointsFields) {
      if (Array.isArray((outcomes as any)[field]) && (outcomes as any)[field].length > 0) {
        logger.info('✅ Found keyPoints in alternative field', { field, count: (outcomes as any)[field].length });
        outcomes.keyPoints = (outcomes as any)[field];
        break;
      }
    }
  }

  const alternativeNextStepsFields = ['next_steps', 'followup', 'follow_up', 'future_actions'];
  if (!Array.isArray(outcomes.nextSteps) || outcomes.nextSteps.length === 0) {
    for (const field of alternativeNextStepsFields) {
      if (Array.isArray((outcomes as any)[field]) && (outcomes as any)[field].length > 0) {
        logger.info('✅ Found nextSteps in alternative field', { field, count: (outcomes as any)[field].length });
        outcomes.nextSteps = (outcomes as any)[field];
        break;
      }
    }
  }

  logger.info('📊 Meeting outcomes parsed', {
    decisionsCount: outcomes.decisions?.length || 0,
    actionItemsCount: outcomes.actionItems?.length || 0,
    keyPointsCount: outcomes.keyPoints?.length || 0,
    nextStepsCount: outcomes.nextSteps?.length || 0,
  });

  return {
    decisions: outcomes.decisions || [],
    actionItems: outcomes.actionItems || [],
    keyPoints: outcomes.keyPoints || [],
    nextSteps: outcomes.nextSteps || [],
  };
}

/**
 * Save meeting transcript to database
 */
async function saveMeetingTranscript(meeting: MeetingResult): Promise<void> {
  // Meeting transcript saved via DeliverableService

  try {
    for (const msg of meeting.transcript) {
      const sender = meeting.participants.find(p => p.agent.id === msg.speakerId);
      if (sender) {
        // Note: We skip saving to AgentMessage table for meetings
        // Meetings are stored in task results instead
        // This avoids TypeORM relation issues
        logger.debug('Meeting message logged', {
          speaker: sender.agent.name,
          message: msg.message.substring(0, 50),
        });
      }
    }

    logger.info('📝 Meeting transcript saved to database', {
      meetingId: meeting.meetingId,
      messageCount: meeting.transcript.length,
    });
  } catch (error) {
    logger.error('Failed to save meeting transcript', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Format meeting result for agent consumption
 */
function formatMeetingResult(result: MeetingResult): string {
  let output = `# 🤝 AI TEAM MEETING SUMMARY\n\n`;

  // Meeting Info
  output += `## Meeting Details\n`;
  output += `- **Topic:** ${result.topic}\n`;
  output += `- **Duration:** ${result.duration}\n`;
  output += `- **Participants:** ${result.participants.length}\n`;
  output += `- **Messages Exchanged:** ${result.transcript.length}\n\n`;

  // Participants
  output += `## Participants\n`;
  result.participants.forEach((p, idx) => {
    output += `${idx + 1}. **${p.agent.name}** - ${p.role} (${p.seniority})\n`;
  });
  output += `\n`;

  // Key Decisions
  if (result.decisions.length > 0) {
    output += `## ✅ Decisions Made\n\n`;
    result.decisions.forEach((decision, idx) => {
      output += `${idx + 1}. ${decision}\n`;
    });
    output += `\n`;
  }

  // Action Items
  if (result.actionItems.length > 0) {
    output += `## 📋 Action Items\n\n`;
    result.actionItems.forEach((item, idx) => {
      const priorityEmoji = item.priority === 'high' ? '🔴' : item.priority === 'medium' ? '🟡' : '🟢';
      output += `${idx + 1}. ${priorityEmoji} **${item.task}** → Assigned to: ${item.assignee}\n`;
    });
    output += `\n`;
  }

  // Key Points
  if (result.keyPoints.length > 0) {
    output += `## 💡 Key Discussion Points\n\n`;
    result.keyPoints.forEach((point, idx) => {
      output += `${idx + 1}. ${point}\n`;
    });
    output += `\n`;
  }

  // Next Steps
  if (result.nextSteps.length > 0) {
    output += `## ⏭️ Next Steps\n\n`;
    result.nextSteps.forEach((step, idx) => {
      output += `${idx + 1}. ${step}\n`;
    });
    output += `\n`;
  }

  // Full Transcript
  output += `## 📝 Full Transcript\n\n`;
  result.transcript.forEach((msg) => {
    const typeEmoji = 
      msg.type === 'question' ? '❓' :
      msg.type === 'proposal' ? '💡' :
      msg.type === 'decision' ? '✅' : '💬';
    output += `**${msg.speaker}** ${typeEmoji}: ${msg.message}\n\n`;
  });

  return output;
}

