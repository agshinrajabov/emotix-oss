import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 📊 SWOT ANALYSIS TOOL
 * AI-powered, fully dynamic SWOT generation
 */

interface SWOTArgs {
  // 🤖 AI Generation mode
  topic?: string;
  
  title?: string;
  description?: string;
  strengths?: string[];
  weaknesses?: string[];
  opportunities?: string[];
  threats?: string[];
  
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

// Color scheme for SWOT quadrants
const COLORS = {
  strengths: { bg: '#DCFCE7', border: '#22C55E', text: '#166534' },
  weaknesses: { bg: '#FEE2E2', border: '#EF4444', text: '#991B1B' },
  opportunities: { bg: '#DBEAFE', border: '#3B82F6', text: '#1E40AF' },
  threats: { bg: '#FEF3C7', border: '#F59E0B', text: '#92400E' },
  title: '#1F2937',
  subtitle: '#6B7280',
};

/**
 * 🎯 Create SWOT Analysis (Main Entry Point)
 */
export async function executeCreateSWOT(args: SWOTArgs): Promise<string | { svg: string; data: Record<string, any> }> {
  try {
    let swotData: SWOTArgs = args;
    const topic = args.topic;
    
    // 🤖 AI GENERATION MODE
    const hasNoData = !args.strengths?.length && !args.weaknesses?.length && 
                      !args.opportunities?.length && !args.threats?.length;
    
    // 🔧 CONTEXT ENRICHMENT: Load project context for grounded SWOT analysis
    let swotContext: GenericToolContext | null = null;
    if (args._workflowContext?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: args._workflowContext.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          swotContext = ContextBuilder.forTool('create_swot_analysis', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for SWOT', {
            projectName: swotContext?.projectName,
            hasGoals: !!swotContext?.goals?.primary,
            insightCount: swotContext?.completedInsights?.length || 0,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for SWOT', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    if (topic || hasNoData) {
      // 🎯 Use workflow context for dynamic topic if no explicit topic provided
      let contextTopic = topic;
      if (!contextTopic) {
        const wc = args._workflowContext;
        if (wc?.taskTitle) {
          contextTopic = wc.taskTitle;
          logger.info('🎯 Using task title as topic from workflow context', { taskTitle: wc.taskTitle });
        } else if (args.title) {
          contextTopic = args.title;
        } else if (swotContext?.projectName) {
          contextTopic = swotContext.projectName;
        } else {
          contextTopic = 'Business Analysis';
        }
      }

      logger.info('🤖 AI Generation Mode: Creating fully dynamic SWOT', {
        topic: contextTopic,
        hasWorkflowContext: !!args._workflowContext,
        hasProjectContext: !!swotContext,
      });

      swotData = await generateSWOTWithAI(contextTopic, args, swotContext);
    }
    
    // 🛡️ Ensure all arrays exist
    swotData.strengths = swotData.strengths || [];
    swotData.weaknesses = swotData.weaknesses || [];
    swotData.opportunities = swotData.opportunities || [];
    swotData.threats = swotData.threats || [];
    swotData.title = swotData.title || topic || 'SWOT Analysis';
    
    logger.info('📊 Creating SWOT Analysis', {
      title: swotData.title,
      strengths: swotData.strengths.length,
      weaknesses: swotData.weaknesses.length,
      opportunities: swotData.opportunities.length,
      threats: swotData.threats.length,
    });

    // Generate SVG
    const svg = generateSWOTSVG(swotData as Required<SWOTArgs>);

    logger.info('✅ SWOT Analysis created successfully', {
      svgLength: svg.length,
      wasAIGenerated: topic || hasNoData,
    });

    // Return dual-format: SVG + structured data for chat pipeline
    return {
      svg,
      data: {
        title: swotData.title!,
        strengths: swotData.strengths!,
        weaknesses: swotData.weaknesses!,
        opportunities: swotData.opportunities!,
        threats: swotData.threats!,
      },
    };
  } catch (error) {
    logger.error('Failed to create SWOT Analysis', {
      error: error instanceof Error ? error.message : 'Unknown error',
      title: args.title || args.topic,
    });
    throw error;
  }
}

/**
 * 🤖 Generate SWOT with AI
 */
async function generateSWOTWithAI(topic: string, context: SWOTArgs, projectContext?: GenericToolContext | null): Promise<SWOTArgs> {
  logger.info('🎤 DYNAMIC SWOT: AI generating analysis', { topic, hasProjectContext: !!projectContext });

  // 🔧 CONTEXT ENRICHMENT: Build rich context for grounded SWOT
  let projectGuidance = '';
  if (projectContext) {
    const parts: string[] = [];
    if (projectContext.goals?.primary) parts.push(`Primary Goal: ${projectContext.goals.primary}`);
    if (projectContext.targetAudience?.demographics) parts.push(`Target Audience: ${projectContext.targetAudience.demographics}`);
    if (projectContext.targetAudience?.painPoints?.length) parts.push(`User Pain Points: ${projectContext.targetAudience.painPoints.join('; ')}`);
    if (projectContext.industry) parts.push(`Industry: ${projectContext.industry}`);

    // Include insights from prior tools (e.g., competitor analysis findings)
    if (projectContext.completedInsights?.length) {
      const insightSummary = projectContext.completedInsights
        .map(i => `[${i.toolName}] ${i.summary}${i.keyFindings.length > 0 ? ': ' + i.keyFindings.slice(0, 3).join('; ') : ''}`)
        .join('\n');
      parts.push(`Prior Research Insights:\n${insightSummary}`);
    }

    if (parts.length > 0) {
      projectGuidance = `\n\nPROJECT CONTEXT (use this to ground your analysis in real data):\n${parts.join('\n')}`;
    }
  }

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate SWOT Analysis`,
    taskDescription: `Create SWOT for: ${topic}`,
    workspaceId: context._workflowContext?.workspaceId,
    taskId: context._workflowContext?.taskId,
    systemPrompt: `You are a Strategic Business Analyst expert in SWOT Analysis.

TASK: Create a COMPLETE SWOT Analysis based on the given topic/company.
Generate realistic, specific content for all 4 quadrants.
${projectContext?.completedInsights?.length ? '\nIMPORTANT: Ground your analysis in the prior research insights provided. Reference specific findings rather than making generic observations.' : ''}

OUTPUT FORMAT (JSON):
{
  "title": "Company/Topic Name",
  "description": "Brief context",
  "strengths": ["Strength 1 (max 40 chars)", "Strength 2", "Strength 3", "Strength 4"],
  "weaknesses": ["Weakness 1 (max 40 chars)", "Weakness 2", "Weakness 3"],
  "opportunities": ["Opportunity 1 (max 40 chars)", "Opportunity 2", "Opportunity 3"],
  "threats": ["Threat 1 (max 40 chars)", "Threat 2", "Threat 3"]
}

QUALITY GUIDELINES:
1. Be SPECIFIC - no generic placeholders
2. **EXACTLY 4-5 items per quadrant** (for visual balance)
3. **CRITICAL: Keep each item under 40 characters**
4. Strengths: Internal positive factors (what you do well)
5. Weaknesses: Internal negative factors (areas to improve)
6. Opportunities: External positive factors (market trends, growth)
7. Threats: External negative factors (competition, risks)
8. Use concise, impactful language`,
    userPrompt: `Topic: ${topic}${projectGuidance}

Create a detailed SWOT Analysis with specific, realistic content for all 4 quadrants.`,
    priority: 'quality',
    temperature: 0.7,
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const data = result.data as any;
    
    logger.info('✅ Dynamic SWOT generated', {
      title: data.title,
      strengths: data.strengths?.length || 0,
    });
    
    return {
      ...context,
      ...data,
    };
  } catch (error) {
    logger.error('❌ Failed to parse SWOT AI response', { error });
    // 🔧 CONTEXTUAL FALLBACK: Use project data instead of generic placeholders
    const projectName = projectContext?.projectName || topic;
    const goal = projectContext?.goals?.primary;
    return {
      ...context,
      title: projectName,
      strengths: goal ? [`Aligned with: ${goal.substring(0, 35)}`, 'Innovation potential'] : ['Innovation potential', 'Market positioning'],
      weaknesses: projectContext?.targetAudience?.painPoints?.length
        ? [`Address: ${projectContext.targetAudience.painPoints[0].substring(0, 30)}`]
        : ['Resource constraints'],
      opportunities: projectContext?.industry
        ? [`${projectContext.industry} market growth`]
        : ['Market expansion'],
      threats: ['Competitive pressure', 'Market uncertainty'],
    };
  }
}

/**
 * 🎨 Generate SWOT SVG
 */
function generateSWOTSVG(args: SWOTArgs): string {
  const width = 900;
  const height = 700;
  const padding = 30;
  const headerHeight = 60;
  const quadrantWidth = (width - padding * 3) / 2;
  const quadrantHeight = (height - headerHeight - padding * 3) / 2;

  // Quadrant positions
  const quadrants = [
    { key: 'strengths', label: 'Strengths', x: padding, y: headerHeight + padding, items: args.strengths || [] },
    { key: 'weaknesses', label: 'Weaknesses', x: padding * 2 + quadrantWidth, y: headerHeight + padding, items: args.weaknesses || [] },
    { key: 'opportunities', label: 'Opportunities', x: padding, y: headerHeight + padding * 2 + quadrantHeight, items: args.opportunities || [] },
    { key: 'threats', label: 'Threats', x: padding * 2 + quadrantWidth, y: headerHeight + padding * 2 + quadrantHeight, items: args.threats || [] },
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="max-width: 100%; height: auto;">
  <defs>
    <style>
      .swot-title { font-family: 'Inter', -apple-system, sans-serif; font-size: 24px; font-weight: 700; fill: ${COLORS.title}; }
      .swot-subtitle { font-family: 'Inter', sans-serif; font-size: 14px; fill: ${COLORS.subtitle}; }
      .quadrant-label { font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
      .item-text { font-family: 'Inter', sans-serif; font-size: 13px; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  
  <!-- Title -->
  <text x="${width / 2}" y="35" class="swot-title" text-anchor="middle">${escapeXml(args.title || 'SWOT Analysis')}</text>
  ${args.description ? `<text x="${width / 2}" y="55" class="swot-subtitle" text-anchor="middle">${escapeXml(args.description)}</text>` : ''}

  <!-- Quadrants -->
  ${quadrants.map(q => renderQuadrant(q.key as keyof typeof COLORS, q.label, q.x, q.y, quadrantWidth, quadrantHeight, q.items)).join('\n')}

  <!-- Center Labels -->
  <text x="${width / 2}" y="${headerHeight + padding - 5}" class="swot-subtitle" text-anchor="middle" fill="#9CA3AF">INTERNAL</text>
  <text x="${width / 2}" y="${height - 5}" class="swot-subtitle" text-anchor="middle" fill="#9CA3AF">EXTERNAL</text>
  <text x="${padding - 5}" y="${headerHeight + padding + quadrantHeight + padding / 2}" class="swot-subtitle" text-anchor="middle" transform="rotate(-90, ${padding - 5}, ${headerHeight + padding + quadrantHeight + padding / 2})" fill="#22C55E">HELPFUL</text>
  <text x="${width - padding + 5}" y="${headerHeight + padding + quadrantHeight + padding / 2}" class="swot-subtitle" text-anchor="middle" transform="rotate(90, ${width - padding + 5}, ${headerHeight + padding + quadrantHeight + padding / 2})" fill="#EF4444">HARMFUL</text>
</svg>`;
}

/**
 * 🎨 Render Individual Quadrant
 */
function renderQuadrant(
  type: keyof typeof COLORS,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  items: string[]
): string {
  const colors = COLORS[type] as { bg: string; border: string; text: string };
  const headerHeight = 35;
  const itemHeight = 22;
  const maxItems = Math.floor((h - headerHeight - 20) / itemHeight);
  const displayItems = items.slice(0, maxItems);
  
  return `
    <!-- ${label} Quadrant -->
    <g>
      <!-- Background -->
      <rect x="${x}" y="${y}" width="${w}" height="${h}" 
            fill="${colors.bg}" stroke="${colors.border}" stroke-width="2" rx="8"/>
      
      <!-- Header -->
      <text x="${x + w / 2}" y="${y + 25}" class="quadrant-label" text-anchor="middle" fill="${colors.text}">
        ${label.toUpperCase()}
      </text>
      
      <!-- Items -->
      ${displayItems.map((item, i) => `
        <text x="${x + 15}" y="${y + headerHeight + 15 + i * itemHeight}" class="item-text" fill="${colors.text}">
          • ${escapeXml(truncateText(item, 45))}
        </text>
      `).join('')}
      
      ${items.length > maxItems ? `
        <text x="${x + w / 2}" y="${y + h - 10}" class="swot-subtitle" text-anchor="middle">
          +${items.length - maxItems} more...
        </text>
      ` : ''}
    </g>`;
}

/**
 * 📝 Utilities
 */
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
