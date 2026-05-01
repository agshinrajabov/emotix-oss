
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Deliverable } from '../src/models/Deliverable';
import { deploymentService } from '../src/services/DeploymentService';
import { Project } from '../src/models/Project';

const PROJECT_ID = 'da31e205-4668-444f-b35a-f520d26b7446';

async function recoverFreelance() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const delRepo = AppDataSource.getRepository(Deliverable);

    const pkg = await pkgRepo.findOne({
      where: { projectId: PROJECT_ID },
      order: { createdAt: 'DESC' },
      relations: ['task', 'task.project']
    });

    if (!pkg) {
      console.log('❌ Package not found');
      return;
    }

    console.log(`Found Package: ${pkg.id}`);

    const deliverables = await delRepo
      .createQueryBuilder('d')
      .where('d.taskId = :taskId', { taskId: pkg.taskId })
      .getMany();

    const deployableDeliverable = deliverables.find(d => 
        (d.type === 'landing_page' || d.type === 'ui_design') && 
        d.content && 
        ((d.content as any).formats?.html || (d.content as any).data?.html)
    );

    if (deployableDeliverable) {
        console.log(`🚀 Found deployable artifact: ${deployableDeliverable.id}`);
        
        const content = (deployableDeliverable.content as any).formats?.html || (deployableDeliverable.content as any).data?.html;
        const subdomain = 'freelance-marketplace'; // Hardcode or derive from project name

        console.log('Starting deployment...');
        const deployResult = await deploymentService.createDeployment(
            PROJECT_ID,
            subdomain,
            [{ path: 'index.html', content }],
            {
                title: `Recovery Deploy: ${pkg.title}`,
                description: `Auto-deployed via recovery script`
            }
        );

        if (deployResult.success && deployResult.deploymentUrl) {
            pkg.deploymentUrl = deployResult.deploymentUrl;
            pkg.deploymentStatus = 'live';
            pkg.deploymentSubdomain = subdomain;
            
            await pkgRepo.save(pkg);
            console.log('✅ Package updated with URL:', pkg.deploymentUrl);
        } else {
            console.error('❌ Deployment failed:', deployResult.error);
        }
    } else {
        console.log('❌ No deployable artifact found');
    }

  } catch (error) {
    console.error('💥 Error:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

recoverFreelance();
