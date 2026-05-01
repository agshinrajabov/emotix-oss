/**
 * Cleanup Script: Delete Mismatched Deliverables
 * 
 * This script deletes deliverables that have mismatched content
 * (e.g., interview tasks with wireframe content)
 * 
 * Usage: npx ts-node src/scripts/delete_mismatched_deliverables.ts
 */

import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';

// Keywords that indicate task type
const TASK_TYPE_KEYWORDS: Record<string, string[]> = {
  interview: ['interview', 'user interview', 'customer interview'],
  persona: ['persona', 'user persona', 'customer persona'],
  journey: ['journey map', 'user journey', 'customer journey'],
  survey: ['survey', 'questionnaire'],
  information_architecture: ['information architecture', ' ia ', 'site structure'],
};

// Check if task title matches a specific type
function getTaskExpectedType(taskTitle: string): string | null {
  const text = taskTitle.toLowerCase();
  
  for (const [type, keywords] of Object.entries(TASK_TYPE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (text.includes(keyword)) {
        return type;
      }
    }
  }
  return null;
}

// Check if deliverable content matches its expected type
function isContentMismatched(deliverable: Deliverable, expectedType: string | null): boolean {
  if (!expectedType) return false;
  
  const content = deliverable.content as any;
  
  // Check for wireframe-specific content in non-wireframe tasks
  if (expectedType !== 'wireframe') {
    if (content?.pageName || content?.deviceType || content?.layoutDescription) {
      return true; // Wireframe content in non-wireframe task
    }
    
    // Check for wireframe keywords in content
    const contentStr = JSON.stringify(content).toLowerCase();
    if (contentStr.includes('responsive layout') && contentStr.includes('hierarchical focus')) {
      return true; // Wireframe-style content
    }
  }
  
  return false;
}

async function deleteMismatchedDeliverables() {
  await initializeDatabase();

  const deliverableRepo = AppDataSource.getRepository(Deliverable);
  const taskRepo = AppDataSource.getRepository(Task);

  // Get all deliverables with their tasks
  const deliverables = await deliverableRepo.find({
    relations: ['task'],
    order: { createdAt: 'DESC' },
  });

  console.log(`\n📊 Analyzing ${deliverables.length} deliverables for mismatched content...\n`);

  const toDelete: Array<{ id: string; taskTitle: string; reason: string }> = [];

  for (const deliverable of deliverables) {
    if (!deliverable.task) continue;

    const expectedType = getTaskExpectedType(deliverable.task.title);
    
    if (isContentMismatched(deliverable, expectedType)) {
      toDelete.push({
        id: deliverable.id,
        taskTitle: deliverable.task.title.substring(0, 50),
        reason: `Expected ${expectedType} content, found wireframe content`,
      });
    }
  }

  console.log('=' .repeat(80));
  console.log(`🗑️ DELIVERABLES TO DELETE: ${toDelete.length}\n`);
  
  for (const item of toDelete) {
    console.log(`❌ "${item.taskTitle}..."`);
    console.log(`   Reason: ${item.reason}`);
    console.log('-'.repeat(60));
  }

  if (toDelete.length === 0) {
    console.log('✅ No mismatched deliverables found!');
    await AppDataSource.destroy();
    return;
  }

  // Delete the deliverables
  console.log('\n🔄 Deleting...\n');
  
  for (const item of toDelete) {
    await deliverableRepo.delete(item.id);
    console.log(`✅ Deleted: ${item.id}`);
  }

  // Also reset the associated tasks to allow re-running
  const taskIds = [...new Set(
    deliverables
      .filter(d => toDelete.some(td => td.id === d.id))
      .map(d => d.task?.id)
      .filter(Boolean)
  )];

  console.log(`\n🔄 Resetting ${taskIds.length} associated tasks...\n`);

  for (const taskId of taskIds) {
    if (!taskId) continue;
    await taskRepo.update(taskId, {
      status: 'todo' as any,
      completedAt: null as any,
    });
    console.log(`✅ Reset task: ${taskId}`);
  }

  console.log('\n' + '='.repeat(80));
  console.log('📈 SUMMARY');
  console.log('='.repeat(80));
  console.log(`Deliverables Deleted: ${toDelete.length}`);
  console.log(`Tasks Reset: ${taskIds.length}`);
  console.log('\nTasks can now be re-run and will use the correct tools!');

  await AppDataSource.destroy();
}

// Run
deleteMismatchedDeliverables()
  .then(() => {
    console.log('\n✅ Cleanup complete!\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Cleanup failed:', error);
    process.exit(1);
  });
