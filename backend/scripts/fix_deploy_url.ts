
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Task } from '../src/models/Task';
import { IsNull, Not, Like } from 'typeorm';

async function fixDeploymentUrl() {
  try {
    await AppDataSource.initialize();
    
    // 1. Find the target package (Master Report)
    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const targetPkg = await pkgRepo.findOne({
      where: { title: 'Travel Marketplace - Master Report' }
    });
    
    if (!targetPkg) {
      console.log('Target package not found');
      return;
    }
    
    console.log(`Target Package Found: ${targetPkg.id} (${targetPkg.title})`);
    
    // 2. Search for ANY recent task that performed a deployment
    const taskRepo = AppDataSource.getRepository(Task);
    
    // Search for tasks using deployment tools
    const deploymentTasks = await taskRepo.find({
      where: [
        { requiredTool: 'create_landing_page', result: Not(IsNull()) },
        { requiredTool: 'deploy_to_cloudflare', result: Not(IsNull()) }
      ],
      order: { completedAt: 'DESC' },
      take: 5
    });
    
    console.log(`Found ${deploymentTasks.length} potential deployment tasks`);
    
    let foundUrl = '';
    let foundSubdomain = '';
    
    for (const task of deploymentTasks) {
       try {
         const result = typeof task.result === 'string' ? JSON.parse(task.result) : task.result;
         
         // Check create_landing_page structure
         if (result.deployment?.success && result.deployment?.url) {
           console.log(`Found URL in Task ${task.id} (create_landing_page): ${result.deployment.url}`);
           foundUrl = result.deployment.url;
           foundSubdomain = result.deployment.subdomain;
           break;
         }
         
         // Check deploy_to_cloudflare structure
         if (result.success && result.url) {
            console.log(`Found URL in Task ${task.id} (deploy_to_cloudflare): ${result.url}`);
            foundUrl = result.url;
            foundSubdomain = result.subdomain;
            break;
         }
       } catch (e) {
         console.log(`Failed to parse result for task ${task.id}`);
       }
    }
    
    if (foundUrl) {
      console.log(`Updating package ${targetPkg.id} with URL: ${foundUrl}`);
      targetPkg.deploymentUrl = foundUrl;
      targetPkg.deploymentStatus = 'live';
      if (foundSubdomain) targetPkg.deploymentSubdomain = foundSubdomain;
      
      await pkgRepo.save(targetPkg);
      console.log('✅ Package updated successfully!');
    } else {
      console.log('❌ No deployment URL found in recent tasks.');
      
      // Fallback: Check if we can find URL in deliverables content
      // sometimes URL is inside the deliverable content
    }
    
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

fixDeploymentUrl();
