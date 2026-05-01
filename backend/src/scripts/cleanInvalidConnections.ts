/**
 * Script to clean invalid agent connections from database
 * Run this manually when you see "Receiver not found" errors
 */

import { AppDataSource } from '../config/database';
import { AgentConnection } from '../models/AgentConnection';
import { logger } from '../config/logger';

async function cleanInvalidConnections() {
  logger.info('🧹 Starting cleanup of invalid agent connections...');

  try {
    await AppDataSource.initialize();
    logger.info('✅ Database connected');

    const connectionRepo = AppDataSource.getRepository(AgentConnection);

    // Get all connections with relations
    const allConnections = await connectionRepo.find({
      relations: ['fromAgent', 'toAgent'],
    });
    logger.info(`📊 Found ${allConnections.length} total connections`);

    // Find invalid connections (where fromAgent or toAgent is null due to CASCADE delete)
    const invalidConnections = allConnections.filter(
      conn => !conn.fromAgent || !conn.toAgent
    );

    if (invalidConnections.length === 0) {
      logger.info('✅ No invalid connections found. Database is clean!');
      await AppDataSource.destroy();
      return;
    }

    logger.warn(`⚠️  Found ${invalidConnections.length} invalid connections:`);
    
    for (const conn of invalidConnections) {
      logger.warn(`  - Connection ${conn.id}:`, {
        type: conn.connectionType,
        fromAgentExists: !!conn.fromAgent,
        toAgentExists: !!conn.toAgent,
      });
    }

    // Delete invalid connections
    logger.info('🗑️  Deleting invalid connections...');
    
    for (const conn of invalidConnections) {
      await connectionRepo.remove(conn);
      logger.info(`  ✅ Deleted connection ${conn.id}`);
    }

    logger.info(`✅ Cleanup complete! Deleted ${invalidConnections.length} invalid connections`);
    
    await AppDataSource.destroy();
  } catch (error) {
    logger.error('❌ Cleanup failed', { error });
    await AppDataSource.destroy();
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  cleanInvalidConnections()
    .then(() => {
      console.log('✅ Done');
      process.exit(0);
    })
    .catch(err => {
      console.error('❌ Error:', err);
      process.exit(1);
    });
}

export { cleanInvalidConnections };

