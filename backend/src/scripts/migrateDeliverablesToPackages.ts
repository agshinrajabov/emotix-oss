/**
 * Migration script: Convert existing deliverables to delivery packages
 * 
 * This script groups deliverables by taskId and creates TaskDeliveryPackage
 * records for each completed task that has deliverables.
 * 
 * Run: npx tsx src/scripts/migrateDeliverablesToPackages.ts
 */

import { AppDataSource } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { deliveryPackageService } from '../services/DeliveryPackageService';
import { logger } from '../config/logger';

async function migrateDeliverables() {
  try {
    logger.info('🔄 Starting deliverables migration to packages...');

    // Initialize database
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      logger.info('✅ Database connected');
    }

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const taskRepo = AppDataSource.getRepository(Task);

    // Get all tasks that have deliverables
    const tasksWithDeliverables = await deliverableRepo
      .createQueryBuilder('deliverable')
      .select('DISTINCT deliverable.taskId', 'taskId')
      .where('deliverable.taskId IS NOT NULL')
      .getRawMany();

    logger.info(`📊 Found ${tasksWithDeliverables.length} tasks with deliverables`);

    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;

    for (const { taskId } of tasksWithDeliverables) {
      try {
        // Check if task exists
        const task = await taskRepo.findOne({
          where: { id: taskId },
          relations: ['assignedTo'],
        });

        if (!task) {
          logger.warn(`⚠️ Task not found: ${taskId}`);
          skipCount++;
          continue;
        }

        if (!task.assignedTo) {
          logger.warn(`⚠️ Task has no assigned agent: ${taskId}`);
          skipCount++;
          continue;
        }

        // Check if package already exists
        const existingPackage = await AppDataSource.getRepository('TaskDeliveryPackage')
          .createQueryBuilder('package')
          .where('package.taskId = :taskId', { taskId })
          .getOne();

        if (existingPackage) {
          logger.info(`⏭️ Package already exists for task: ${taskId}`);
          skipCount++;
          continue;
        }

        // Create package
        logger.info(`📦 Creating package for task: ${task.title} (${taskId})`);
        const pkg = await deliveryPackageService.createPackageFromTask(taskId);

        logger.info(`✅ Package created: ${pkg.id} with ${pkg.artifacts.length} artifacts`);
        successCount++;
      } catch (error) {
        logger.error(`❌ Failed to create package for task ${taskId}`, {
          error: error instanceof Error ? error.message : String(error),
        });
        errorCount++;
      }
    }

    logger.info('🎉 Migration completed!', {
      total: tasksWithDeliverables.length,
      success: successCount,
      skipped: skipCount,
      errors: errorCount,
    });

    process.exit(0);
  } catch (error) {
    logger.error('❌ Migration failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

// Run migration
migrateDeliverables();

