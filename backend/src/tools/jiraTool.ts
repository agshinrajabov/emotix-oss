import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { JiraService } from '../services/JiraService';
import { adfToPlainText } from '../utils/adfToText';
import { logger } from '../config/logger';

/**
 * Jira Tool
 *
 * Allows AI agents to search issues and fetch issue details from Jira Cloud.
 * Uses JiraService for secure, authenticated API calls with auto token refresh.
 */

interface JiraToolArgs {
  task?: Task;
  agent?: Agent;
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

interface SearchJiraIssuesArgs extends JiraToolArgs {
  query?: string;
  status?: string;
  type?: string;
  assignee?: string;
  label?: string;
  maxResults?: number;
}

interface GetJiraIssueDetailsArgs extends JiraToolArgs {
  issueKey: string;
}

/**
 * Escape JQL special characters in user-provided values.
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
 * Find the active Jira integration for the current workspace.
 * Returns null with a user-friendly message if not found or not configured.
 */
async function findJiraIntegration(
  workspaceId: string
): Promise<{ integration: Integration; cloudId: string; projectKey: string } | null> {
  const integrationRepo = AppDataSource.getRepository(Integration);

  const integration = await integrationRepo.findOne({
    where: {
      workspace: { id: workspaceId },
      type: 'jira',
      status: 'active',
    },
    relations: ['workspace'],
  });

  if (!integration) {
    return null;
  }

  const cloudId = integration.config?.selectedSiteId;
  const projectKey = integration.config?.selectedProjectKey;

  if (!cloudId || !projectKey) {
    return null;
  }

  return { integration, cloudId, projectKey };
}

/**
 * Execute: Search Jira Issues
 *
 * Finds matching issues in the connected Jira project using JQL filters.
 * Returns a formatted text report suitable for AI agent consumption.
 */
export async function executeSearchJiraIssues(args: SearchJiraIssuesArgs): Promise<string> {
  try {
    logger.info('Agent requesting Jira issue search', {
      agentId: args.agent?.id || args._workflowContext?.agentRole || 'unknown',
      query: args.query,
    });

    const workspaceId = args._workflowContext?.workspaceId
      || args.task?.project?.workspace?.id;

    if (!workspaceId) {
      return `Jira integration not available: unable to determine workspace.

AGENT DECISION: Falling back to other research methods.`;
    }

    const jiraCtx = await findJiraIntegration(workspaceId);

    if (!jiraCtx) {
      return `Jira integration not found or not fully configured for this workspace.

AGENT DECISION: Falling back to other research methods.
RECOMMENDATION: Ask the user to connect Jira in the Integrations page and select a site and project.`;
    }

    const { integration, cloudId, projectKey } = jiraCtx;

    // Build JQL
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

    const result = await JiraService.searchIssues(
      integration,
      cloudId,
      jql,
      'summary,status,issuetype,priority,assignee,description,updated',
      maxResults
    );

    if (!result.issues || result.issues.length === 0) {
      return `No Jira issues found in ${projectKey} matching the search criteria.`;
    }

    // Update sync time
    const integrationRepo = AppDataSource.getRepository(Integration);
    integration.lastSyncedAt = new Date();
    integration.lastError = null;
    await integrationRepo.save(integration);

    // Format results
    let report = `JIRA ISSUE SEARCH RESULTS\nProject: ${projectKey}\nFound: ${result.total} issues`;
    if (result.total > result.issues.length) {
      report += ` (showing first ${result.issues.length})`;
    }
    report += '\n\n';

    for (const issue of result.issues) {
      const f = issue.fields;
      const status = f.status?.name || 'Unknown';
      const issueType = f.issuetype?.name || 'Unknown';
      const priority = f.priority?.name || 'None';
      const summary = f.summary || 'No summary';

      report += `- [${issue.key}] (${status} | ${issueType} | ${priority}) ${summary}\n`;

      const descText = adfToPlainText(f.description);
      if (descText.trim()) {
        report += `  ${truncate(descText.trim(), 100)}\n`;
      }
      report += '\n';
    }

    logger.info('Jira issue search completed', {
      agentId: args.agent?.id || 'unknown',
      issuesFound: result.total,
      issuesReturned: result.issues.length,
    });

    return report.trim();
  } catch (error) {
    logger.error('Failed to search Jira issues for agent', {
      agentId: args.agent?.id || 'unknown',
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return `Failed to search Jira issues: ${
      error instanceof Error ? error.message : 'Unknown error'
    }

AGENT DECISION: Use alternative data collection methods.`;
  }
}

/**
 * Execute: Get Jira Issue Details
 *
 * Fetches full details for a single Jira issue by key.
 * Returns a formatted text report with description and recent comments.
 */
export async function executeGetJiraIssueDetails(args: GetJiraIssueDetailsArgs): Promise<string> {
  try {
    logger.info('Agent requesting Jira issue details', {
      agentId: args.agent?.id || args._workflowContext?.agentRole || 'unknown',
      issueKey: args.issueKey,
    });

    const workspaceId = args._workflowContext?.workspaceId
      || args.task?.project?.workspace?.id;

    if (!workspaceId) {
      return `Jira integration not available: unable to determine workspace.

AGENT DECISION: Falling back to other research methods.`;
    }

    const jiraCtx = await findJiraIntegration(workspaceId);

    if (!jiraCtx) {
      return `Jira integration not found or not fully configured for this workspace.

AGENT DECISION: Falling back to other research methods.
RECOMMENDATION: Ask the user to connect Jira in the Integrations page and select a site and project.`;
    }

    const { integration, cloudId } = jiraCtx;

    const issue = await JiraService.getIssue(
      integration,
      cloudId,
      args.issueKey,
      'summary,status,issuetype,priority,assignee,reporter,labels,description,comment,created,updated'
    );

    // Update sync time
    const integrationRepo = AppDataSource.getRepository(Integration);
    integration.lastSyncedAt = new Date();
    integration.lastError = null;
    await integrationRepo.save(integration);

    const f = issue.fields;
    const descText = adfToPlainText(f.description);
    const labels = f.labels && f.labels.length > 0 ? f.labels.join(', ') : 'None';

    let report = `JIRA ISSUE DETAILS

Issue: ${issue.key}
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

    logger.info('Jira issue details fetched', {
      agentId: args.agent?.id || 'unknown',
      issueKey: args.issueKey,
    });

    return report;
  } catch (error) {
    logger.error('Failed to get Jira issue details for agent', {
      agentId: args.agent?.id || 'unknown',
      issueKey: args.issueKey,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return `Failed to get Jira issue details for ${args.issueKey}: ${
      error instanceof Error ? error.message : 'Unknown error'
    }

AGENT DECISION: Use alternative data collection methods.`;
  }
}
