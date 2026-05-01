
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';
import { Deliverable } from '../src/models/Deliverable';

const PROJECT_ID = 'da31e205-4668-444f-b35a-f520d26b7446';

async function inspectFreelancePackage() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const delRepo = AppDataSource.getRepository(Deliverable);

    const pkg = await pkgRepo.findOne({
      where: { projectId: PROJECT_ID },
      order: { createdAt: 'DESC' } // Get latest
    });

    if (!pkg) {
      console.log(`❌ No package found for project ${PROJECT_ID}`);
      return;
    }

    console.log(`\n📦 Package Details:`);
    console.log(`- ID: ${pkg.id}`);
    console.log(`- Title: ${pkg.title}`);
    console.log(`- Deployment URL: ${pkg.deploymentUrl}`);
    console.log(`- Deployment Status: ${pkg.deploymentStatus}`);

    // Check deliverables
    const deliverables = await delRepo
      .createQueryBuilder('d')
      .where('d.taskId = :taskId', { taskId: pkg.taskId })
      .getMany();

    console.log(`\n📄 Found ${deliverables.length} deliverables:`);
    for (const d of deliverables) {
      const content = d.content as any;
      const hasHtmlFormats = !!content?.formats?.html;
      const hasHtmlData = !!content?.data?.html;
      const metadata = content?.metadata;
      
      console.log(`  - [${d.type}] ${d.title} (ID: ${d.id})`);
      console.log(`    Has HTLM in formats: ${hasHtmlFormats}`);
      console.log(`    Has HTML in data: ${hasHtmlData}`);
      console.log(`    Metadata: ${JSON.stringify(metadata)}`);
    }

  } catch (error) {
    console.error('💥 Error:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

inspectFreelancePackage();
