import { z } from 'zod';

export const analyticsSummaryQuerySchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace ID'),
  dateRange: z.enum(['7d', '30d', '90d']).optional().default('30d'),
});

export type AnalyticsSummaryQuery = z.infer<typeof analyticsSummaryQuerySchema>;

// ==================== Jira Integration Schemas ====================

/**
 * Schema for selecting a Jira Cloud site after OAuth callback.
 * The user picks which Atlassian site to connect from the accessible sites list.
 */
export const jiraSiteSelectionSchema = z.object({
  siteId: z.string().min(1, 'Site ID is required'),
});

export type JiraSiteSelection = z.infer<typeof jiraSiteSelectionSchema>;

/**
 * Schema for selecting a Jira project to scope the integration.
 */
export const jiraProjectSelectionSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  projectKey: z.string().min(1, 'Project key is required'),
  projectName: z.string().min(1, 'Project name is required'),
});

export type JiraProjectSelection = z.infer<typeof jiraProjectSelectionSchema>;

/**
 * Schema for searching Jira issues. All fields are optional filters
 * that get composed into a JQL query.
 */
export const jiraIssueSearchSchema = z.object({
  query: z.string().optional(),
  status: z.string().optional(),
  type: z.string().optional(),
  assignee: z.string().optional(),
  label: z.string().optional(),
  maxResults: z.number().int().min(1).max(50).default(25),
});

export type JiraIssueSearch = z.infer<typeof jiraIssueSearchSchema>;
