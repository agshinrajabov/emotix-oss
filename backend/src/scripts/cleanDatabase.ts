import { AppDataSource } from '../config/database';

async function cleanDatabase() {
  try {
    console.log('🔌 Connecting to database...');
    await AppDataSource.initialize();
    console.log('✅ Connected to database');

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();

    console.log('🧹 Starting FULL database cleanup (INCLUDING users)...\n');

    // Disable foreign key checks temporarily
    await queryRunner.query('SET session_replication_role = replica;');

    // Get ALL table names
    const tables = await queryRunner.query(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public' 
      AND tablename != 'typeorm_metadata'
    `);

    // Delete from all tables
    for (const { tablename } of tables) {
      try {
        await queryRunner.query(`DELETE FROM ${tablename}`);
        console.log(`✅ Cleaned table: ${tablename}`);
      } catch (error: any) {
        console.log(`⚠️  Table ${tablename}: ${error.message}`);
      }
    }

    // Re-enable foreign key checks
    await queryRunner.query('SET session_replication_role = DEFAULT;');

    // Reset ALL sequences
    console.log('\n🔄 Resetting ALL sequences...');
    const sequences = await queryRunner.query(`
      SELECT sequence_name 
      FROM information_schema.sequences 
      WHERE sequence_schema = 'public'
    `);

    for (const { sequence_name } of sequences) {
      try {
        await queryRunner.query(`ALTER SEQUENCE ${sequence_name} RESTART WITH 1`);
        console.log(`  ✅ Reset sequence: ${sequence_name}`);
      } catch (error: any) {
        // Ignore errors
      }
    }

    await queryRunner.release();

    console.log('\n✅ FULL database cleanup completed!');
    console.log('🗑️  ALL data deleted (including users)');
    console.log('🔄 All sequences reset to 1');
    console.log('✨ Database is now completely clean!');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error cleaning database:', error);
    process.exit(1);
  }
}

cleanDatabase();
