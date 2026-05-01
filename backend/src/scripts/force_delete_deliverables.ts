/**
 * Force Delete Script: Delete ALL Deliverables for Review/Cleanup
 * 
 * This lists all deliverables and allows deleting specific ones
 * 
 * Usage: npx ts-node src/scripts/force_delete_deliverables.ts
 */

import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';

async function forceDeleteDeliverables() {
  await initializeDatabase();

  const deliverableRepo = AppDataSource.getRepository(Deliverable);
  const taskRepo = AppDataSource.getRepository(Task);

  // Get all deliverables with their tasks
  const deliverables = await deliverableRepo.find({
    relations: ['task'],
    order: { createdAt: 'DESC' },
  });

  console.log(`\n📊 Found ${deliverables.length} total deliverables\n`);
  console.log('='.repeat(100));

  // Identify interview/persona tasks that have wireframe-like content
  const toDelete: Array<{ id: string; taskTitle: string; type: string; contentPreview: string }> = [];

  for (const d of deliverables) {
    if (!d.task) continue;

    const taskText = d.task.title.toLowerCase();
    const content = d.content as any;
    const contentStr = JSON.stringify(content || {});

    // Check for interview/persona tasks
    const isInterviewTask = taskText.includes('interview');
    const isPersonaTask = taskText.includes('persona');
    const isJourneyTask = taskText.includes('journey');
    const isIATask = taskText.includes('information architecture') || taskText.includes(' ia ');

    // Check for wireframe-specific content
    const hasWireframeContent = 
      contentStr.includes('pageName') ||
      contentStr.includes('deviceType') ||
      contentStr.includes('Responsive Layout') ||
      contentStr.includes('Hierarchical Focus') ||
      contentStr.includes('Standard Navigation Patterns') ||
      (content?.svg && content?.metadata?.outputType === 'wireframe');

    // Mismatch detected
    if ((isInterviewTask || isPersonaTask || isJourneyTask || isIATask) && hasWireframeContent) {
      toDelete.push({
        id: d.id,
        taskTitle: d.task.title.substring(0, 60),
        type: d.type,
        contentPreview: contentStr.substring(0, 100),
      });
    }
  }

  console.log(`🗑️ DELIVERABLES TO DELETE: ${toDelete.length}\n`);
  
  for (const item of toDelete) {
    console.log(`❌ Task: "${item.taskTitle}..."`);
    console.log(`   Type: ${item.type}`);
    console.log('-'.repeat(80));
  }

  if (toDelete.length === 0) {
    console.log('✅ No wireframe-content deliverables found in interview/persona tasks!');
    console.log('\nListing ALL deliverables for manual review:\n');
    
    for (const d of deliverables) {
      const contentStr = JSON.stringify(d.content || {}).substring(0, 80);
      console.log(`ID: ${d.id}`);
      console.log(`   Task: ${d.task?.title?.substring(0, 50) || 'No Task'}...`);
      console.log(`   Type: ${d.type}`);
      console.log(`   Content: ${contentStr}...`);
      console.log('-'.repeat(80));
    }
    
    await AppDataSource.destroy();
    return;
  }

  // Delete the deliverables
  console.log('\n🔄 Deleting...\n');
  
  const deletedTaskIds: string[] = [];
  
  for (const item of toDelete) {
    const deliv = deliverables.find(d => d.id === item.id);
    if (deliv?.task?.id) {
      deletedTaskIds.push(deliv.task.id);
    }
    await deliverableRepo.delete(item.id);
    console.log(`✅ Deleted deliverable: ${item.id}`);
  }

  // Reset associated tasks
  const uniqueTaskIds = [...new Set(deletedTaskIds)];
  console.log(`\n🔄 Resetting ${uniqueTaskIds.length} associated tasks to 'todo'...\n`);

  for (const taskId of uniqueTaskIds) {
    await taskRepo.update(taskId, {
      status: 'todo' as any,
      completedAt: null as any,
    });
    console.log(`✅ Reset task: ${taskId}`);
  }

  console.log('\n' + '='.repeat(100));
  console.log('📈 SUMMARY');
  console.log('='.repeat(100));
  console.log(`Deliverables Deleted: ${toDelete.length}`);
  console.log(`Tasks Reset: ${uniqueTaskIds.length}`);
  console.log('\n✅ Tasks can now be re-run with correct tools!');

  await AppDataSource.destroy();
}

// Run
forceDeleteDeliverables()
  .then(() => {
    console.log('\n✅ Complete!\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Failed:', error);
    process.exit(1);
  });
