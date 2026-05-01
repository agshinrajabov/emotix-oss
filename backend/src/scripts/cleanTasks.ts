import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';

/**
 * Clean all tasks and related data from database
 * This will delete:
 * - All tasks (parent and subtasks)
 * - All deliverables
 * - All agent actions
 * - All research sources
 * - All wireframes
 */
async function cleanTasks() {
  try {
    await AppDataSource.initialize();
    logger.info('🗑️  Starting task cleanup...');

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      // Disable foreign key checks temporarily
      await queryRunner.query('SET session_replication_role = replica;');
      
      logger.info('Deleting deliverables...');
      const deliverableResult = await queryRunner.query('DELETE FROM deliverables;');
      logger.info(`✓ Deleted ${deliverableResult[1]} deliverables`);

      logger.info('Deleting wireframes...');
      const wireframeResult = await queryRunner.query('DELETE FROM wireframes;');
      logger.info(`✓ Deleted ${wireframeResult[1]} wireframes`);

      logger.info('Deleting research sources...');
      const sourcesResult = await queryRunner.query('DELETE FROM research_sources;');
      logger.info(`✓ Deleted ${sourcesResult[1]} research sources`);

      logger.info('Deleting agent actions...');
      const actionsResult = await queryRunner.query('DELETE FROM agent_actions;');
      logger.info(`✓ Deleted ${actionsResult[1]} agent actions`);

      logger.info('Deleting tasks...');
      const tasksResult = await queryRunner.query('DELETE FROM tasks;');
      logger.info(`✓ Deleted ${tasksResult[1]} tasks`);

      // Re-enable foreign key checks
      await queryRunner.query('SET session_replication_role = DEFAULT;');

      logger.info('✅ Task cleanup completed successfully!');
    } finally {
      await queryRunner.release();
    }

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    logger.error('❌ Task cleanup failed:', error);
    process.exit(1);
  }
}

cleanTasks();

