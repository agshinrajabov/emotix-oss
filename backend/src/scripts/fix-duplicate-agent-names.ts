/**
 * One-time migration: Fix duplicate agent names across all workspaces.
 *
 * Problem: Agents created before AgentNameService all got "Taylor" as their name.
 * This script assigns unique names per workspace using the 80-name pool.
 *
 * Usage:
 *   cd /Users/agshinrajabov/projects/emotix/backend
 *   npx tsx src/scripts/fix-duplicate-agent-names.ts
 *
 * Safe to run multiple times — only renames agents with duplicate first names.
 */

import 'reflect-metadata';
import { AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';
import { AgentNameService } from '../services/AgentNameService';

async function main() {
  await AppDataSource.initialize();
  console.log('✅ Database connected');

  const agentRepo = AppDataSource.getRepository(Agent);

  // Group agents by workspace
  const allAgents = await agentRepo.find({
    relations: ['workspace'],
    order: { createdAt: 'ASC' },
  });

  const workspaceMap = new Map<string, Agent[]>();
  for (const agent of allAgents) {
    const wsId = (agent.workspace as any)?.id ?? 'unknown';
    if (!workspaceMap.has(wsId)) workspaceMap.set(wsId, []);
    workspaceMap.get(wsId)!.push(agent);
  }

  let totalRenamed = 0;

  for (const [wsId, agents] of workspaceMap) {
    // Extract first names
    const firstNames = agents.map(a => AgentNameService.extractFirstName(a.name));

    // Find duplicates: names that appear more than once
    const nameCounts = new Map<string, number>();
    for (const name of firstNames) {
      nameCounts.set(name.toLowerCase(), (nameCounts.get(name.toLowerCase()) ?? 0) + 1);
    }

    const hasDuplicates = [...nameCounts.values()].some(count => count > 1);
    if (!hasDuplicates) {
      console.log(`⏭️  Workspace ${wsId}: No duplicates (${agents.length} agents: ${firstNames.join(', ')})`);
      continue;
    }

    console.log(`\n🔧 Workspace ${wsId}: Found duplicates among ${agents.length} agents`);
    console.log(`   Before: ${agents.map(a => a.name).join(', ')}`);

    // Assign fresh unique names for ALL agents in this workspace (to ensure consistency)
    const newFirstNames = AgentNameService.assignUniqueNames(agents.length);

    for (let i = 0; i < agents.length; i++) {
      const agent = agents[i];
      const newName = AgentNameService.formatAgentName(newFirstNames[i], agent.role);
      const oldName = agent.name;

      if (oldName !== newName) {
        agent.name = newName;
        await agentRepo.save(agent);
        console.log(`   ✅ ${oldName} → ${newName}`);
        totalRenamed++;
      }
    }

    console.log(`   After: ${agents.map(a => a.name).join(', ')}`);
  }

  console.log(`\n🎉 Done! Renamed ${totalRenamed} agents across ${workspaceMap.size} workspaces.`);
  await AppDataSource.destroy();
}

// Only run when executed directly (not when imported)
if (require.main === module || process.argv[1]?.includes('fix-duplicate-agent-names')) {
  main().catch((err) => {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  });
}
