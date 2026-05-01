import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';

/**
 * Clean database EXCEPT users and credits
 * This will delete:
 * - All projects
 * - All agents
 * - All tasks, subtasks
 * - All deliverables
 * - All agent actions, connections, messages
 * - All research sources, wireframes
 * - All approval requests, memories
 * 
 * PRESERVED:
 * - users table
 * - credits/subscriptions (if any)
 */
async function cleanExceptUsers() {
  try {
    await AppDataSource.initialize();
    logger.info('🗑️  Starting database cleanup (keeping users & credits)...');

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      // Disable foreign key checks temporarily
      await queryRunner.query('SET session_replication_role = replica;');
      
      // Tables to clean (ORDER MATTERS for foreign key dependencies)
      const tablesToClean = [
        'deliverables',
        'wireframes',
        'research_sources',
        'agent_actions',
        'approval_requests',
        'agent_messages',
        'tasks',
        'agent_connections',
        'agents',
        'projects',
        'memories',
        'integrations',
        'workspaces',  // Clean workspaces last (they reference users)
      ];

      for (const table of tablesToClean) {
        try {
          const result = await queryRunner.query(`DELETE FROM ${table};`);
          const count = result?.[1] ?? result?.rowCount ?? 0;
          logger.info(`✓ Deleted from ${table}: ${count} rows`);
        } catch (error: any) {
          logger.warn(`⚠️  Table ${table}: ${error.message}`);
        }
      }

      // Re-enable foreign key checks
      await queryRunner.query('SET session_replication_role = DEFAULT;');

      logger.info('✅ Database cleanup completed successfully!');
      logger.info('📦 Preserved: users, credits');
    } finally {
      await queryRunner.release();
    }

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    logger.error('❌ Database cleanup failed:', error);
    process.exit(1);
  }
}

cleanExceptUsers();
