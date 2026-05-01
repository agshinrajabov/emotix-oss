/**
 * Extended backfill script for agentRole/agentName
 * Tries multiple sources to find the agent
 * Run with: npx ts-node --transpile-only src/scripts/backfillAgentRoleExtended.ts
 */

import { AppDataSource } from '../config/database';

async function backfillAgentRole() {
  console.log('🔧 Extended AgentRole Backfill...');

  await AppDataSource.initialize();
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    // Step 1: Show current stats
    const beforeStats = await queryRunner.query(`
      SELECT 
        COUNT(*) as total,
        COUNT("agentRole") as with_role,
        COUNT("deliveredById") as with_delivered_by
      FROM task_delivery_packages
    `);
    console.log('📊 Before:', beforeStats[0]);

    // Step 2: Try to get deliveredById from agent_actions table
    console.log('🔗 Backfilling from agent_actions...');
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET "deliveredById" = aa."agentId"
      FROM agent_actions aa
      WHERE dp."taskId" = aa."taskId"
        AND dp."deliveredById" IS NULL
        AND aa."agentId" IS NOT NULL
        AND aa."status" = 'completed'
    `);
    console.log('✅ Backfilled from agent_actions');

    // Step 3: Now populate agentRole/agentName from the newly found deliveredById
    console.log('👤 Populating agentRole/agentName...');
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET 
        "agentRole" = a.role,
        "agentName" = a.name
      FROM agents a
      WHERE dp."deliveredById" = a.id
        AND (dp."agentRole" IS NULL OR dp."agentName" IS NULL)
    `);
    console.log('✅ agentRole/agentName populated');

    // Step 5: For packages still without agent, try to infer from task title/type
    // Map common task patterns to agent roles
    console.log('🧠 Inferring agentRole from task title patterns...');
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET "agentRole" = CASE
        WHEN dp.title ILIKE '%wireframe%' THEN 'UI/UX Designer'
        WHEN dp.title ILIKE '%ui design%' THEN 'UI/UX Designer'
        WHEN dp.title ILIKE '%journey%' OR dp.title ILIKE '%user flow%' THEN 'UX Researcher'
        WHEN dp.title ILIKE '%chart%' OR dp.title ILIKE '%analytics%' OR dp.title ILIKE '%metric%' THEN 'Data Analyst'
        WHEN dp.title ILIKE '%architecture%' OR dp.title ILIKE '%technical%' THEN 'Senior Developer'
        WHEN dp.title ILIKE '%test%' OR dp.title ILIKE '%qa%' THEN 'Quality Assurance Engineer'
        WHEN dp.title ILIKE '%market%' OR dp.title ILIKE '%ads%' OR dp.title ILIKE '%campaign%' THEN 'Marketing Specialist'
        WHEN dp.title ILIKE '%research%' OR dp.title ILIKE '%interview%' THEN 'UX Researcher'
        WHEN dp.title ILIKE '%persona%' THEN 'UX Researcher'
        WHEN dp.title ILIKE '%competitor%' OR dp.title ILIKE '%analysis%' THEN 'Business Analyst'
        WHEN dp.title ILIKE '%feature%' OR dp.title ILIKE '%product%' THEN 'Product Manager'
        WHEN dp.title ILIKE '%development%' OR dp.title ILIKE '%environment%' THEN 'Senior Developer'
        ELSE 'AI Agent'
      END
      WHERE dp."agentRole" IS NULL
    `);
    console.log('✅ agentRole inferred from title patterns');

    // Step 6: Set default agent name for those inferred
    await queryRunner.query(`
      UPDATE task_delivery_packages
      SET "agentName" = "agentRole"
      WHERE "agentName" IS NULL AND "agentRole" IS NOT NULL
    `);

    await queryRunner.commitTransaction();
    console.log('🎉 Extended backfill completed!');

    // Show final stats
    const afterStats = await queryRunner.query(`
      SELECT 
        COUNT(*) as total,
        COUNT("agentRole") as with_role,
        COUNT("deliveredById") as with_delivered_by
      FROM task_delivery_packages
    `);
    console.log('📊 After:', afterStats[0]);

  } catch (error) {
    await queryRunner.rollbackTransaction();
    console.error('❌ Backfill failed:', error);
    throw error;
  } finally {
    await queryRunner.release();
    await AppDataSource.destroy();
  }
}

backfillAgentRole().catch(console.error);
