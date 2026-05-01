
import { AppDataSource } from '../src/config/database';
import { Task } from '../src/models/Task';
import { Deliverable } from '../src/models/Deliverable';

async function listDeliverables() {
  await AppDataSource.initialize();
  const executionId = 'e2b74c28-2079-465e-a15d-a5e1a2645d67';

  const taskRepo = AppDataSource.getRepository(Task);
  const tasks = await taskRepo.createQueryBuilder('t')
      .where("t.metadata->>'workflowExecutionId' = :id", { id: executionId })
      .getMany();
  
  console.log(`Checking ${tasks.length} tasks for execution ${executionId}...`);

  const taskIds = tasks.map(t => t.id);
  const deliverableRepo = AppDataSource.getRepository(Deliverable);
  const deliverables = await deliverableRepo.createQueryBuilder('d')
      .where('d.taskId IN (:...taskIds)', { taskIds })
      .getMany();

  console.log(`Found ${deliverables.length} deliverables!`);
  deliverables.forEach(d => {
    console.log(`- [${d.id}] ${d.title} (taskId: ${d.taskId})`);
  });

  await AppDataSource.destroy();
}

listDeliverables().catch(console.error);
