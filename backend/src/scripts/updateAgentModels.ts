/**
 * Update all agents to use gpt-4o-mini instead of expensive models
 * Run with: npx ts-node src/scripts/updateAgentModels.ts
 */

import 'reflect-metadata';
import { AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';

async function updateAgentModels() {
  console.log('🔧 Initializing database connection...');
  await AppDataSource.initialize();
  
  const agentRepo = AppDataSource.getRepository(Agent);
  
  // Find all agents with expensive models
  const expensiveAgents = await agentRepo.find({
    where: [
      { llmModel: 'gpt-4-turbo' },
      { llmModel: 'gpt-4' },
      { llmModel: 'gpt-4-turbo-preview' },
    ],
  });
  
  console.log(`📊 Found ${expensiveAgents.length} agents with expensive models:`);
  expensiveAgents.forEach(agent => {
    console.log(`   - ${agent.name}: ${agent.llmModel}`);
  });
  
  if (expensiveAgents.length === 0) {
    console.log('✅ All agents are already using cost-effective models!');
    await AppDataSource.destroy();
    return;
  }
  
  // Update to gpt-4o-mini (cheapest with tool support)
  const newModel = 'gpt-4o-mini';
  
  console.log(`\n🔄 Updating ${expensiveAgents.length} agents to use ${newModel}...`);
  
  for (const agent of expensiveAgents) {
    const oldModel = agent.llmModel;
    agent.llmModel = newModel;
    await agentRepo.save(agent);
    console.log(`   ✅ ${agent.name}: ${oldModel} → ${newModel}`);
  }
  
  console.log('\n✅ All agents updated successfully!');
  console.log('\n💰 Cost savings estimate:');
  console.log('   - gpt-4-turbo: ~$10/1M tokens');
  console.log('   - gpt-4o-mini: ~$0.15/1M tokens');
  console.log('   - Savings: ~98%');
  
  await AppDataSource.destroy();
}

updateAgentModels()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Error:', error);
    process.exit(1);
  });
