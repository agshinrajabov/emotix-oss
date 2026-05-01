
import { AppDataSource, initializeDatabase } from '../config/database';
import { DeliveryPackageService } from '../services/DeliveryPackageService';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { User } from '../models/User';
import { Deliverable } from '../models/Deliverable';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';

async function verifyDeploymentPersistence() {
  console.log('🔄 Initializing database...');
  await initializeDatabase();

  const deliveryService = new DeliveryPackageService();
  const taskRepo = AppDataSource.getRepository(Task);
  const projectRepo = AppDataSource.getRepository(Project);
  const userRepo = AppDataSource.getRepository(User);
  const deliverableRepo = AppDataSource.getRepository(Deliverable);

  try {
    // 1. Get or create a dummy user and project
    let user = await userRepo.findOne({ where: {} });
    if (!user) {
        console.log('Creating test user...');
        user = userRepo.create({
            email: 'test@emotix.app',
            name: 'Test User',
            password: 'password'
        });
        await userRepo.save(user);
    }

    let project = await projectRepo.findOne({ where: { name: 'Test Deployment Project' } });
    if (!project) {
        console.log('Creating test project...');
        project = projectRepo.create({
            name: 'Test Deployment Project',
            description: 'Test Project',
            // ownerId is not a column in Project entity, relation is workspace, but for test we might skip strict workspace if nullable?
            // Project.ts defined workspace @ManyToOne. It implies workspaceId column usually.
            // Let's check relation. Project -> Workspace. 
            // We need a workspace.
        });
        // We need to attach a workspace to project.
        // Let's get a workspaces.
    }
    
    // Quick fix: find any workspace
    const workspaceRepo = AppDataSource.getRepository('Workspace');
    let workspace = await workspaceRepo.findOne({ where: {} });
    if (!workspace && user) {
        // Create workspace if needed, but assume one exists or create dummy
         workspace = workspaceRepo.create({
            name: 'Test Workspace',
            owner: user
        });
        await workspaceRepo.save(workspace);
    }

    if (!project) {
         project = projectRepo.create({
            name: 'Test Deployment Project',
            description: 'Test Project',
            workspace: workspace
        });
        await projectRepo.save(project);
    }

    // 1.5 Create a dummy agent
    const agentRepo = AppDataSource.getRepository('Agent');
    let agent = await agentRepo.findOne({ where: { name: 'DevOps Agent' } });
    if (!agent) {
        console.log('Creating test agent...');
        agent = agentRepo.create({
            name: 'DevOps Agent',
            role: 'DevOps Engineer',
            systemPrompt: 'You are a DevOps engineer',
            llmModel: 'gpt-4',
            llmProvider: 'openai',
            workspaceId: workspace.id, // Agent needs workspace
            isActive: true,
            seniorityLevel: 'Senior', // Required field
            position: { x: 0, y: 0, rotation: 0 },
            personalityTraits: { communicationStyle: 'formal', decisionMaking: 'data-driven', workStyle: 'thorough' }
        });
        await agentRepo.save(agent);
    }

    // 2. Create a dummy task
    console.log('Creating test task...');
    const task = taskRepo.create({
        title: 'Deploy to Cloudflare',
        description: 'Deploy the landing page',
        project: project,
        status: 'completed',
        requiredTool: 'deploy_to_cloudflare',
        assignedTo: agent, // Assign the agent
        result: { 
            success: true, 
            url: 'https://test-update.emotix.app', 
            subdomain: 'test-update',
            output: 'Deployment successful. Live URL: https://test-update.emotix.app' 
        }
    });
    await taskRepo.save(task);

    // 3. Create a dummy deliverable to simulate agent output
    console.log('Creating test deliverable...');
    const deliverable = deliverableRepo.create({
        taskId: task.id,
        title: 'Deployment Result', 
        type: 'landing_page', 
        content: {
            data: {},
            formats: {},
            metadata: {
                // key 'url' does not exist in type, removing it to fix TS error
                deploymentUrl: 'https://test-update.emotix.app', 
                deploymentStatus: 'live',
                deploymentSubdomain: 'test-update'
            }
        },
        display: {
            previewable: true,
            downloadable: true,
            exportFormats: ['html']
        }
    });
    await deliverableRepo.save(deliverable);

    // 4. Run createPackageFromTask
    console.log('📦 Creating package from task...');
    const pkg = await deliveryService.createPackageFromTask(task.id);

    // 5. Verify the package has the URL
    console.log('🔍 Verifying package content...');
    
    // Refresh from DB to be sure
    const savedPkg = await AppDataSource.getRepository(TaskDeliveryPackage).findOne({
        where: { id: pkg.id }
    });

    if (savedPkg?.deploymentUrl === 'https://test-update.emotix.app') {
        console.log('✅ SUCCESS: deploymentUrl persisted correctly!');
        console.log(`URL: ${savedPkg.deploymentUrl}`);
        console.log(`Status: ${savedPkg.deploymentStatus}`);
    } else {
        console.error('❌ FAILURE: deploymentUrl NOT found in DB package.');
        console.log('Saved Package:', JSON.stringify(savedPkg, null, 2));
    }

    // Cleanup
    await deliverableRepo.delete(deliverable.id);
    await AppDataSource.getRepository(TaskDeliveryPackage).delete(pkg.id);
    await taskRepo.delete(task.id);
    // don't delete project/user to avoid cascade issues with other things, manageable for test

  } catch (error) {
    console.error('❌ Error during verification:', error);
  } finally {
    process.exit(0);
  }
}

verifyDeploymentPersistence();
