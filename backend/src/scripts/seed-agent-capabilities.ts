/**
 * Seed Agent Capabilities
 *
 * Populates existing agents' skills JSONB with capability IDs and scores
 * based on their current role assignments. Run once during migration.
 *
 * Usage: npx tsx src/scripts/seed-agent-capabilities.ts
 */
import 'reflect-metadata';
import { initializeDatabase, AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';

const ROLE_CAPABILITIES: Record<string, { id: string; score: number }[]> = {
  product_manager: [
    { id: 'competitive_analysis', score: 0.9 },
    { id: 'market_research', score: 0.8 },
    { id: 'strategic_analysis', score: 0.8 },
    { id: 'monetization', score: 0.9 },
    { id: 'business_modeling', score: 0.7 },
  ],
  ux_researcher: [
    { id: 'user_research', score: 0.95 },
    { id: 'persona_creation', score: 0.9 },
    { id: 'journey_mapping', score: 0.8 },
    { id: 'wireframing', score: 0.5 },
  ],
  ux_designer: [
    { id: 'user_research', score: 0.7 },
    { id: 'journey_mapping', score: 0.9 },
    { id: 'wireframing', score: 0.8 },
    { id: 'ui_design', score: 0.9 },
  ],
  product_designer: [
    { id: 'wireframing', score: 0.95 },
    { id: 'ui_design', score: 0.9 },
    { id: 'user_research', score: 0.6 },
    { id: 'persona_creation', score: 0.5 },
  ],
  marketing_specialist: [
    { id: 'market_research', score: 0.9 },
    { id: 'web_research', score: 0.9 },
    { id: 'competitive_analysis', score: 0.8 },
    { id: 'strategic_analysis', score: 0.85 },
  ],
  business_analyst: [
    { id: 'strategic_analysis', score: 0.9 },
    { id: 'competitive_analysis', score: 0.8 },
    { id: 'business_modeling', score: 0.9 },
    { id: 'data_analysis', score: 0.7 },
  ],
  software_developer: [
    { id: 'system_architecture', score: 0.95 },
    { id: 'technical_design', score: 0.9 },
    { id: 'data_modeling', score: 0.9 },
  ],
  data_analyst: [
    { id: 'data_analysis', score: 0.95 },
    { id: 'visualization', score: 0.9 },
    { id: 'market_research', score: 0.6 },
  ],
};

async function seedCapabilities(): Promise<void> {
  await initializeDatabase();
  const agentRepo = AppDataSource.getRepository(Agent);
  const agents = await agentRepo.find();

  let updated = 0;
  for (const agent of agents) {
    const normalizedRole = agent.role.trim().toLowerCase().replace(/\s+/g, '_');
    const capabilities = ROLE_CAPABILITIES[normalizedRole];

    if (capabilities) {
      agent.skills = capabilities as any; // JSONB accepts object[]
      await agentRepo.save(agent);
      updated++;
      console.log(`✅ ${agent.name} (${agent.role}): ${capabilities.length} capabilities seeded`);
    } else {
      console.log(`⚠️ ${agent.name} (${agent.role}): no capability mapping for role '${normalizedRole}'`);
    }
  }

  console.log(`\nDone: ${updated}/${agents.length} agents updated`);
  process.exit(0);
}

seedCapabilities().catch(err => {
  console.error('Failed to seed capabilities:', err);
  process.exit(1);
});
