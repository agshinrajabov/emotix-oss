import { z } from 'zod';
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';


/**
 * Tool for creating tables/lists/spreadsheets
 * Handles requests like "create a spreadsheet", "compile a list", "make a table"
 * 
 * 🚀 AI GENERATION MODE: When topic is provided but rows are empty, 
 *    AI will generate realistic, human-centered table data.
 */

const createTableArgsSchema = z.object({
  title: z.string().describe('Title of the table/list'),
  topic: z.string().optional().describe('Topic to research/generate data about (for AI generation mode)'),
  headers: z.array(z.string()).optional().describe('Column headers - if empty, AI will suggest appropriate headers'),
  rows: z.array(z.array(z.string())).optional().describe('Table rows - if empty, AI will generate data'),
  format: z.enum(['table', 'list', 'checklist']).default('table').describe('Output format'),
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext: z.object({
    taskId: z.string().optional(),
    taskTitle: z.string().optional(),
    taskDescription: z.string().optional(),
    projectId: z.string().optional(),
    projectName: z.string().optional(),
    workspaceId: z.string().optional(),
    workspaceName: z.string().optional(),
    agentRole: z.string().optional(),
  }).optional(),
});

type CreateTableArgs = z.infer<typeof createTableArgsSchema>;

/**
 * Execute the table creation - with optional AI generation
 */
export async function executeCreateTable(args: CreateTableArgs): Promise<any> {
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;

  // 🔧 CONTEXT ENRICHMENT: Load project context for table generation
  let tableContext: GenericToolContext | null = null;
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
        tableContext = ContextBuilder.forTool('create_table', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for table', {
          projectName: tableContext?.projectName,
          industry: tableContext?.industry,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for table', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  // Dynamic title and topic from workflow context
  const title = args.title || ctx?.taskTitle || ctx?.projectName;
  const topic = args.topic || ctx?.taskTitle || ctx?.taskDescription;
  const format = args.format || 'table';
  let { headers = [], rows = [] } = args;
  
  logger.info('📊 Creating table/list', {
    title,
    topic,
    hasHeaders: headers.length > 0,
    hasRows: rows.length > 0,
    format,
    hasWorkflowContext: !!ctx,
  });

  // 🤖 AI GENERATION MODE: If topic provided but no data, generate with AI
  if (topic && (rows.length === 0 || headers.length === 0)) {
    logger.info('🤖 AI Generation Mode: Generating table data from topic', { topic, title });
    
    const aiResult = await generateTableWithAI(title || 'Data Table', topic, headers, format, tableContext, ctx);
    headers = aiResult.headers;
    rows = aiResult.rows;
  }

  // Validate we have data
  if (!headers || headers.length === 0) {
    return {
      error: true,
      message: '❌ No headers provided. Either provide headers/rows or a topic for AI generation.',
    };
  }

  if (!rows || rows.length === 0) {
    return {
      error: true,
      message: '❌ No rows provided. Either provide headers/rows or a topic for AI generation.',
    };
  }

  // Validate row length matches header count
  const headerCount = headers.length;
  const invalidRows = rows.filter(row => row.length !== headerCount);
  
  if (invalidRows.length > 0) {
    // Auto-fix by padding/trimming rows
    rows = rows.map(row => {
      if (row.length < headerCount) {
        return [...row, ...Array(headerCount - row.length).fill('')];
      }
      return row.slice(0, headerCount);
    });
  }

  let markdown = '';

  if (format === 'table') {
    markdown += `# ${title}\n\n`;
    markdown += `| ${headers.join(' | ')} |\n`;
    markdown += `| ${headers.map(() => '---').join(' | ')} |\n`;
    
    for (const row of rows) {
      markdown += `| ${row.join(' | ')} |\n`;
    }
  } else if (format === 'list') {
    markdown += `# ${title}\n\n`;
    
    rows.forEach((row, index) => {
      markdown += `${index + 1}. **${row[0]}**\n`;
      for (let i = 1; i < row.length; i++) {
        markdown += `   - ${headers[i]}: ${row[i]}\n`;
      }
      markdown += '\n';
    });
  } else if (format === 'checklist') {
    markdown += `# ${title}\n\n`;
    
    rows.forEach(row => {
      markdown += `- [ ] **${row[0]}**\n`;
      for (let i = 1; i < row.length; i++) {
        markdown += `  - ${headers[i]}: ${row[i]}\n`;
      }
      markdown += '\n';
    });
  }

  logger.info('✅ Table/list created successfully', {
    title,
    format,
    rowCount: rows.length,
    aiGenerated: !!(topic && args.rows?.length === 0),
  });

  return {
    type: 'table',
    title,
    headers,
    rows,
    format,
    markdown,
    aiGenerated: !!(topic && args.rows?.length === 0),
  };
}

/**
 * 🤖 AI-powered table data generation
 */
async function generateTableWithAI(
  title: string,
  topic: string,
  suggestedHeaders: string[] = [],
  format: string,
  projectContext?: GenericToolContext | null,
  workflowContext?: { workspaceId?: string; taskId?: string }
): Promise<{ headers: string[], rows: string[][] }> {
  
  const headerHint = suggestedHeaders.length > 0 
    ? `Use these columns: ${suggestedHeaders.join(', ')}`
    : 'Suggest 4-6 appropriate columns based on the topic';

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate table data: ${title}`,
    taskDescription: topic,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are a professional data analyst creating realistic, well-researched table data.

TASK: Generate a structured table about "${topic}"

REQUIREMENTS:
1. Create 5-8 rows of realistic, accurate data
2. ${headerHint}
3. Use real company names, realistic numbers, actual features
4. Make data human-centered and actionable
5. Include variety and contrast in the data
6. For pricing, use actual market rates
7. For ratings, use realistic scores (3.5-4.9 range)

FORMAT: Return ONLY valid JSON:
{
  "headers": ["Column1", "Column2", "Column3", "Column4"],
  "rows": [
    ["Value1", "Value2", "Value3", "Value4"],
    ["Value1", "Value2", "Value3", "Value4"]
  ]
}

EXAMPLES OF GOOD DATA:
- Competitor analysis: Real companies, actual websites, real features, market pricing
- Feature comparison: Specific features, realistic ratings, honest assessments
- Research findings: Specific insights, supporting data, actionable recommendations`,
    userPrompt: `Generate table data for: "${title}"

Topic/Context: ${topic}
Format: ${format}
${projectContext?.projectName ? `Product: ${projectContext.projectName}` : ''}
${projectContext?.industry ? `Industry: ${projectContext.industry}` : ''}
${projectContext?.goals?.primary ? `Goal: ${projectContext.goals.primary}` : ''}
${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}

Return only JSON with headers and rows arrays.`,
    priority: 'quality',
    temperature: 0.7,
    maxTokens: 2000,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const parsed = result.data as { headers?: string[], rows?: string[][] };
    
    if (!parsed.headers || !parsed.rows) {
      throw new Error('Invalid AI response structure');
    }

    logger.info('✅ AI generated table data', {
      headers: parsed.headers,
      rowCount: parsed.rows.length,
    });

    return {
      headers: parsed.headers,
      rows: parsed.rows,
    };

  } catch (error) {
    logger.error('❌ Failed to parse AI table response', { error });
    
    // Fallback: return empty structure
    return {
      headers: suggestedHeaders.length > 0 ? suggestedHeaders : ['Item', 'Description', 'Value'],
      rows: [['No data', 'AI generation failed', 'Please try again']],
    };
  }
}


/**
 * Tool definition for OpenAI SDK
 */
export const createTableTool = {
  type: 'function' as const,
  function: {
    name: 'create_table',
    description: `Create a table, list, or spreadsheet with structured data.

USE THIS WHEN:
- Task asks to "create a spreadsheet"
- Task asks to "compile a list"
- Task asks to "make a table"
- You need to present structured data in rows and columns

EXAMPLES:
- Competitor list with names, websites, and descriptions
- Feature comparison table
- Research findings organized in rows
- Checklist of items to track

IMPORTANT:
- Each row must have the same number of columns as headers
- Data should be strings (convert other types to strings)
- Use format='table' for side-by-side comparison
- Use format='list' for detailed item descriptions
- Use format='checklist' for items to track/complete`,
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Title of the table/list (e.g., "Top 10 Competitors in AI Design Tools")',
        },
        headers: {
          type: 'array',
          items: { type: 'string' },
          description: 'Column headers (e.g., ["Company Name", "Website", "Key Features", "Pricing"])',
        },
        rows: {
          type: 'array',
          items: {
            type: 'array',
            items: { type: 'string' },
          },
          description: 'Table rows, each row is an array matching the header count',
        },
        format: {
          type: 'string',
          enum: ['table', 'list', 'checklist'],
          description: 'Output format: table (default), list (detailed), or checklist (trackable)',
          default: 'table',
        },
      },
      required: ['title', 'headers', 'rows', 'format'],
      additionalProperties: false,
    },
    strict: true,
  },
};

