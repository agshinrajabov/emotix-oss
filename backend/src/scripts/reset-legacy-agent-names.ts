/**
 * Reset Legacy Agent Names
 *
 * One-time migration that renames legacy workspace agents to standardized
 * AI agent names drawn from the AgentNameService 80-name pool.
 *
 * "Legacy workspace" = any workspace where at least one agent's first name
 * is NOT in the approved 80-name pool (i.e., user-defined names like "Agshin").
 *
 * What changes:
 *   - agents.name → renamed to standardized name (e.g., "Kai (SD)")
 *   - user_agent_chats.agentName → denormalized name updated to match
 *
 * What is preserved:
 *   - All session messages, card data, timestamps — NOTHING is deleted
 *   - Agents already on standardized names are skipped (idempotent)
 *
 * Usage:
 *   npx tsx src/scripts/reset-legacy-agent-names.ts [--dry-run]
 *
 * @see specs/025-session-quality-fix/contracts/agent-name-reset.md
 */

import 'dotenv/config';
import { AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';
import { Workspace } from '../models/Workspace';
import { AgentNameService } from '../services/AgentNameService';
import { logger } from '../config/logger';

interface RenameRecord {
  id: string;
  oldName: string;
  newName: string;
  role: string;
}

interface WorkspaceRename {
  workspaceId: string;
  workspaceName: string;
  agents: RenameRecord[];
}

interface ResetReport {
  workspacesScanned: number;
  workspacesAffected: number;
  agentsRenamed: number;
  messagesUpdated: number;
  renames: WorkspaceRename[];
}

const NAME_POOL_SET = new Set<string>(
  // Reflect AgentNameService.NAME_POOL (private) via known values
  [
    'Sofia', 'Elena', 'Amara', 'Nadia', 'Lena', 'Maya', 'Clara', 'Zara',
    'Priya', 'Aisha', 'Luna', 'Ivy', 'Mila', 'Layla', 'Rosa', 'Hana',
    'Aria', 'Yuki', 'Chloe', 'Ines', 'Leila', 'Freya', 'Sana', 'Vera',
    'Dina', 'Elif', 'Kira', 'Nina', 'Tara', 'Noor', 'Jade', 'Esme',
    'Lina', 'Mei', 'Sara', 'Alya', 'Iris', 'Eva', 'Dana', 'Anya',
    'Leo', 'Marco', 'Ethan', 'Omar', 'Nico', 'Kai', 'Ravi', 'Lucas',
    'Mateo', 'Idris', 'Felix', 'Hugo', 'Amir', 'Soren', 'Dante', 'Emil',
    'Theo', 'Arjun', 'Liam', 'Yusuf', 'Ivan', 'Axel', 'Joel', 'Tariq',
    'Finn', 'Samir', 'Leon', 'Kenzo', 'Noah', 'Aran', 'Emir', 'Dario',
    'Adam', 'Rami', 'Zain', 'Erik', 'Alan', 'Riku', 'Ozan', 'Vito',
  ]
);

/**
 * Extract first name from a formatted agent name.
 * "Sofia (PM)" → "Sofia"
 * "Agshin" → "Agshin"
 */
function extractFirstName(name: string): string {
  const match = name.match(/^([^(\s]+)/);
  return match ? match[1].trim() : name.trim();
}

/**
 * Check if an agent name is already standardized (first name in pool).
 */
function isStandardized(name: string): boolean {
  return NAME_POOL_SET.has(extractFirstName(name));
}

async function resetLegacyAgentNames(dryRun = false): Promise<ResetReport> {
  await AppDataSource.initialize();

  const agentRepo = AppDataSource.getRepository(Agent);
  const workspaceRepo = AppDataSource.getRepository(Workspace);

  const report: ResetReport = {
    workspacesScanned: 0,
    workspacesAffected: 0,
    agentsRenamed: 0,
    messagesUpdated: 0,
    renames: [],
  };

  try {
    const workspaces = await workspaceRepo.find();
    report.workspacesScanned = workspaces.length;

    for (const workspace of workspaces) {
      const agents = await agentRepo.find({
        where: { workspace: { id: workspace.id } },
      });

      if (agents.length === 0) continue;

      // Identify legacy agents (first name not in pool)
      const legacyAgents = agents.filter(a => !isStandardized(a.name));
      if (legacyAgents.length === 0) continue;

      report.workspacesAffected++;
      const workspaceRenames: RenameRecord[] = [];

      // Collect first names already in use in this workspace (from standardized agents)
      const usedFirstNames = agents
        .filter(a => isStandardized(a.name))
        .map(a => extractFirstName(a.name));

      // Assign new names to legacy agents
      const newFirstNames = AgentNameService.assignUniqueNames(legacyAgents.length, usedFirstNames);

      for (let i = 0; i < legacyAgents.length; i++) {
        const agent = legacyAgents[i];
        const newFirstName = newFirstNames[i];
        const newName = AgentNameService.formatAgentName(newFirstName, agent.role ?? 'Advisor');
        const oldName = agent.name;

        workspaceRenames.push({ id: agent.id, oldName, newName, role: agent.role ?? 'unknown' });

        if (!dryRun) {
          // Update agents.name
          await agentRepo.update(agent.id, { name: newName });

          // Update denormalized user_agent_chats.agentName (column may not exist in all envs)
          try {
            const result = await AppDataSource.query(
              `UPDATE user_agent_chats SET "agentName" = $1 WHERE "agentId" = $2`,
              [newName, agent.id]
            );
            report.messagesUpdated += result[1] ?? 0;
          } catch {
            // Column doesn't exist in this DB — skip silently
          }
        }

        report.agentsRenamed++;
      }

      report.renames.push({
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        agents: workspaceRenames,
      });
    }

    if (dryRun) {
      logger.info('🔍 DRY RUN complete — no changes written', report);
    } else {
      logger.info('✅ Agent name reset complete', {
        workspacesAffected: report.workspacesAffected,
        agentsRenamed: report.agentsRenamed,
        messagesUpdated: report.messagesUpdated,
      });
    }

    return report;
  } finally {
    await AppDataSource.destroy();
  }
}

// CLI entry point
const isDryRun = process.argv.includes('--dry-run');
resetLegacyAgentNames(isDryRun)
  .then(report => {
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  })
  .catch(err => {
    console.error('Reset failed:', err);
    process.exit(1);
  });
