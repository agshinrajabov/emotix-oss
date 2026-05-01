import type { LucideIcon } from 'lucide-react';
import type { GACommandAction } from './analytics';
import type { JiraCommandAction } from './jira';

export interface SlashCommand {
  name: string;
  description: string;
  icon: LucideIcon;
  requiresIntegration?: string;
  handler: (context: CommandContext) => Promise<CommandResult | GACommandAction | JiraCommandAction>;
}

export interface CommandContext {
  workspaceId: string;
  sessionId: string;
  args?: string;
}

export interface CommandResult {
  cardType: string;
  cardData: Record<string, unknown>;
}

const COMMANDS = new Map<string, SlashCommand>();

export function registerCommand(command: SlashCommand) {
  COMMANDS.set(command.name, command);
}

export function getCommand(name: string): SlashCommand | undefined {
  return COMMANDS.get(name);
}

export function getAllCommands(): SlashCommand[] {
  return Array.from(COMMANDS.values());
}

export function parseSlashCommand(input: string): { name: string; args: string } | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return null;

  const spaceIndex = trimmed.indexOf(' ');
  if (spaceIndex === -1) {
    return { name: trimmed.slice(1).toLowerCase(), args: '' };
  }

  return {
    name: trimmed.slice(1, spaceIndex).toLowerCase(),
    args: trimmed.slice(spaceIndex + 1).trim(),
  };
}

// Register built-in commands
import { integrationsCommand } from './integrations';
import { googleAnalyticsCommand } from './analytics';
import { jiraCommand } from './jira';
registerCommand(integrationsCommand);
registerCommand(googleAnalyticsCommand);
registerCommand(jiraCommand);

export { COMMANDS };
