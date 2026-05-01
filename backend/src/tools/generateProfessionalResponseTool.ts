import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';
import { SearXNGService as SerperService } from '../services/SearXNGService';

/**
 * 🎯 Generate Professional Response Tool
 * 
 * Creates professional TEXT-BASED deliverables like a human consultant.
 * Use this for non-visual outputs: strategies, plans, recommendations, documentation.
 * 
 * NOW WITH AI GENERATION: If content is missing, AI generates it based on context.
 */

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
 * Search for real-world data to enrich professional documents
 */
async function searchForDocumentContext(
  productName: string | undefined,
  topic: string | undefined,
  category: string
): Promise<{ text: string; sources: Array<{ title: string; url: string; snippet: string }> } | null> {
  try {
    const currentYear = new Date().getFullYear();
    const query = `${productName || ''} ${topic || category} market data statistics ${currentYear}`.trim();
    const trackingContext = getTrackingContext();

    const result = await SerperService.searchWithSources(query, { num: 10 }, trackingContext);

    logger.info('✅ Serper search completed for professional document enrichment', {
      query: query.substring(0, 100),
      resultLength: result.text.length,
      sourceCount: result.sources.length,
    });

    return result;
  } catch (error) {
    logger.warn('⚠️ Web search for document context failed, continuing without real data', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return null;
  }
}

export interface ProfessionalResponseArgs {
  title?: string;
  category?: 'strategy' | 'plan' | 'analysis' | 'recommendation' | 'documentation' | 'guidelines' | 'report';
  content?: string;
  sections?: Array<{ heading: string; content: string }>;
  // Flat parallel arrays (Gemini-compatible alternative to nested sections)
  sectionHeadings?: string[];
  sectionContents?: string[];
  actionItems?: string[];
  summary?: string;
  targetAudience?: string;
  keyTakeaways?: string[];
  
  // 🆕 AI Generation context
  productName?: string;
  marketContext?: string;
  coreGoals?: string[];
  topic?: string;
  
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

export interface ProfessionalResponseOutput {
  type: 'text_deliverable';
  category: string;
  title: string;
  content: string;
  sections: Array<{ heading: string; content: string }>;
  actionItems: string[];
  summary: string;
  format: 'markdown';
  sourceReferences?: Array<{ title: string; url: string; snippet: string }>;
  metadata: {
    targetAudience?: string;
    keyTakeaways?: string[];
    generatedAt: string;
    dataSource?: 'hybrid' | 'ai_generated';
  };
}

/**
 * Execute the generate_professional_response tool
 */
export async function executeGenerateProfessionalResponse(
  args: ProfessionalResponseArgs
): Promise<ProfessionalResponseOutput> {
  const startTime = Date.now();
  
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;

  // 🔧 CONTEXT ENRICHMENT: Load project context for professional response
  let docContext: GenericToolContext | null = null;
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
        docContext = ContextBuilder.forTool('generate_professional_response', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for professional response', {
          projectName: docContext?.projectName,
          industry: docContext?.industry,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for professional response', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  // Dynamic title and productName from workflow context
  let title = args.title || args.category || ctx?.taskTitle || 'Professional Document';
  let category = args.category || 'report';
  let content = args.content || '';
  let sections = args.sections || [];
  // Reconstruct sections from flat parallel arrays (Gemini sends these instead of nested objects)
  if (sections.length === 0 && args.sectionHeadings?.length) {
    sections = args.sectionHeadings.map((heading, i) => ({
      heading,
      content: args.sectionContents?.[i] || '',
    }));
    logger.info('🔧 Reconstructed sections from flat arrays', { count: sections.length });
  }
  let actionItems = args.actionItems || [];
  let summary = args.summary || '';
  let keyTakeaways = args.keyTakeaways || [];
  
  // Override productName with context if not provided
  const productName = args.productName || ctx?.projectName;
  const topic = args.topic || ctx?.taskTitle;
  
  // 🤖 AI GENERATION MODE: If no content and we have context, generate it
  // Also force generation if the input contains known placeholders (Agent parroting templates)
  const placeholderPatterns = [
    /\[Channel Name\]/i,
    /\[Tactic Name\]/i,
    /\[Channel Analysis\]/i,
    /\[Insert .*\]/i,
    /Detailed analytical observation/i,
    /A concise overview of the/i,
    /Description of the channel/i,
    /Detailed explanation of the/i,
    /Psychological or behavioral pattern/i,
    /Prioritized, actionable item/i,
    /Immediate concrete action/i,
  ];

  const inputContent = content + sections.map(s => s.content).join(' ');
  const hasPlaceholders = placeholderPatterns.some(p => p.test(inputContent));

  const hasContext = productName || args.marketContext || args.coreGoals || topic;
  const needsGeneration = (!content && sections.length === 0 && hasContext) || (hasPlaceholders && hasContext);
  let dataSource: 'hybrid' | 'ai_generated' = 'ai_generated';
  let sourceReferences: Array<{ title: string; url: string; snippet: string }> = [];

  if (needsGeneration) {
    logger.info('🤖 AI Generation Mode: Generating professional document content', {
      productName: args.productName,
      hasTopic: !!args.topic,
      goalsCount: args.coreGoals?.length || 0,
      reason: hasPlaceholders ? 'placeholders_detected' : 'missing_content',
    });
    
    // If placeholders were detected, we discard the bad input and rely on context
    const aiResult = await generateStrategicContent(args, docContext);
    
    title = aiResult.title || title;
    dataSource = aiResult.dataSource || 'ai_generated';
    // Overwrite content/sections only if AI returned something valid
    if (aiResult.content || (aiResult.sections && aiResult.sections.length > 0)) {
        content = aiResult.content || '';
        sections = aiResult.sections || [];
        actionItems = aiResult.actionItems || [];
        summary = aiResult.summary || '';
        keyTakeaways = aiResult.keyTakeaways || [];
    }
    if (aiResult.sourceReferences) {
      sourceReferences = aiResult.sourceReferences;
    }
  }
  
  // Build content from sections if still empty
  if (!content && sections.length > 0) {
    content = sections.map(s => `## ${s.heading}\n\n${s.content}`).join('\n\n');
  } else if (!content && keyTakeaways.length > 0) {
    content = `## Key Takeaways\n\n${keyTakeaways.map(k => `- ${k}`).join('\n')}`;
  } else if (!content && summary) {
    content = summary;
  } else if (!content) {
    content = 'No detailed content provided.';
  }

  // Build sections from content if sections are empty but content has markdown headers
  if (sections.length === 0 && content && content.includes('##')) {
    const headerRegex = /^##\s+(.+)$/gm;
    const parts = content.split(/^##\s+/m).filter(Boolean);
    const headers = [...content.matchAll(headerRegex)].map(m => m[1].trim());
    if (headers.length >= 2) {
      sections = headers.map((heading, i) => ({
        heading,
        content: (parts[i + 1] || parts[i] || '').replace(/^.+\n/, '').trim(),
      }));
      logger.info('🔧 Built sections from markdown content headers', { sectionCount: sections.length });
    }
  }
  
  // Build summary from content if missing
  if (!summary && content) {
    const firstParagraph = content.split('\n\n')[0];
    summary = firstParagraph.length > 300 
      ? firstParagraph.substring(0, 300) + '...'
      : firstParagraph;
  }
  
  logger.info('📝 Generating professional text response', {
    title,
    category,
    contentLength: content.length,
    sectionsCount: sections.length,
    actionItemsCount: actionItems.length,
    wasAIGenerated: needsGeneration,
  });

  // Build structured output
  const output: ProfessionalResponseOutput = {
    type: 'text_deliverable',
    category,
    title,
    content,
    sections,
    actionItems,
    summary,
    format: 'markdown',
    metadata: {
      targetAudience: args.targetAudience,
      keyTakeaways,
      generatedAt: new Date().toISOString(),
      dataSource,
    },
    sourceReferences,
  };

  const executionTime = Date.now() - startTime;
  
  logger.info('✅ Professional response generated', {
    title,
    category,
    outputType: output.type,
    executionTimeMs: executionTime,
  });

  return output;
}

/**
 * 🤖 Generate Strategic Content with AI
 */
async function generateStrategicContent(args: ProfessionalResponseArgs, projectContext?: GenericToolContext | null): Promise<{
  title?: string;
  content?: string;
  sections?: Array<{ heading: string; content: string }>;
  actionItems?: string[];
  summary?: string;
  keyTakeaways?: string[];
  dataSource?: 'hybrid' | 'ai_generated';
  sourceReferences?: Array<{ title: string; url: string; snippet: string }>;
}> {
  const contextDescription = args.topic ||
    `Strategic Vision for ${args.productName || 'Product'} in context of: ${args.marketContext || 'current market'}. Goals: ${args.coreGoals?.join(', ') || 'growth'}`;

  // 🌐 Web enrichment: search for real-world market data
  const webSearchResult = await searchForDocumentContext(
    args.productName || projectContext?.projectName,
    args.topic || args._workflowContext?.taskTitle,
    args.category || 'report'
  );
  const webData = webSearchResult?.text || null;
  const webSources = webSearchResult?.sources || [];

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Strategic Document`,
    taskDescription: contextDescription,
    workspaceId: args._workflowContext?.workspaceId,
    taskId: args._workflowContext?.taskId,
    systemPrompt: `You are an AI writing assistant. Create a well-structured professional document based on the provided context and research data. Distinguish facts from recommendations.

TASK: Create a comprehensive professional document based on the provided context.

OUTPUT FORMAT (JSON):
{
  "title": "Strategic Vision: [Product Name] 2024-2028",
  "summary": "1-2 sentence executive summary",
  "sections": [
    {
      "heading": "Executive Overview",
      "content": "Detailed paragraph content..."
    },
    {
      "heading": "Market Analysis",
      "content": "Analysis of competitive landscape..."
    },
    {
      "heading": "Strategic Pillars",
      "content": "Key strategic areas of focus..."
    },
    {
      "heading": "Roadmap & Milestones",
      "content": "Year-by-year breakdown..."
    },
    {
      "heading": "Success Metrics",
      "content": "KPIs and measurement criteria..."
    }
  ],
  "actionItems": [
    "Immediate action 1",
    "Immediate action 2",
    "Immediate action 3"
  ],
  "keyTakeaways": [
    "Key insight 1",
    "Key insight 2",
    "Key insight 3"
  ]
}

RULES:
- Be specific and actionable, not generic
- Use real metrics and timelines
- Make it CEO-ready
- MINIMUM 5 sections (aim for 6-7), each with 2+ paragraphs of substantive content
- Include quantitative data points wherever possible (market size, growth %, user counts)
- Provide 5+ specific, actionable items (not vague like "improve the experience")
- Provide 5+ key takeaways with concrete insights
- Target 1500+ words of total content across all sections`,
    userPrompt: `
CONTEXT:
- Product: ${args.productName || projectContext?.projectName || 'Product'}
- Market: ${args.marketContext || projectContext?.industry || 'Technology sector'}
- Goals: ${args.coreGoals?.join(', ') || projectContext?.goals?.primary || 'Growth and market leadership'}
- Topic: ${args.topic || 'Strategic vision and roadmap'}
${projectContext?.targetAudience?.demographics ? `- Target Audience: ${projectContext.targetAudience.demographics}` : ''}
${projectContext?.targetAudience?.painPoints?.length ? `- Pain Points: ${projectContext.targetAudience.painPoints.join('; ')}` : ''}
${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}
${webData ? `
MARKET CONTEXT FROM WEB SEARCH (cite real data, do NOT fabricate statistics):
${webData}

IMPORTANT: Use real data from search results where available. Prefix any estimates not from search results with "[AI Estimate]".
` : ''}
Generate a comprehensive professional document.`,
    priority: 'quality',
    temperature: 0.7,
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const parsed = result.data as any;
    parsed.dataSource = webData ? 'hybrid' : 'ai_generated';
    parsed.sourceReferences = webSources;
    return parsed;
  } catch (error) {
    logger.error('❌ Failed to parse strategic content AI response', { error });
    return {
      title: `Strategic Vision: ${args.productName || 'Product'}`,
      summary: 'Strategic document generation failed. Please try again.',
      content: 'Error generating content.',
      dataSource: 'ai_generated',
    };
  }
}
