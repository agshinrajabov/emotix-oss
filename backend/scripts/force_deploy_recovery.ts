
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Deliverable } from '../src/models/Deliverable';
import { deploymentService } from '../src/services/DeploymentService';
import { Project } from '../src/models/Project';

const PACKAGE_ID = 'b34cffaa-61b1-4bb8-8a1e-819c6c22e828';

async function forceRecovery() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const delRepo = AppDataSource.getRepository(Deliverable);
    const projectRepo = AppDataSource.getRepository(Project);

    const pkg = await pkgRepo.findOne({ where: { id: PACKAGE_ID }, relations: ['task', 'task.project'] });
    if (!pkg) throw new Error('Package not found');

    const deliverables = await delRepo
      .createQueryBuilder('d')
      .where('d.taskId = :taskId', { taskId: pkg.taskId })
      .getMany();

    console.log(`Checking ${deliverables.length} deliverables...`);

    const deployableDeliverable = deliverables.find(d => 
        (d.type === 'landing_page' || d.type === 'ui_design') && 
        d.content && 
        ((d.content as any).formats?.html || (d.content as any).data?.html)
    );

    if (deployableDeliverable) {
        console.log(`🚀 Found deployable artifact: ${deployableDeliverable.id}`);
        console.log(`Type: ${deployableDeliverable.type}`);
        
        const projectId = pkg.projectId || pkg.task?.project?.id;
        console.log(`Project ID: ${projectId}`);

        const content = (deployableDeliverable.content as any).formats?.html || (deployableDeliverable.content as any).data?.html;
        const subdomain = pkg.task?.project?.name || null;

        if (projectId && content) {
            console.log('Starting deployment...');
            const deployResult = await deploymentService.createDeployment(
                projectId,
                subdomain,
                [{ path: 'index.html', content }],
                {
                    title: `Regenerate-deploy: ${pkg.title}`,
                    description: `Auto-deployed via recovery script`
                }
            );

            console.log('Deployment result:', JSON.stringify(deployResult, null, 2));

            if (deployResult.success && deployResult.deploymentUrl) {
                pkg.deploymentUrl = deployResult.deploymentUrl;
                pkg.deploymentStatus = 'live';
                // Fix: Check property existence safely
                pkg.deploymentSubdomain = (deployResult as any).deployment?.subdomain || (deployResult as any).subdomain;
                
                await pkgRepo.save(pkg);
                console.log('✅ Package updated with URL:', pkg.deploymentUrl);
            } else {
                console.error('❌ Deployment failed:', deployResult.error);
            }
        } else {
            console.log('Missing projectId or content');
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

forceRecovery();
