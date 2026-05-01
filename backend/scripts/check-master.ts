
import { AppDataSource } from '../src/config/database';
import { Deliverable } from '../src/models/Deliverable';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Task } from '../src/models/Task';
import { In } from 'typeorm';

async function check() {
  await AppDataSource.initialize();
  
  const projectId = '491d9b9b-5f30-423b-9fd0-8f4e38392709';
  
  // 1. Get all tasks for the project using relation
  const tasks = await AppDataSource.getRepository(Task).find({
    where: { project: { id: projectId } }
  });
  const taskIds = tasks.map(t => t.id);

  console.log('--- DELIVERABLES ---');
  if (taskIds.length > 0) {
    const deliverables = await AppDataSource.getRepository(Deliverable).find({
      where: { taskId: In(taskIds) }
    });
    
    deliverables.forEach(d => {
      console.log(`[${d.isMaster ? 'MASTER' : '      '}] ${d.title} (${d.type})`);
    });
  } else {
    console.log('No tasks found for project');
  }
  
  console.log('\n--- DELIVERY PACKAGES ---');
  const packages = await AppDataSource.getRepository(TaskDeliveryPackage).find({
    where: { projectId }
  });
  
  packages.forEach(p => {
    console.log(`[PACKAGE] ${p.title}`);
  });
  
  await AppDataSource.destroy();
}

check().catch(console.error);
