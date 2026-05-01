
import { AppDataSource } from '../src/config/database';
import { WorkflowExecution } from '../src/models/WorkflowExecution';

async function dump() {
  await AppDataSource.initialize();
  const executionRepo = AppDataSource.getRepository(WorkflowExecution);

  const executions = await executionRepo.find({
    order: { updatedAt: 'DESC' },
    take: 1
  });
  const execution = executions[0];

  if (!execution) {
    console.log('No executions found');
    return;
  }

  console.log('--- FULL EXECUTION DUMP ---');
  console.log('ID:', execution.id);
  console.log('Nodes structure:', JSON.stringify(execution.nodes?.map(n => ({ id: n.id, label: n.data?.label || n.label, type: n.type })), null, 2));
  console.log('NodeStates:', JSON.stringify(execution.nodeStates, null, 2));
  console.log('Context Deliverables:', JSON.stringify(execution.context?.deliverables, null, 2));

  await AppDataSource.destroy();
}

dump().catch(console.error);
