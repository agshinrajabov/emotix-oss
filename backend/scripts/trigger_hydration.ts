
import { AppDataSource } from '../src/config/database';
import { workflowExecutionService } from '../src/services/WorkflowExecutionService';

async function triggerHydration() {
  await AppDataSource.initialize();
  const projectId = '74608986-84af-4b02-ab1f-43d1c9ec1e01'; // Project ID from user logs

  console.log(`Triggering hydration for project ${projectId}...`);
  const execution = await workflowExecutionService.getActiveExecution(projectId);

  if (execution) {
    console.log('Execution found:', execution.id);
    console.log('Status:', execution.status);
    console.log('Deliverables in nodeStates:', JSON.stringify(execution.nodeStates, (key, value) => key === 'output' ? '...' : value, 2));
  } else {
    console.log('No execution found for project');
  }

  await AppDataSource.destroy();
}

triggerHydration().catch(console.error);
