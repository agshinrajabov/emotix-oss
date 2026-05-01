
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Task } from '../src/models/Task';

async function check() {
  try {
    await AppDataSource.initialize();
    
    console.log('Searching for package...');
    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await pkgRepo.findOne({
      where: { title: 'Travel Marketplace - Master Report' },
      relations: ['task']
    });
    
    if (!pkg) {
      console.log('Package not found with exact title');
      // Try partial search
      const pkgList = await pkgRepo.find();
      const match = pkgList.find(p => p.title.includes('Travel Marketplace'));
      if (match) {
         console.log('Found similar package:', match.title, match.id);
         console.log('Deployment URL:', match.deploymentUrl);
      } else {
         console.log('No package found at all');
      }
    } else {
      console.log('Package found:', pkg.id);
      console.log('Deployment URL in Package:', pkg.deploymentUrl);
      
      if (pkg.task) {
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({ where: { id: pkg.taskId } });
        console.log('Task ID:', task?.id);
        
        // Check subtasks
        const subtasks = await taskRepo.find({ where: { parentTaskId: task?.id } });
        console.log('Subtasks count:', subtasks.length);
        
        for (const st of subtasks) {
           console.log(`Subtask ${st.requiredTool} Result:`, st.result ? String(st.result).substring(0, 500) : 'No result');
           
           if (st.requiredTool === 'create_landing_page' || st.requiredTool === 'deploy_to_cloudflare') {
             console.log('>>> FOUND DEPLOYMENT TOOL');
           }
        }
      }
    }
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

check();
