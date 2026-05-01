import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 📊 BUSINESS MODEL CANVAS TOOL
 * AI-powered, fully dynamic BMC generation
 */

interface BMCBlock {
  items: string[];
  highlight?: string;
}

interface BusinessModelCanvasArgs {
  // 🤖 AI Generation mode
  topic?: string;
  
  title?: string;
  description?: string;
  keyPartners?: BMCBlock;
  keyActivities?: BMCBlock;
  keyResources?: BMCBlock;
  valuePropositions?: BMCBlock;
  customerRelationships?: BMCBlock;
  channels?: BMCBlock;
  customerSegments?: BMCBlock;
  costStructure?: BMCBlock;
  revenueStreams?: BMCBlock;
  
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

// Color scheme
const COLORS = {
  partners: '#8B5CF6',
  activities: '#EC4899',
  resources: '#F59E0B',
  value: '#10B981',
  relationships: '#3B82F6',
  channels: '#6366F1',
  segments: '#EF4444',
  costs: '#6B7280',
  revenue: '#059669',
  background: '#FFFFFF',
  border: '#E5E7EB',
  text: '#1F2937',
  headerBg: '#F9FAFB',
};

/**
 * 🎯 Create Business Model Canvas (Main Entry Point)
 */
export async function executeCreateBMC(args: BusinessModelCanvasArgs): Promise<string | { svg: string; data: Record<string, any> }> {
  try {
    let bmcData: BusinessModelCanvasArgs = args;
    const topic = args.topic;
    const wctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for BMC
    let bmcContext: GenericToolContext | null = null;
    if (wctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: wctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          bmcContext = ContextBuilder.forTool('create_business_model_canvas', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for BMC', {
            projectName: bmcContext?.projectName,
            industry: bmcContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for BMC', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🤖 AI GENERATION MODE
    const needsGeneration = topic || !args.valuePropositions?.items?.length;
    
    if (needsGeneration) {
      // 🎯 Use workflow context for dynamic topic if no explicit topic provided
      let contextTopic = topic;
      if (!contextTopic) {
        const wc = args._workflowContext;
        if (wc?.taskTitle) {
          contextTopic = wc.taskTitle;
          logger.info('🎯 Using task title as topic from workflow context', { taskTitle: wc.taskTitle });
        } else if (args.title) {
          contextTopic = args.title;
        } else {
          contextTopic = 'Innovative Startup';
        }
      }
      
      logger.info('🤖 AI Generation Mode: Creating fully dynamic BMC', { 
        topic: contextTopic,
        hasWorkflowContext: !!args._workflowContext,
      });
      
      bmcData = await generateBMCWithAI(contextTopic, args, bmcContext);
    }
    
    // 🛡️ Fallback for missing required fields
    if (!bmcData.valuePropositions?.items?.length) {
      bmcData.valuePropositions = { items: ['Value Proposition 1'] };
    }
    if (!bmcData.customerSegments?.items?.length) {
      bmcData.customerSegments = { items: ['Target Customer'] };
    }
    if (!bmcData.revenueStreams?.items?.length) {
      bmcData.revenueStreams = { items: ['Revenue Stream'] };
    }
    
    // Ensure all blocks exist
    bmcData.keyPartners = bmcData.keyPartners || { items: [] };
    bmcData.keyActivities = bmcData.keyActivities || { items: [] };
    bmcData.keyResources = bmcData.keyResources || { items: [] };
    bmcData.customerRelationships = bmcData.customerRelationships || { items: [] };
    bmcData.channels = bmcData.channels || { items: [] };
    bmcData.costStructure = bmcData.costStructure || { items: [] };
    
    bmcData.title = bmcData.title || topic || 'Business Model Canvas';
    
    logger.info('📊 Creating Business Model Canvas', { title: bmcData.title });

    // Generate SVG
    const svg = generateBMCSVG(bmcData as Required<BusinessModelCanvasArgs>);

    logger.info('✅ Business Model Canvas created successfully', {
      svgLength: svg.length,
      wasAIGenerated: needsGeneration,
    });

    // Return dual-format: SVG + structured data for chat pipeline
    return {
      svg,
      data: {
        title: bmcData.title!,
        keyPartners: bmcData.keyPartners!.items,
        keyActivities: bmcData.keyActivities!.items,
        keyResources: bmcData.keyResources!.items,
        valuePropositions: bmcData.valuePropositions!.items,
        customerRelationships: bmcData.customerRelationships!.items,
        channels: bmcData.channels!.items,
        customerSegments: bmcData.customerSegments!.items,
        costStructure: bmcData.costStructure!.items,
        revenueStreams: bmcData.revenueStreams!.items,
      },
    };
  } catch (error) {
    logger.error('Failed to create Business Model Canvas', {
      error: error instanceof Error ? error.message : 'Unknown error',
      title: args.title || args.topic,
    });
    throw error;
  }
}

/**
 * 🤖 Generate BMC with AI
 */
async function generateBMCWithAI(topic: string, context: BusinessModelCanvasArgs, projectContext?: GenericToolContext | null): Promise<BusinessModelCanvasArgs> {
  logger.info('🎤 DYNAMIC BMC: AI generating business model canvas', { topic });
  
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Business Model Canvas`,
    taskDescription: `Create BMC for: ${topic}`,
    workspaceId: context._workflowContext?.workspaceId,
    taskId: context._workflowContext?.taskId,
    systemPrompt: `You are a Business Strategy Consultant expert in the Business Model Canvas framework.

TASK: Create a COMPLETE Business Model Canvas based on the given topic/company.
Generate realistic, specific content for ALL 9 BMC building blocks.

OUTPUT FORMAT (JSON):
{
  "title": "Company/Product Name",
  "description": "Brief business description",
  "keyPartners": { "items": ["Partner 1", "Partner 2", "Partner 3"] },
  "keyActivities": { "items": ["Activity 1", "Activity 2", "Activity 3"] },
  "keyResources": { "items": ["Resource 1", "Resource 2", "Resource 3"] },
  "valuePropositions": { "items": ["Value Prop 1", "Value Prop 2", "Value Prop 3"] },
  "customerRelationships": { "items": ["Relationship type 1", "Relationship type 2"] },
  "channels": { "items": ["Channel 1", "Channel 2", "Channel 3"] },
  "customerSegments": { "items": ["Segment 1", "Segment 2", "Segment 3"] },
  "costStructure": { "items": ["Cost 1", "Cost 2", "Cost 3"] },
  "revenueStreams": { "items": ["Revenue 1", "Revenue 2", "Revenue 3"] }
}

QUALITY GUIDELINES:
1. Be SPECIFIC - no generic placeholders
2. 3-5 items per block is ideal
3. **CRITICAL: Keep each item SHORT - maximum 35 characters**
4. Value Propositions should be customer-benefit focused
5. Revenue Streams should be realistic for the business type
6. Key Partners should be strategic (not obvious suppliers)
7. Channels should cover discovery, purchase, and delivery
8. Customer Segments should be specific personas or industries
9. Use concise language - abbreviate if needed`,
    userPrompt: `Topic: ${topic}
${projectContext?.industry ? `Industry: ${projectContext.industry}` : ''}
${projectContext?.goals?.primary ? `Product Goal: ${projectContext.goals.primary}` : ''}
${projectContext?.targetAudience?.demographics ? `Target Customers: ${projectContext.targetAudience.demographics}` : ''}
${projectContext?.targetAudience?.painPoints?.length ? `Pain Points: ${projectContext.targetAudience.painPoints.join('; ')}` : ''}
${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}

Create a detailed Business Model Canvas with specific, realistic content for all 9 blocks.`,
    priority: 'quality',
    temperature: 0.7,
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const data = result.data as any;
    
    logger.info('✅ Dynamic BMC generated', {
      title: data.title,
      hasValueProps: data.valuePropositions?.items?.length > 0,
    });
    
    return {
      ...context,
      ...data,
    };
  } catch (error) {
    logger.error('❌ Failed to parse BMC AI response', { error });
    return {
      ...context,
      title: topic,
      valuePropositions: { items: ['Core value proposition'] },
      customerSegments: { items: ['Target customers'] },
      revenueStreams: { items: ['Primary revenue stream'] },
    };
  }
}

/**
 * 🎨 Generate BMC SVG
 */
function generateBMCSVG(args: BusinessModelCanvasArgs): string {
  const width = 1200;
  const height = 800;
  
  // Grid layout (percentages converted to pixels)
  const topHeight = height * 0.55;
  const bottomHeight = height * 0.25;
  const headerHeight = 50;
  const padding = 10;
  
  // Columns for top section
  const col1 = width * 0.18;  // Partners
  const col2 = width * 0.18;  // Activities + Resources
  const col3 = width * 0.28;  // Value Props (wider)
  const col4 = width * 0.18;  // Relationships + Channels
  const col5 = width * 0.18;  // Segments

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="max-width: 100%; height: auto;">
  <defs>
    <style>
      .bmc-title { font-family: 'Inter', -apple-system, sans-serif; font-size: 24px; font-weight: 700; fill: ${COLORS.text}; }
      .bmc-subtitle { font-family: 'Inter', sans-serif; font-size: 14px; fill: #6B7280; }
      .block-header { font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
      .block-item { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${COLORS.text}; }
      .block-bullet { font-family: 'Inter', sans-serif; font-size: 11px; fill: #9CA3AF; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="${COLORS.background}"/>
  
  <!-- Title Area -->
  <text x="${width / 2}" y="35" class="bmc-title" text-anchor="middle">${escapeXml(args.title || 'Business Model Canvas')}</text>
  ${args.description ? `<text x="${width / 2}" y="55" class="bmc-subtitle" text-anchor="middle">${escapeXml(args.description)}</text>` : ''}

  <!-- Main Grid (starts at y=70) -->
  <g transform="translate(0, 70)">
    
    <!-- Column 1: Key Partners (full height of top section) -->
    ${renderBlock(0, 0, col1, topHeight, 'Key Partners', COLORS.partners, args.keyPartners?.items || [])}
    
    <!-- Column 2: Key Activities (top half) + Key Resources (bottom half) -->
    ${renderBlock(col1, 0, col2, topHeight / 2, 'Key Activities', COLORS.activities, args.keyActivities?.items || [])}
    ${renderBlock(col1, topHeight / 2, col2, topHeight / 2, 'Key Resources', COLORS.resources, args.keyResources?.items || [])}
    
    <!-- Column 3: Value Propositions (center, full height) -->
    ${renderBlock(col1 + col2, 0, col3, topHeight, 'Value Propositions', COLORS.value, args.valuePropositions?.items || [])}
    
    <!-- Column 4: Customer Relationships (top half) + Channels (bottom half) -->
    ${renderBlock(col1 + col2 + col3, 0, col4, topHeight / 2, 'Customer Relationships', COLORS.relationships, args.customerRelationships?.items || [])}
    ${renderBlock(col1 + col2 + col3, topHeight / 2, col4, topHeight / 2, 'Channels', COLORS.channels, args.channels?.items || [])}
    
    <!-- Column 5: Customer Segments (full height of top section) -->
    ${renderBlock(col1 + col2 + col3 + col4, 0, col5, topHeight, 'Customer Segments', COLORS.segments, args.customerSegments?.items || [])}
    
    <!-- Bottom Row: Cost Structure (left) + Revenue Streams (right) -->
    ${renderBlock(0, topHeight, width / 2, bottomHeight, 'Cost Structure', COLORS.costs, args.costStructure?.items || [])}
    ${renderBlock(width / 2, topHeight, width / 2, bottomHeight, 'Revenue Streams', COLORS.revenue, args.revenueStreams?.items || [])}
    
  </g>
</svg>`;
}

/**
 * 🎨 Render Individual Block
 */
function renderBlock(
  x: number, 
  y: number, 
  w: number, 
  h: number, 
  title: string, 
  color: string, 
  items: string[]
): string {
  const headerHeight = 30;
  const itemHeight = 16;
  const padding = 10;
  const maxItems = Math.floor((h - headerHeight - padding * 2) / itemHeight);
  const displayItems = items.slice(0, maxItems);
  
  return `
    <!-- ${title} Block -->
    <g transform="translate(${x}, ${y})">
      <!-- Block Border -->
      <rect x="1" y="1" width="${w - 2}" height="${h - 2}" 
            fill="${COLORS.background}" stroke="${COLORS.border}" stroke-width="1" rx="4"/>
      
      <!-- Header -->
      <rect x="2" y="2" width="${w - 4}" height="${headerHeight}" 
            fill="${color}15" rx="3"/>
      <circle cx="${padding + 6}" cy="${headerHeight / 2 + 2}" r="4" fill="${color}"/>
      <text x="${padding + 18}" y="${headerHeight / 2 + 6}" class="block-header" fill="${color}">
        ${escapeXml(title)}
      </text>
      
      <!-- Items -->
      ${displayItems.map((item, i) => `
        <text x="${padding + 4}" y="${headerHeight + padding + (i + 1) * itemHeight}" class="block-bullet">•</text>
        <text x="${padding + 14}" y="${headerHeight + padding + (i + 1) * itemHeight}" class="block-item">
          ${escapeXml(truncateText(item, Math.floor((w - padding * 2 - 20) / 5.5)))}
        </text>
      `).join('')}
      
      ${items.length > maxItems ? `
        <text x="${padding + 14}" y="${h - padding}" class="block-item" fill="#9CA3AF">
          +${items.length - maxItems} more...
        </text>
      ` : ''}
    </g>`;
}

/**
 * 📝 Text Utilities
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
