
import { AppDataSource } from '../src/config/database';
import { WorkflowExecution } from '../src/models/WorkflowExecution';
import { Task } from '../src/models/Task';
import { Deliverable } from '../src/models/Deliverable';

async function inspect() {
  await AppDataSource.initialize();
  console.log('Database initialized');

  const executionRepo = AppDataSource.getRepository(WorkflowExecution);
  const taskRepo = AppDataSource.getRepository(Task);
  const deliverableRepo = AppDataSource.getRepository(Deliverable);

  // Get most recent execution
  const executions = await executionRepo.find({
    order: { updatedAt: 'DESC' },
    relations: ['project'],
    take: 1
  });
  const execution = executions[0];

  if (!execution) {
    console.log('No executions found');
    return;
  }

  console.log('--- Execution Info ---');
  console.log('ID:', execution.id);
  console.log('Status:', execution.status);
  console.log('NodeStates keys:', Object.keys(execution.nodeStates || {}));
  console.log('NodeStates Deliverables:', JSON.stringify(Object.fromEntries(Object.entries(execution.nodeStates || {}).map(([k, v]: [string, any]) => [k, v.deliverables])), null, 2));
  console.log('Context Deliverables (Full List):', JSON.stringify(execution.context?.deliverables, null, 2));

  // Find tasks for this execution
  const tasks = await taskRepo.createQueryBuilder('t')
    .where("t.metadata->>'workflowExecutionId' = :id", { id: execution.id })
    .getMany();

  console.log('\n--- Tasks for this execution ---');
  console.log('Count:', tasks.length);
  for (const t of tasks) {
    console.log(`Task: ${t.title} | nodeId (metadata): ${t.metadata?.workflowNodeId}`);
  }

  // Find deliverables
  const taskIds = tasks.map((t: any) => t.id);
  if (taskIds.length > 0) {
    const deliverables = await deliverableRepo.createQueryBuilder('d')
      .where('d.taskId IN (:...ids)', { ids: taskIds })
      .getMany();
    
    console.log('\n--- Deliverables ---');
    console.log('Count:', deliverables.length);
    for (const d of deliverables) {
      console.log(`Deliverable: ${d.title} | taskId: ${d.taskId}`);
    }
  }

  await AppDataSource.destroy();
}

inspect().catch(err => {
  console.error(err);
  process.exit(1);
});
