
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Task } from '../src/models/Task';
import { Deliverable } from '../src/models/Deliverable';

const PACKAGE_ID = '68d9a278-6e0a-48bf-996b-774be10d1490';

async function inspectPackage() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const taskRepo = AppDataSource.getRepository(Task);
    const delRepo = AppDataSource.getRepository(Deliverable);

    const pkg = await pkgRepo.findOne({ where: { id: PACKAGE_ID } });

    if (!pkg) {
      console.error('❌ Package not found!');
      process.exit(1);
    }

    console.log('📦 Package Details:');
    console.log(`- ID: ${pkg.id}`);
    console.log(`- Title: ${pkg.title}`);
    console.log(`- Deployment URL: ${pkg.deploymentUrl}`);
    console.log(`- Deployment Status: ${pkg.deploymentStatus}`);
    console.log(`- Deployment Subdomain: ${pkg.deploymentSubdomain}`);
    console.log(`- Task ID: ${pkg.taskId}`);

    const tasks = await taskRepo.find({ where: { parentTaskId: pkg.taskId }, relations: ['project'] });
    console.log(`\n📋 Found ${tasks.length} subtasks for parent task ${pkg.taskId}:`);
    
    for (const t of tasks) {
      console.log(`  - Task [${t.requiredTool}]: ${t.title}`);
      console.log(`    Result: ${t.result?.toString().substring(0, 100)}...`);
    }

    // Check deliverables
    // We need to find deliverables associated with these tasks
    const taskIds = [pkg.taskId, ...tasks.map(t => t.id)];
    const deliverables = await delRepo
      .createQueryBuilder('d')
      .where('d.taskId IN (:...ids)', { ids: taskIds })
      .leftJoinAndSelect('d.task', 't')
      .getMany();

    console.log(`\n📄 Found ${deliverables.length} deliverables:`);
    for (const d of deliverables) {
      const content = d.content as any;
      const hasHtml = !!(content?.formats?.html || content?.data?.html);
      const metadata = content?.metadata;
      
      console.log(`  - [${d.type}] ${d.title} (ID: ${d.id})`);
      console.log(`    Has HTML: ${hasHtml}`);
      console.log(`    Metadata: ${JSON.stringify(metadata)}`);
      if (hasHtml) {
         console.log(`    HTML Storage: ${content?.formats?.html ? 'formats.html' : 'data.html'}`);
      }
    }

  } catch (error) {
    console.error('💥 Error:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

inspectPackage();
