#!/usr/bin/env ts-node
/**
 * 🧹 ORPHAN CLEANUP SCRIPT
 * 
 * Cleans up orphan data:
 * 1. Packages without valid task relations
 * 2. Old/stale deliverables
 * 
 * Run: npx ts-node --transpile-only src/scripts/cleanup-orphans.ts
 */

import { AppDataSource } from '../config/database';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';

async function cleanupOrphans() {
  console.log('🧹 Starting orphan cleanup...\n');

  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    console.log('📦 Database connected\n');

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // ========================================
    // 1. FIND ORPHAN PACKAGES (no valid task)
    // ========================================
    console.log('🔍 Finding orphan packages...');
    
    const allPackages = await packageRepo.find({
      relations: ['task'],
    });

    const orphanPackages = allPackages.filter(pkg => !pkg.task);
    
    console.log(`   Found ${orphanPackages.length} orphan packages out of ${allPackages.length} total`);

    if (orphanPackages.length > 0) {
      console.log('\n   Orphan package IDs:');
      orphanPackages.forEach(pkg => {
        console.log(`   - ${pkg.id} (taskId: ${pkg.taskId})`);
      });

      // Delete orphan packages
      console.log(`\n🗑️  Deleting ${orphanPackages.length} orphan packages...`);
      await packageRepo.remove(orphanPackages);
      console.log('   ✅ Orphan packages deleted');
    }

    // ========================================
    // 2. FIND ORPHAN DELIVERABLES (no valid task)
    // ========================================
    console.log('\n🔍 Finding orphan deliverables...');
    
    const allDeliverables = await deliverableRepo.find();
    const validTaskIds = new Set((await taskRepo.find({ select: ['id'] })).map(t => t.id));
    
    const orphanDeliverables = allDeliverables.filter(d => !validTaskIds.has(d.taskId));
    
    console.log(`   Found ${orphanDeliverables.length} orphan deliverables out of ${allDeliverables.length} total`);

    if (orphanDeliverables.length > 0) {
      console.log('\n   Orphan deliverable IDs:');
      orphanDeliverables.slice(0, 10).forEach(d => {
        console.log(`   - ${d.id} (taskId: ${d.taskId}, type: ${d.type})`);
      });
      if (orphanDeliverables.length > 10) {
        console.log(`   ... and ${orphanDeliverables.length - 10} more`);
      }

      // Delete orphan deliverables
      console.log(`\n🗑️  Deleting ${orphanDeliverables.length} orphan deliverables...`);
      await deliverableRepo.remove(orphanDeliverables);
      console.log('   ✅ Orphan deliverables deleted');
    }

    // ========================================
    // 3. SUMMARY
    // ========================================
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 CLEANUP SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Orphan packages deleted: ${orphanPackages.length}`);
    console.log(`   Orphan deliverables deleted: ${orphanDeliverables.length}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    // ========================================
    // 4. SHOW CURRENT STATUS
    // ========================================
    const remainingPackages = await packageRepo.count();
    const remainingDeliverables = await deliverableRepo.count();
    const remainingTasks = await taskRepo.count();

    console.log('\n📈 CURRENT DATABASE STATUS');
    console.log(`   Tasks: ${remainingTasks}`);
    console.log(`   Packages: ${remainingPackages}`);
    console.log(`   Deliverables: ${remainingDeliverables}`);

    // Show latest deliverables
    console.log('\n📋 LATEST DELIVERABLES (last 10):');
    const latestDeliverables = await deliverableRepo.find({
      order: { createdAt: 'DESC' },
      take: 10,
    });
    
    latestDeliverables.forEach(d => {
      const date = new Date(d.createdAt).toLocaleString();
      console.log(`   - [${d.type}] ${d.title.substring(0, 50)}... (${date})`);
    });

    console.log('\n✅ Cleanup complete!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Cleanup failed:', error);
    process.exit(1);
  }
}

cleanupOrphans();
