import { BarChart3 } from 'lucide-react';
import { integrationsApi } from '@/lib/api/integrations';
import type { SlashCommand, CommandContext } from './index';

export type GACommandAction =
  | { action: 'add_ga_tag'; propertyId: string; propertyName: string; integrationId: string }
  | { action: 'show_auth'; workspaceId: string }
  | { action: 'show_property_selector'; properties: Array<{ propertyId: string; propertyName: string }>; integrationId: string };

export const googleAnalyticsCommand: SlashCommand = {
  name: 'googleanalytics',
  description: 'View Google Analytics data',
  icon: BarChart3,
  requiresIntegration: 'google_analytics',
  handler: async (context: CommandContext): Promise<GACommandAction> => {
    try {
      const data = await integrationsApi.getAnalyticsSummary(
        context.workspaceId,
        context.args || '30d',
      );

      // Not connected → show auth flow
      if (!data.connected) {
        return {
          action: 'show_auth',
          workspaceId: context.workspaceId,
        };
      }

      // Connected but no property selected → show property selector
      if (!data.propertySelected && data.availableProperties && data.availableProperties.length > 0) {
        return {
          action: 'show_property_selector',
          properties: data.availableProperties.map((p) => ({
            propertyId: p.id,
            propertyName: p.name,
          })),
          integrationId: data.integrationId || '',
        };
      }

      // Fully connected with property → add GA tag
      return {
        action: 'add_ga_tag',
        propertyId: data.propertyId || '',
        propertyName: data.propertyName || '',
        integrationId: data.integrationId || '',
      };
    } catch {
      return {
        action: 'show_auth',
        workspaceId: context.workspaceId,
      };
    }
  },
};
