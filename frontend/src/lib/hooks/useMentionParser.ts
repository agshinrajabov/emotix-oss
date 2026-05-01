export interface AgentMention {
  agentId: string;
  agentName: string;
}

export interface ProjectRef {
  projectId: string;
  projectName: string;
}

export interface ParsedMentions {
  agents: AgentMention[];
  projects: ProjectRef[];
  cleanText: string;
}

export interface TriggerState {
  active: boolean;
  query: string;
  startPos: number;
}

/**
 * Parse @[AgentName:agentId] and #[ProjectName:projectId] tokens from text
 */
export function parseMentions(text: string): ParsedMentions {
  const agents: AgentMention[] = [];
  const projects: ProjectRef[] = [];

  const agentPattern = /@\[([^\]:]+):([a-f0-9-]{36})\]/g;
  let match: RegExpExecArray | null;

  while ((match = agentPattern.exec(text)) !== null) {
    agents.push({ agentName: match[1], agentId: match[2] });
  }

  const projectPattern = /#\[([^\]:]+):([a-f0-9-]{36})\]/g;
  while ((match = projectPattern.exec(text)) !== null) {
    projects.push({ projectName: match[1], projectId: match[2] });
  }

  const cleanText = text
    .replace(/@\[([^\]:]+):[a-f0-9-]{36}\]/g, '@$1')
    .replace(/#\[([^\]:]+):[a-f0-9-]{36}\]/g, '#$1');

  return { agents, projects, cleanText };
}

/**
 * Detect if the user is currently typing an @mention
 */
export function detectAtTrigger(text: string, cursorPos: number): TriggerState {
  const textBeforeCursor = text.slice(0, cursorPos);
  const lastAt = textBeforeCursor.lastIndexOf('@');
  if (lastAt === -1) return { active: false, query: '', startPos: -1 };

  const textAfterAt = textBeforeCursor.slice(lastAt + 1);
  if (textAfterAt.includes(' ') || textAfterAt.includes('[')) {
    return { active: false, query: '', startPos: -1 };
  }
  if (cursorPos - lastAt > 31) {
    return { active: false, query: '', startPos: -1 };
  }
  return { active: true, query: textAfterAt, startPos: lastAt };
}

/**
 * Detect if the user is currently typing a #project reference
 */
export function detectHashTrigger(text: string, cursorPos: number): TriggerState {
  const textBeforeCursor = text.slice(0, cursorPos);
  const lastHash = textBeforeCursor.lastIndexOf('#');
  if (lastHash === -1) return { active: false, query: '', startPos: -1 };

  const textAfterHash = textBeforeCursor.slice(lastHash + 1);
  if (textAfterHash.includes(' ') || textAfterHash.includes('[')) {
    return { active: false, query: '', startPos: -1 };
  }
  if (cursorPos - lastHash > 31) {
    return { active: false, query: '', startPos: -1 };
  }
  return { active: true, query: textAfterHash, startPos: lastHash };
}

/**
 * Insert an @[AgentName:agentId] token at the @ trigger position
 */
export function insertAgentToken(
  text: string,
  startPos: number,
  cursorPos: number,
  agentName: string,
  agentId: string
): { newText: string; newCursorPos: number } {
  const token = `@[${agentName}:${agentId}] `;
  const newText = text.slice(0, startPos) + token + text.slice(cursorPos);
  return { newText, newCursorPos: startPos + token.length };
}

/**
 * Insert a #[ProjectName:projectId] token at the # trigger position
 */
export function insertProjectToken(
  text: string,
  startPos: number,
  cursorPos: number,
  projectName: string,
  projectId: string
): { newText: string; newCursorPos: number } {
  const token = `#[${projectName}:${projectId}] `;
  const newText = text.slice(0, startPos) + token + text.slice(cursorPos);
  return { newText, newCursorPos: startPos + token.length };
}
