import { BaseIntegrationPlugin } from './IntegrationPlugin';
import { z } from 'zod';
import { JiraService } from '../services/JiraService';
import { adfToPlainText } from '../utils/adfToText';
import { logger } from '../config/logger';

// Local tool helper (same pattern as GoogleAnalyticsPlugin)
function tool<T extends z.ZodType>(config: {
  name: string;
  description: string;
  parameters: T;
  execute: (args: z.infer<T>) => Promise<any>;
}) {
  return {
    type: 'function' as const,
    function: {
      name: config.name,
      description: config.description,
      parameters: zodToJsonSchema(config.parameters),
    },
    execute: config.execute,
  };
}

function zodToJsonSchema(schema: z.ZodType): any {
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape();
    const properties: Record<string, any> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      properties[key] = zodTypeToJsonSchema(value as z.ZodType);
      if (!(value instanceof z.ZodOptional)) required.push(key);
    }
    return { type: 'object', properties, required: required.length > 0 ? required : undefined };
  }
  return { type: 'object', properties: {} };
}

function zodTypeToJsonSchema(zodType: z.ZodType): any {
  if (zodType instanceof z.ZodString) return { type: 'string', description: (zodType._def as any).description };
  if (zodType instanceof z.ZodNumber) return { type: 'number' };
  if (zodType instanceof z.ZodBoolean) return { type: 'boolean' };
  if (zodType instanceof z.ZodArray) return { type: 'array', items: zodTypeToJsonSchema(zodType._def.type) };
  if (zodType instanceof z.ZodEnum) return { type: 'string', enum: zodType._def.values };
  if (zodType instanceof z.ZodOptional) return zodTypeToJsonSchema(zodType._def.innerType);
  if (zodType instanceof z.ZodDefault) { const inner = zodTypeToJsonSchema(zodType._def.innerType); inner.default = zodType._def.defaultValue(); return inner; }
  return { type: 'string' };
}

/**
 * Escape JQL special characters in user-provided values.
 * Prevents JQL injection by escaping quotes and reserved chars.
 */
function escapeJql(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Truncate a string to a maximum length, appending "..." if truncated.
 */
function truncate(text: string, maxLen: number): string {
  if (!text || text.length <= maxLen) return text || '';
  return text.slice(0, maxLen) + '...';
}

/**
 * Jira Integration Plugin
 *
 * Provides read-only tools for AI agents to search issues, view issue details,
 * inspect sprint progress, and list boards from a connected Jira Cloud project.
 */
export class JiraPlugin extends BaseIntegrationPlugin {
  readonly type = 'jira';
  readonly name = 'Jira';
  readonly version = '1.0.0';

  private cloudId?: string;
  private projectKey?: string;

  async initialize(integration: any): Promise<void> {
    await super.initialize(integration);
    this.cloudId = this.getConfig('selectedSiteId');
    this.projectKey = this.getConfig('selectedProjectKey');
  }

  validateConfig(config: Record<string, any>): boolean {
    return !!(config.selectedSiteId && config.selectedProjectId);
  }

  async testConnection(): Promise<boolean> {
    try {
      if (!this.integration || !this.cloudId) {
        return false;
      }
      await JiraService.getProjects(this.integration, this.cloudId);
      logger.info('Jira connection test succeeded', {
        cloudId: this.cloudId,
        projectKey: this.projectKey,
      });
      return true;
    } catch (error) {
      logger.error('Jira connection test failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    }
  }

  getTools() {
    const integration = this.integration;
    const cloudId = this.cloudId;
    const projectKey = this.projectKey;

    return [
      // Tool 1: Search Jira issues (T019)
      tool({
        name: 'search_jira_issues',
        description: 'Search Jira issues in the connected project using filters like status, type, assignee, label, or free-text query',
        parameters: z.object({
          query: z.string().optional().describe('Free-text search query'),
          status: z.string().optional().describe('Filter by status (e.g., "In Progress", "Done", "To Do")'),
          type: z.string().optional().describe('Filter by issue type (e.g., "Story", "Bug", "Task", "Epic")'),
          assignee: z.string().optional().describe('Filter by assignee display name or account ID'),
          label: z.string().optional().describe('Filter by label'),
          maxResults: z.number().default(25).describe('Maximum number of results to return (max 50)'),
        }),
        execute: async (args) => {
          try {
            if (!integration || !cloudId || !projectKey) {
              return {
                success: false,
                error: 'Jira integration is not fully configured. Missing site or project selection.',
              };
            }

            // Build JQL query
            const jqlParts: string[] = [`project = "${escapeJql(projectKey)}"`];

            if (args.query) {
              jqlParts.push(`text ~ "${escapeJql(args.query)}"`);
            }
            if (args.status) {
              jqlParts.push(`status = "${escapeJql(args.status)}"`);
            }
            if (args.type) {
              jqlParts.push(`issuetype = "${escapeJql(args.type)}"`);
            }
            if (args.assignee) {
              jqlParts.push(`assignee = "${escapeJql(args.assignee)}"`);
            }
            if (args.label) {
              jqlParts.push(`labels = "${escapeJql(args.label)}"`);
            }

            const jql = jqlParts.join(' AND ') + ' ORDER BY updated DESC';
            const maxResults = Math.min(args.maxResults || 25, 50);

            logger.info('Searching Jira issues', {
              projectKey,
              jql,
              maxResults,
            });

            const result = await JiraService.searchIssues(
              integration,
              cloudId,
              jql,
              'summary,status,issuetype,priority,assignee,description,updated',
              maxResults
            );

            if (!result.issues || result.issues.length === 0) {
              return {
                success: true,
                data: `No issues found in ${projectKey} matching the search criteria.`,
              };
            }

            // Format results
            let report = `Found ${result.total} issues in ${projectKey}`;
            if (result.total > result.issues.length) {
              report += ` (showing first ${result.issues.length})`;
            }
            report += ':\n\n';

            for (const issue of result.issues) {
              const f = issue.fields;
              const status = f.status?.name || 'Unknown';
              const issueType = f.issuetype?.name || 'Unknown';
              const priority = f.priority?.name || 'None';
              const summary = f.summary || 'No summary';

              report += `- [${issue.key}] (${status} | ${issueType} | ${priority}) ${summary}\n`;

              // Convert ADF description to plain text and show preview
              const descText = adfToPlainText(f.description);
              if (descText.trim()) {
                report += `  ${truncate(descText.trim(), 100)}\n`;
              }
              report += '\n';
            }

            return {
              success: true,
              data: report.trim(),
            };
          } catch (error: any) {
            logger.error('Failed to search Jira issues', {
              error: error.message,
              projectKey,
            });
            return {
              success: false,
              error: `Failed to search Jira issues: ${error.message}`,
            };
          }
        },
      }),

      // Tool 2: Get Jira issue details (T020)
      tool({
        name: 'get_jira_issue_details',
        description: 'Get detailed information about a specific Jira issue by its key (e.g., "PROJ-123")',
        parameters: z.object({
          issueKey: z.string().describe('Issue key (e.g., "PROJ-123")'),
        }),
        execute: async ({ issueKey }) => {
          try {
            if (!integration || !cloudId) {
              return {
                success: false,
                error: 'Jira integration is not fully configured. Missing site selection.',
              };
            }

            logger.info('Fetching Jira issue details', {
              issueKey,
              cloudId,
            });

            const issue = await JiraService.getIssue(
              integration,
              cloudId,
              issueKey,
              'summary,status,issuetype,priority,assignee,reporter,labels,description,comment,created,updated'
            );

            const f = issue.fields;
            const descText = adfToPlainText(f.description);
            const labels = f.labels && f.labels.length > 0 ? f.labels.join(', ') : 'None';

            let report = `Issue: ${issue.key}
Summary: ${f.summary || 'No summary'}
Status: ${f.status?.name || 'Unknown'}
Type: ${f.issuetype?.name || 'Unknown'}
Priority: ${f.priority?.name || 'None'}
Assignee: ${f.assignee?.displayName || 'Unassigned'}
Reporter: ${f.reporter?.displayName || 'Unknown'}
Labels: ${labels}
Created: ${f.created ? f.created.split('T')[0] : 'Unknown'}
Updated: ${f.updated ? f.updated.split('T')[0] : 'Unknown'}`;

            if (descText.trim()) {
              report += `\n\nDescription:\n${truncate(descText.trim(), 500)}`;
            }

            // Format recent comments (last 3)
            const comments = f.comment?.comments || [];
            if (comments.length > 0) {
              report += '\n\nRecent Comments (last 3):';
              const recentComments = comments.slice(-3);
              for (const comment of recentComments) {
                const author = comment.author?.displayName || 'Unknown';
                const date = comment.created ? comment.created.split('T')[0] : 'Unknown';
                const body = truncate(adfToPlainText(comment.body).trim(), 200);
                report += `\n- [${date}] ${author}: ${body}`;
              }
            }

            return {
              success: true,
              data: report,
            };
          } catch (error: any) {
            logger.error('Failed to get Jira issue details', {
              error: error.message,
              issueKey,
            });
            return {
              success: false,
              error: `Failed to get issue details for ${issueKey}: ${error.message}`,
            };
          }
        },
      }),

      // Tool 3: Get current sprint (T023)
      tool({
        name: 'get_current_sprint',
        description: 'Get the current active sprint status including issue distribution by status category',
        parameters: z.object({}),
        execute: async () => {
          try {
            if (!integration || !cloudId || !projectKey) {
              return {
                success: false,
                error: 'Jira integration is not fully configured. Missing site or project selection.',
              };
            }

            logger.info('Fetching current sprint', {
              projectKey,
              cloudId,
            });

            // Get boards for the project
            const boardsResult = await JiraService.getBoards(integration, cloudId, projectKey);

            if (!boardsResult.values || boardsResult.values.length === 0) {
              return {
                success: true,
                data: `No boards found for project ${projectKey}. Sprint tracking requires a Scrum or Kanban board.`,
              };
            }

            const board = boardsResult.values[0];

            // Get active sprints for the first board
            let sprintsResult;
            try {
              sprintsResult = await JiraService.getSprints(integration, cloudId, board.id, 'active');
            } catch (error: any) {
              // Kanban boards don't have sprints
              if (error.message.includes('does not support sprints')) {
                return {
                  success: true,
                  data: `Board "${board.name}" is a ${board.type} board and does not support sprints.`,
                };
              }
              throw error;
            }

            if (!sprintsResult.values || sprintsResult.values.length === 0) {
              return {
                success: true,
                data: `No active sprint found for project ${projectKey}.`,
              };
            }

            const sprint = sprintsResult.values[0];

            // Get sprint issues to count by status
            const sprintIssues = await JiraService.getSprintIssues(integration, cloudId, sprint.id);

            // Count issues by status category
            const statusCounts: Record<string, number> = {};
            let total = 0;
            if (sprintIssues.issues) {
              for (const issue of sprintIssues.issues) {
                const statusName = issue.fields?.status?.name || 'Unknown';
                statusCounts[statusName] = (statusCounts[statusName] || 0) + 1;
                total++;
              }
            }

            // Calculate days remaining
            let daysRemaining = '';
            if (sprint.endDate) {
              const endDate = new Date(sprint.endDate);
              const now = new Date();
              const diffMs = endDate.getTime() - now.getTime();
              const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
              daysRemaining = diffDays > 0
                ? `(${diffDays} days remaining)`
                : diffDays === 0
                  ? '(ends today)'
                  : `(${Math.abs(diffDays)} days overdue)`;
            }

            const startStr = sprint.startDate ? sprint.startDate.split('T')[0] : 'N/A';
            const endStr = sprint.endDate ? sprint.endDate.split('T')[0] : 'N/A';

            let report = `Current Sprint: ${sprint.name}`;
            if (sprint.goal) {
              report += ` — "${sprint.goal}"`;
            }
            report += `\nDates: ${startStr} → ${endStr} ${daysRemaining}`;
            report += '\n\nIssue Distribution:';

            for (const [status, count] of Object.entries(statusCounts).sort((a, b) => b[1] - a[1])) {
              report += `\n- ${status}: ${count}`;
            }
            report += `\n- Total: ${total}`;

            return {
              success: true,
              data: report,
            };
          } catch (error: any) {
            logger.error('Failed to get current sprint', {
              error: error.message,
              projectKey,
            });
            return {
              success: false,
              error: `Failed to get current sprint: ${error.message}`,
            };
          }
        },
      }),

      // Tool 4: Get board overview (T024)
      tool({
        name: 'get_board_overview',
        description: 'Get an overview of all Jira boards in the connected project',
        parameters: z.object({}),
        execute: async () => {
          try {
            if (!integration || !cloudId || !projectKey) {
              return {
                success: false,
                error: 'Jira integration is not fully configured. Missing site or project selection.',
              };
            }

            logger.info('Fetching board overview', {
              projectKey,
              cloudId,
            });

            const boardsResult = await JiraService.getBoards(integration, cloudId, projectKey);

            if (!boardsResult.values || boardsResult.values.length === 0) {
              return {
                success: true,
                data: `No boards found for project ${projectKey}.`,
              };
            }

            let report = `Boards for project ${projectKey}:\n`;

            for (const board of boardsResult.values) {
              const boardType = board.type === 'scrum'
                ? 'Scrum'
                : board.type === 'kanban'
                  ? 'Kanban'
                  : board.type === 'simple'
                    ? 'Simple'
                    : board.type;
              report += `\n- ${board.name} (${boardType})`;
            }

            report += `\n\nTotal: ${boardsResult.values.length} board(s)`;

            return {
              success: true,
              data: report,
            };
          } catch (error: any) {
            logger.error('Failed to get board overview', {
              error: error.message,
              projectKey,
            });
            return {
              success: false,
              error: `Failed to get board overview: ${error.message}`,
            };
          }
        },
      }),
    ];
  }
}
