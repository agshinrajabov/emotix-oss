import { AppDataSource } from '../src/config/database';
import { Task } from '../src/models/Task';
import { Project } from '../src/models/Project';

async function main() {
  try {
    await AppDataSource.initialize();
    
    const taskRepo = AppDataSource.getRepository(Task);
    const projectRepo = AppDataSource.getRepository(Project);
    
    // Find the project for this task
    const taskId = '15a31a1a-98e1-49e1-b68a-cd7852412a1a';
    const masterReportTask = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project']
    });
    
    if (!masterReportTask?.project) {
      console.log('❌ Task or Project not found');
      return;
    }
    
    const projectId = masterReportTask.project.id;
    console.log('📦 Project ID:', projectId);
    
    // Find ALL tasks in this project
    const allTasks = await taskRepo.find({
      where: { project: { id: projectId } },
      select: ['id', 'title', 'status', 'requiredTool']
    });
    
    console.log(`\n📋 Found ${allTasks.length} tasks in project:\n`);
    
    allTasks.forEach((t, i) => {
      const toolInfo = t.requiredTool ? ` [TOOL: ${t.requiredTool}]` : '';
      console.log(`${i + 1}. ${t.title} (${t.status})${toolInfo}`);
    });
    
    // Check for deployment tasks specifically
    const deployTasks = allTasks.filter(t => 
      t.requiredTool === 'deploy_to_cloudflare' || 
      t.title.toLowerCase().includes('deploy')
    );
    
    console.log('\n🚀 Deployment-related tasks:', deployTasks.length);
    if (deployTasks.length > 0) {
      deployTasks.forEach(t => {
        console.log(`   - ${t.title} (${t.status}) [${t.requiredTool}]`);
      });
    } else {
      console.log('   ⚠️ NO DEPLOYMENT TASKS FOUND!');
      console.log('   This project was likely created before the Intent Analyzer update.');
    }
    
  } catch (err) {
    console.error('❌ Error:', err);
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  }
}

main();
