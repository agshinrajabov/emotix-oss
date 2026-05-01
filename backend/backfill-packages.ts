/**
 * 🔧 BACKFILL DELIVERY PACKAGES
 * Creates delivery packages for all completed tasks that have deliverables but no package
 */

import { AppDataSource } from './src/config/database';
import { Task } from './src/models/Task';
import { TaskDeliveryPackage } from './src/models/TaskDeliveryPackage';
import { Deliverable } from './src/models/Deliverable';
import { DeliveryPackageService } from './src/services/DeliveryPackageService';
import { logger } from './src/config/logger';

async function backfillPackages() {
  try {
    await AppDataSource.initialize();
    console.log('✅ Database connected\n');

    const taskRepo = AppDataSource.getRepository(Task);
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const deliveryPackageService = new DeliveryPackageService();

    console.log('🔍 Finding tasks that need delivery packages...\n');

    // Find all completed tasks with deliverables but no package
    const tasksNeedingPackages = await taskRepo
      .createQueryBuilder('task')
      .leftJoin('task.deliverables', 'deliverable')
      .leftJoin(
        'task_delivery_packages',
        'pkg',
        'pkg.taskId = task.id'
      )
      .where('task.status = :status', { status: 'completed' })
      .andWhere('deliverable.id IS NOT NULL')
      .andWhere('pkg.id IS NULL')
      .select(['task.id', 'task.title'])
      .getMany();

    console.log(`📦 Found ${tasksNeedingPackages.length} tasks needing packages\n`);

    if (tasksNeedingPackages.length === 0) {
      console.log('✅ All completed tasks already have delivery packages!\n');
      await AppDataSource.destroy();
      process.exit(0);
    }

    let successCount = 0;
    let failCount = 0;
    const errors: Array<{ taskId: string; title: string; error: string }> = [];

    // Process each task
    for (let i = 0; i < tasksNeedingPackages.length; i++) {
      const task = tasksNeedingPackages[i];
      const progress = `[${i + 1}/${tasksNeedingPackages.length}]`;

      try {
        console.log(`${progress} Creating package for: ${task.title}`);
        console.log(`   Task ID: ${task.id}`);

        const pkg = await deliveryPackageService.createPackageFromTask(task.id);

        console.log(`   ✅ Success! Package ID: ${pkg.id}`);
        console.log(`   📊 Artifacts: ${pkg.artifacts?.length || 0}\n`);
        successCount++;

        // Small delay to avoid overwhelming the system
        await new Promise((resolve) => setTimeout(resolve, 100));
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.log(`   ❌ Failed: ${errorMsg}\n`);
        failCount++;
        errors.push({
          taskId: task.id,
          title: task.title,
          error: errorMsg,
        });
      }
    }

    // Summary
    console.log('='.repeat(60));
    console.log('\n📈 BACKFILL SUMMARY:\n');
    console.log(`   Total Tasks Processed: ${tasksNeedingPackages.length}`);
    console.log(`   ✅ Successfully Created: ${successCount}`);
    console.log(`   ❌ Failed: ${failCount}`);
    console.log(`   📊 Success Rate: ${((successCount / tasksNeedingPackages.length) * 100).toFixed(1)}%\n`);

    if (errors.length > 0) {
      console.log('❌ FAILED TASKS:\n');
      errors.forEach((err, idx) => {
        console.log(`   ${idx + 1}. ${err.title}`);
        console.log(`      Task ID: ${err.taskId}`);
        console.log(`      Error: ${err.error}\n`);
      });
    }

    // Verify results
    const totalPackages = await packageRepo.count();
    const totalCompleted = await taskRepo.count({ where: { status: 'completed' } });
    const coverage = ((totalPackages / totalCompleted) * 100).toFixed(1);

    console.log('='.repeat(60));
    console.log('\n📊 FINAL STATISTICS:\n');
    console.log(`   Total Completed Tasks: ${totalCompleted}`);
    console.log(`   Total Delivery Packages: ${totalPackages}`);
    console.log(`   Package Coverage: ${coverage}%\n`);

    console.log('='.repeat(60));
    console.log('\n✅ Backfill complete!\n');

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal error:', error);
    await AppDataSource.destroy();
    process.exit(1);
  }
}

backfillPackages();

