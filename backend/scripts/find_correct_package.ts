
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';

const TARGET_PROJECT_ID = '855ee531-da82-455c-94cb-30f50b59ca5e';

async function findPackageForProject() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);

    const pkg = await pkgRepo.findOne({
      where: { projectId: TARGET_PROJECT_ID },
      order: { createdAt: 'DESC' }
    });

    if (pkg) {
      console.log(`\n✅ Found Package for project ${TARGET_PROJECT_ID}:`);
      console.log(`- ID: ${pkg.id}`);
      console.log(`- Title: ${pkg.title}`);
      console.log(`- Deployment URL: ${pkg.deploymentUrl}`);
    } else {
        console.log(`\n❌ No package found for project ${TARGET_PROJECT_ID}`);
    }

  } catch (error) {
    console.error('💥 Error:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

findPackageForProject();
