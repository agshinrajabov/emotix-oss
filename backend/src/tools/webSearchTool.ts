import { z } from 'zod';
import { DeliverableContent } from './types'; // Assuming types.ts defines DeliverableContent
import { logger } from '../config/logger';

interface WebSearchParams {
  query: string;
  max_results?: number;
  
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

export async function executeWebSearch(args: WebSearchParams): Promise<DeliverableContent> {
  try {
    logger.warn('web_search hosted tool can only be executed inside the OpenAI Agent runtime. Returning helper message instead.', {
      query: args.query,
      max_results: args.max_results,
    });

    return {
      type: 'error',
      content: `web_search is a hosted tool and must be invoked by an agent run. Please call it from within the agent workflow using the tool interface. Query attempted: "${args.query}"`,
      metadata: { query: args.query, max_results: args.max_results || 5 },
    };
  } catch (error) {
    logger.error('❌ Failed to execute web_search tool', { query: args.query, error: error instanceof Error ? error.message : 'Unknown error' });
    return {
      type: 'error',
      content: `Failed to perform web search for "${args.query}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      metadata: { query: args.query, error: error instanceof Error ? error.message : 'Unknown error' },
    };
  }
}

export const webSearchToolSchema = z.object({
  query: z.string().describe('The search query for the web search.'),
  max_results: z.number().optional().describe('Maximum number of search results to return (default: 5).'),
});
