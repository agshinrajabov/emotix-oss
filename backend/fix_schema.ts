
import { AppDataSource, initializeDatabase } from './src/config/database';

async function fixSchema() {
  await initializeDatabase();
  
  const queryRunner = AppDataSource.createQueryRunner();
  
  console.log('🔄 Altering column pausedAtNodeId to varchar...');
  try {
    await queryRunner.query('ALTER TABLE "workflow_executions" ALTER COLUMN "pausedAtNodeId" TYPE varchar');
    console.log('✅ Column altered successfully');
  } catch (error) {
    console.error('❌ Failed to alter column', error);
  }
  
  process.exit(0);
}

fixSchema().catch(console.error);
