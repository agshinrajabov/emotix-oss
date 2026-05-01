import { SquareKanban } from 'lucide-react';
import { integrationsApi } from '@/lib/api/integrations';
import type { SlashCommand, CommandContext, CommandResult } from './index';

export type JiraCommandAction =
  | { action: 'add_jira_tag'; projectKey: string; projectName: string; integrationId: string }
  | { action: 'not_connected' }
  | { action: 'no_project' };

export const jiraCommand: SlashCommand = {
  name: 'jira',
  description: 'Connect Jira project data',
  icon: SquareKanban,
  requiresIntegration: 'jira',
  handler: async (_context: CommandContext): Promise<JiraCommandAction | CommandResult> => {
    try {
      const integrations = await integrationsApi.getAll();
      const jiraIntegration = integrations.find(
        (i) => i.type === 'jira' && i.status === 'active'
      );

      if (!jiraIntegration) {
        return { action: 'not_connected' };
      }

      if (!jiraIntegration.config?.selectedProjectId) {
        return { action: 'no_project' };
      }

      return {
        action: 'add_jira_tag',
        projectKey: jiraIntegration.config.selectedProjectKey || 'JIRA',
        projectName: jiraIntegration.config.selectedProjectName || 'Jira Project',
        integrationId: jiraIntegration.id,
      };
    } catch {
      return { action: 'not_connected' };
    }
  },
};
