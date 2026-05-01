
import { AppDataSource } from '../src/config/database';
import { WorkflowExecution } from '../src/models/WorkflowExecution';
import { Task } from '../src/models/Task';
import { Deliverable } from '../src/models/Deliverable';

async function verify() {
  await AppDataSource.initialize();
  const executionRepo = AppDataSource.getRepository(WorkflowExecution);
  const taskRepo = AppDataSource.getRepository(Task);
  const deliverableRepo = AppDataSource.getRepository(Deliverable);

  const executions = await executionRepo.find({
    order: { updatedAt: 'DESC' },
    take: 1
  });
  const execution = executions[0];

  if (!execution) {
    console.log('No executions found');
    return;
  }

  console.log('--- VERIFICATION START ---');
  console.log('Execution ID:', execution.id);

  // 1. Find tasks with metadata
  const tasks = await taskRepo.createQueryBuilder('t')
      .where("t.metadata->>'workflowExecutionId' = :id", { id: execution.id })
      .getMany();
  
  console.log('Tasks found via metadata:', tasks.length);

  // 2. Mock Hydration Logic
  const updatedNodeStates = JSON.parse(JSON.stringify(execution.nodeStates || {}));
  const updatedContext = JSON.parse(JSON.stringify(execution.context || { deliverables: [] }));
  let hasChanges = false;

  for (const task of tasks) {
      const nodeId = task.metadata?.workflowNodeId;
      if (nodeId && updatedNodeStates[nodeId] && !updatedNodeStates[nodeId].taskId) {
          updatedNodeStates[nodeId].taskId = task.id;
          hasChanges = true;
          console.log(`- Linked taskId ${task.id} to nodeId ${nodeId}`);
      }
  }

  const allTaskIds = Object.values(updatedNodeStates)
      .filter((s: any) => s.status === 'completed' && s.taskId)
      .map((s: any) => s.taskId);

  if (allTaskIds.length > 0) {
      const deliverables = await deliverableRepo.createQueryBuilder('d')
          .where('d.taskId IN (:...taskIds)', { taskIds: allTaskIds })
          .getMany();
      
      console.log('Deliverables found for tasks:', deliverables.length);

      for (const [nodeId, state] of Object.entries(updatedNodeStates)) {
          const s = state as any;
          if (s.status === 'completed' && s.taskId) {
              const nodeDeliverables = deliverables.filter(d => d.taskId === s.taskId);
              if (nodeDeliverables.length > 0 && (!s.deliverables || s.deliverables.length === 0)) {
                  s.deliverables = nodeDeliverables.map(d => d.id);
                  hasChanges = true;
                  console.log(`- Linked ${nodeDeliverables.length} deliverables to node ${nodeId}`);
              }
          }
      }

      const existingContextIds = new Set((updatedContext.deliverables || []).map((d: any) => d.deliverableId));
      for (const d of deliverables) {
          if (!existingContextIds.has(d.id)) {
              const nodeIdEntry = Object.entries(updatedNodeStates).find(([_, s]: [string, any]) => s.taskId === d.taskId);
              const nodeId = nodeIdEntry ? nodeIdEntry[0] : undefined;
              if (nodeId) {
                  updatedContext.deliverables.push({
                      nodeId,
                      deliverableId: d.id,
                      type: d.type,
                      title: d.title
                  });
                  hasChanges = true;
                  console.log(`- Added deliverable ${d.title} to context`);
              }
          }
      }
  }

  if (hasChanges) {
      console.log('\n✅ HYDRATION WOULD SUCCESSFULY UPDATE THE DB');
      console.log('Final NodeStates Deliverables:', 
        Object.entries(updatedNodeStates)
          .filter(([_, s]: [string, any]) => s.deliverables?.length > 0)
          .map(([nodeId, s]: [string, any]) => `${nodeId}: ${s.deliverables.length} files`)
      );
  } else {
      console.log('\nℹ️ No changes needed (already hydrated or no data found)');
  }

  await AppDataSource.destroy();
}

verify().catch(console.error);
