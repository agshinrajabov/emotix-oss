import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';

/**
 * Reset all completed tasks to pending status
 */
async function resetCompletedTasks() {
  try {
    await AppDataSource.initialize();
    console.log('Database connected');

    const taskRepository = AppDataSource.getRepository(Task);

    // Find all completed tasks
    const completedTasks = await taskRepository.find({
      where: { status: 'completed' },
      relations: ['assignedTo', 'project'],
    });

    console.log(`Found ${completedTasks.length} completed tasks`);

    if (completedTasks.length === 0) {
      console.log('No completed tasks to reset');
      await AppDataSource.destroy();
      return;
    }

    // List tasks
    console.log('\nCompleted tasks:');
    completedTasks.forEach((task, index) => {
      console.log(`${index + 1}. ${task.title} (${task.id})`);
      console.log(`   Assigned to: ${task.assignedTo?.name || 'Unassigned'}`);
      console.log(`   Completed at: ${task.completedAt}`);
    });

    // Reset all tasks
    console.log('\nResetting all completed tasks...');
    
    for (const task of completedTasks) {
      task.status = 'pending';
      task.result = null;
      task.completedAt = null;
      task.progress = 0;
      await taskRepository.save(task);
      console.log(`✅ Reset: ${task.title}`);
    }

    console.log(`\n✅ Successfully reset ${completedTasks.length} tasks`);

    await AppDataSource.destroy();
  } catch (error) {
    console.error('Error resetting tasks:', error);
    process.exit(1);
  }
}

resetCompletedTasks();

