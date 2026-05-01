import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { executeCreateIA as executeCreateIADeterministic } from './iaTool';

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
 * SVG Visual Tools
 * 
 * Generates professional UX deliverables in SVG format:
 * - Customer Journey Maps
 * - User Flow Diagrams
 * - Mind Maps
 * - Information Architecture
 * 
 * NO HARDCODED TEMPLATES - AI generates contextual, custom visualizations
 */

// ============================================================================
// CUSTOMER JOURNEY MAP
// ============================================================================

interface JourneyMapArgs {
  persona: string;
  stages: string[];
  touchpoints: Record<string, string[]>;
  emotions: Record<string, number>; // -5 to +5 scale
  painPoints?: string[];
  opportunities?: string[];
  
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

export async function executeCreateJourneyMap(args: JourneyMapArgs): Promise<string> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    const persona = args.persona || ctx?.projectName || 'General User';
    
    logger.info('🗺️ Creating Customer Journey Map', {
      persona: persona.substring(0, 30),
      stageCount: args.stages.length,
      hasWorkflowContext: !!ctx,
    });

    const trackingContext = getTrackingContext();
    
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate journey map SVG',
      taskDescription: `Journey for: ${persona}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are an expert UX designer specializing in customer journey mapping.

Create a professional, comprehensive Customer Journey Map in SVG format.

REQUIREMENTS:
1. SVG must be valid and render-ready (viewBox, proper dimensions)
2. Include all journey stages horizontally
3. Draw emotional curve (line chart) showing user sentiment
4. Show touchpoints at each stage
5. Highlight pain points (red markers)
6. Show opportunities (green markers)
7. Use professional UX design aesthetics
8. Include legend
9. Responsive design (viewBox: 0 0 1200 800)

STYLE GUIDELINES:
- Use a clean, modern design
- Color palette: Blues (#3b82f6) for stages, Red (#ef4444) for pain points, Green (#10b981) for opportunities
- Typography: Use system fonts (Arial, sans-serif)
- Icons: Use simple geometric shapes for touchpoints
- Spacing: Adequate white space, not cramped

OUTPUT: Complete SVG code (no explanation, just the SVG)`,
      userPrompt: `Create a Customer Journey Map:

Persona: ${args.persona}

Stages: ${args.stages.join(' → ')}

Touchpoints:
${Object.entries(args.touchpoints)
  .map(([stage, points]) => {
    // Ensure points is an array
    const pointsArray = Array.isArray(points) ? points : [String(points)];
    return `- ${stage}: ${pointsArray.join(', ')}`;
  })
  .join('\n')}

Emotions (scale -5 to +5):
${Object.entries(args.emotions)
  .map(([stage, emotion]) => `- ${stage}: ${emotion}`)
  .join('\n')}

${args.painPoints && args.painPoints.length > 0 ? `\nPain Points:\n${args.painPoints.map(p => `- ${p}`).join('\n')}` : ''}

${args.opportunities && args.opportunities.length > 0 ? `\nOpportunities:\n${args.opportunities.map(o => `- ${o}`).join('\n')}` : ''}

Generate a professional SVG journey map.`,
      priority: 'quality',
      temperature: 0.7,
    });

    const svgContent = aiResp.content;
    if (!svgContent) {
      throw new Error('Failed to generate journey map');
    }

    // Clean SVG (remove markdown code blocks if any)
    const cleanSVG = svgContent
      .replace(/```svg\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();

    logger.info('✅ Customer Journey Map created', {
      svgLength: cleanSVG.length,
    });

    // Return formatted result
    return `# 🗺️ CUSTOMER JOURNEY MAP CREATED

## Journey Details
- **Persona:** ${args.persona}
- **Stages:** ${args.stages.length}
- **Touchpoints:** ${Object.values(args.touchpoints).flatMap(points => Array.isArray(points) ? points : [points]).length}
- **Pain Points:** ${args.painPoints?.length || 0}
- **Opportunities:** ${args.opportunities?.length || 0}

## SVG Generated
The journey map has been created as an SVG file. You can view it in the Deliverables section.

## Emotional Journey
${Object.entries(args.emotions)
  .map(([stage, emotion]) => {
    const sentiment = emotion >= 3 ? '😊 Positive' : emotion <= -3 ? '😞 Negative' : '😐 Neutral';
    return `- **${stage}:** ${emotion} (${sentiment})`;
  })
  .join('\n')}

${args.painPoints && args.painPoints.length > 0 
  ? `\n## Key Pain Points\n${args.painPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
  : ''}

${args.opportunities && args.opportunities.length > 0
  ? `\n## Opportunities\n${args.opportunities.map((o, i) => `${i + 1}. ${o}`).join('\n')}`
  : ''}

---
**SVG Content:**
\`\`\`svg
${cleanSVG}
\`\`\`
`;
  } catch (error) {
    logger.error('❌ Journey Map creation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

// ============================================================================
// USER FLOW DIAGRAM
// ============================================================================

interface UserFlowArgs {
  flowName: string;
  steps: Array<{
    id: string;
    label: string;
    type: 'start' | 'action' | 'decision' | 'end';
  }>;
  connections: Array<{
    from: string;
    to: string;
    label?: string;
  }>;
  decisions?: Array<{
    stepId: string;
    options: string[];
  }>;
  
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

export async function executeCreateUserFlow(args: UserFlowArgs): Promise<string> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    const flowName = args.flowName || ctx?.taskTitle || ctx?.projectName || 'User Flow';
    
    logger.info('📊 Creating User Flow Diagram', {
      flowName: flowName,
      stepCount: args.steps.length,
      hasWorkflowContext: !!ctx,
    });

    const trackingContext = getTrackingContext();
    
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate user flow SVG',
      taskDescription: `Flow: ${args.flowName}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are an expert UX designer specializing in user flow diagrams.

Create a professional User Flow Diagram in SVG format.

REQUIREMENTS:
1. Valid SVG with proper viewBox (0 0 1400 1000)
2. Different shapes for different node types:
   - Start/End: Rounded rectangles (green for start, red for end)
   - Action: Rectangles (blue)
   - Decision: Diamonds (yellow)
3. Clear arrows showing flow direction
4. Decision labels on branches
5. Professional spacing and layout
6. Clean, modern design

LAYOUT:
- Top-to-bottom flow preferred
- Adequate spacing between nodes (80-100px)
- Center-align where possible
- Use curved arrows for better aesthetics

STYLE:
- Colors: Start (#10b981), Action (#3b82f6), Decision (#f59e0b), End (#ef4444)
- Stroke: 2px, #374151
- Font: 14px Arial, sans-serif
- Arrow heads: Filled triangles

OUTPUT: Complete SVG code only`,
      userPrompt: `Create a User Flow Diagram:

Flow Name: ${args.flowName}

Steps:
${args.steps.map((step, i) => `${i + 1}. [${step.type.toUpperCase()}] ${step.id}: ${step.label}`).join('\n')}

Connections:
${args.connections.map(conn => `${conn.from} → ${conn.to}${conn.label ? ` (${conn.label})` : ''}`).join('\n')}

${args.decisions && args.decisions.length > 0
  ? `\nDecision Points:\n${args.decisions.map(d => `${d.stepId}: ${d.options.join(' or ')}`).join('\n')}`
  : ''}

Generate a professional SVG user flow diagram.`,
      priority: 'quality',
      temperature: 0.7,
    });

    const svgContent = aiResp.content;
    if (!svgContent) {
      throw new Error('Failed to generate user flow');
    }

    const cleanSVG = svgContent
      .replace(/```svg\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();

    logger.info('✅ User Flow created', {
      svgLength: cleanSVG.length,
    });

    return `# 📊 USER FLOW DIAGRAM CREATED

## Flow Details
- **Flow Name:** ${args.flowName}
- **Total Steps:** ${args.steps.length}
- **Connections:** ${args.connections.length}
- **Decision Points:** ${args.decisions?.length || 0}

## Flow Structure
${args.steps.map((step, i) => {
  const icon = step.type === 'start' ? '🟢' : step.type === 'end' ? '🔴' : step.type === 'decision' ? '🟡' : '🔵';
  return `${i + 1}. ${icon} **${step.label}** (${step.type})`;
}).join('\n')}

## Navigation Paths
${args.connections.map(conn => `- ${conn.from} → ${conn.to}${conn.label ? ` \`${conn.label}\`` : ''}`).join('\n')}

---
**SVG Content:**
\`\`\`svg
${cleanSVG}
\`\`\`
`;
  } catch (error) {
    logger.error('❌ User Flow creation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

// ============================================================================
// MIND MAP
// ============================================================================

interface MindMapArgs {
  centralTopic: string;
  branches: Array<{
    label: string;
    subitems?: string[];
  }>;
  theme?: 'light' | 'dark' | 'colorful';
  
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

export async function executeCreateMindMap(args: MindMapArgs): Promise<string> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    const centralTopic = args.centralTopic || ctx?.taskTitle || ctx?.projectName || 'Product Research';
    
    logger.info('🧠 Creating Mind Map', {
      topic: centralTopic.substring(0, 30),
      branchCount: args.branches.length,
      hasWorkflowContext: !!ctx,
    });

    const trackingContext = getTrackingContext();
    
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Generate mind map SVG',
      taskDescription: `Mind map for: ${args.centralTopic}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are an expert at creating mind maps for brainstorming and information organization.

Create a professional Mind Map in SVG format.

REQUIREMENTS:
1. Central node in the middle with the main topic
2. Primary branches radiating outward
3. Sub-branches for subitems
4. Curved connecting lines
5. Different colors for each primary branch
6. Clean, organized layout
7. ViewBox: 0 0 1200 900

STYLE:
- Central node: Large circle/rectangle, prominent
- Primary branches: Medium-sized nodes, colorful
- Sub-branches: Smaller nodes
- Lines: Curved bezier paths
- Fonts: 16px for central, 14px for primary, 12px for sub
- Theme: ${args.theme || 'colorful'}

OUTPUT: Complete SVG code only`,
      userPrompt: `Create a Mind Map:

Central Topic: ${args.centralTopic}

Branches:
${args.branches.map((branch, i) => {
  let text = `${i + 1}. ${branch.label}`;
  if (branch.subitems && branch.subitems.length > 0) {
    text += `\n   Sub-items: ${branch.subitems.join(', ')}`;
  }
  return text;
}).join('\n')}

Theme: ${args.theme || 'colorful'}

Generate a professional SVG mind map.`,
      priority: 'quality',
      temperature: 0.7,
    });

    const svgContent = aiResp.content;
    if (!svgContent) {
      throw new Error('Failed to generate mind map');
    }

    const cleanSVG = svgContent
      .replace(/```svg\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();

    logger.info('✅ Mind Map created', {
      svgLength: cleanSVG.length,
    });

    return `# 🧠 MIND MAP CREATED

## Topic: ${args.centralTopic}

## Structure
- **Primary Branches:** ${args.branches.length}
- **Total Sub-items:** ${args.branches.reduce((acc, b) => acc + (b.subitems?.length || 0), 0)}
- **Theme:** ${args.theme || 'colorful'}

## Branches Overview
${args.branches.map((branch, i) => {
  let text = `${i + 1}. **${branch.label}**`;
  if (branch.subitems && branch.subitems.length > 0) {
    text += `\n   - ${branch.subitems.join('\n   - ')}`;
  }
  return text;
}).join('\n')}

---
**SVG Content:**
\`\`\`svg
${cleanSVG}
\`\`\`
`;
  } catch (error) {
    logger.error('❌ Mind Map creation failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

// ============================================================================
// INFORMATION ARCHITECTURE
// ============================================================================

interface IAArgs {
  projectName: string;
  sections: Array<{
    name: string;
    subsections: string[];  // Required by OpenAI strict mode schema - can be empty array []
  }>;
  relationships?: Array<{
    from: string;
    to: string;
    type: 'parent' | 'related' | 'links_to';
  }>;
  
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

export async function executeCreateIA(args: IAArgs): Promise<string> {
  // ✅ Use deterministic layout engine instead of AI
  logger.info('🏗️ Creating IA with deterministic layout (redirecting to iaTool)', {
    project: args.projectName.substring(0, 30),
    sectionCount: args.sections.length,
  });
  
  return executeCreateIADeterministic(args);
}

