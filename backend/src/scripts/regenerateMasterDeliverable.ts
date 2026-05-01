import { AppDataSource } from '../config/database';
import { workflowExecutionService } from '../services/WorkflowExecutionService';
import { WorkflowExecution } from '../models/WorkflowExecution';
import { Project } from '../models/Project';

async function main() {
  try {
    // Initialize DB
    if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize();
    }
    console.log('✅ Database connected');

    const executionId = 'fe0f3e4c-0c7e-4d63-b65a-f9fd73f5644b';

    const executionRepo = AppDataSource.getRepository(WorkflowExecution);
    const projectRepo = AppDataSource.getRepository(Project);

    const execution = await executionRepo.findOne({
      where: { id: executionId },
    });

    if (!execution) {
      console.error('❌ Execution not found');
      process.exit(1);
    }
    
    // Helper to verify nodeStates
    if (!execution.nodeStates) {
        console.error('❌ Execution has no nodeStates');
        process.exit(1);
    }

    const project = await projectRepo.findOne({
      where: { id: execution.projectId }
    });

    if (!project) {
      console.error('❌ Project not found');
      process.exit(1);
    }

    console.log(`🏭 Regenerating Master Deliverable for Execution: ${executionId}`);
    console.log(`📂 Project: ${project.name}`);
    
    // Call private method using any cast
    // Note: createFinalProduct is private, so we bypass TS check
    await (workflowExecutionService as any).createFinalProduct(execution, project);
    
    console.log('✅ Master Deliverable regeneration logic executed.');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error during regeneration:', error);
    process.exit(1);
  }
}

main();
