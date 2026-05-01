
import { AppDataSource } from '../src/config/database';
import { TaskDeliveryPackage } from '../src/models/TaskDeliveryPackage';

async function findPackage() {
  try {
    await AppDataSource.initialize();
    console.log('📦 Database connected');

    const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);

    // Search by title or just list recent ones
    const packages = await pkgRepo.find({
      order: { createdAt: 'DESC' },
      take: 5
    });

    console.log(`\n📋 Recent Packages:`);
    for (const p of packages) {
      console.log(`- ID: ${p.id}`);
      console.log(`  Title: ${p.title}`);
      console.log(`  Project ID: ${p.projectId}`);
      console.log(`  Deployment URL: ${p.deploymentUrl}`);
    }

    // Try to find by title match
    const specific = await pkgRepo.findOne({
      where: { title: 'Travel Marketplace - Master Report' }
    });

    if (specific) {
      console.log(`\n✅ Found Match by Title:`);
      console.log(`- ID: ${specific.id}`);
      console.log(`- Project ID: ${specific.projectId}`);
      console.log(`- Deployment URL: ${specific.deploymentUrl}`);
    } else {
        console.log(`\n❌ No exact match for title 'Travel Marketplace - Master Report'`);
    }

  } catch (error) {
    console.error('💥 Error:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

findPackage();
