import { Plug } from 'lucide-react';
import type { SlashCommand } from './index';

export const integrationsCommand: SlashCommand = {
  name: 'integrations',
  description: 'View and manage all integrations',
  icon: Plug,
  handler: async () => {
    // Handled specially in ChatInput — opens the IntegrationModal
    return { action: 'open_integrations' } as any;
  },
};
