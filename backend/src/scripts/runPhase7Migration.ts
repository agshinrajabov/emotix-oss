/**
 * Direct migration runner for Phase 7 fixes
 * Run with: ts-node --transpile-only src/scripts/runPhase7Migration.ts
 */

import { AppDataSource } from '../config/database';

async function runMigration() {
  console.log('🔧 Running Phase 7: Deep Root Cause Fixes...');

  await AppDataSource.initialize();
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    // STEP 1: Check for duplicates
    console.log('📦 Step 1: Checking for duplicate packages...');
    const duplicates = await queryRunner.query(`
      SELECT "taskId", COUNT(*) as count 
      FROM task_delivery_packages 
      GROUP BY "taskId" 
      HAVING COUNT(*) > 1
    `);
    console.log(`Found ${duplicates.length} taskIds with duplicates`);

    // STEP 2: Delete duplicates (keep newest)
    if (duplicates.length > 0) {
      console.log('🗑️ Step 2: Deleting older duplicates...');
      await queryRunner.query(`
        DELETE FROM task_delivery_packages 
        WHERE id IN (
          SELECT id FROM (
            SELECT id, 
              ROW_NUMBER() OVER (PARTITION BY "taskId" ORDER BY "createdAt" DESC) as rn
            FROM task_delivery_packages
          ) ranked 
          WHERE rn > 1
        )
      `);
      console.log('✅ Duplicates deleted');
    }

    // STEP 3: Check if unique constraint exists
    const constraintCheck = await queryRunner.query(`
      SELECT constraint_name FROM information_schema.table_constraints 
      WHERE table_name = 'task_delivery_packages' 
        AND constraint_name = 'UQ_task_delivery_packages_taskId'
    `);

    if (constraintCheck.length === 0) {
      console.log('🔒 Step 3: Adding unique constraint on taskId...');
      await queryRunner.query(`
        ALTER TABLE task_delivery_packages 
        ADD CONSTRAINT "UQ_task_delivery_packages_taskId" UNIQUE ("taskId")
      `);
      console.log('✅ Unique constraint added');
    } else {
      console.log('✅ Unique constraint already exists');
    }

    // STEP 4: Add agentRole/agentName columns if not exist
    console.log('📊 Step 4: Adding agentRole/agentName columns...');
    const columnCheck = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'task_delivery_packages' AND column_name = 'agentRole'
    `);

    if (columnCheck.length === 0) {
      await queryRunner.query(`ALTER TABLE task_delivery_packages ADD COLUMN "agentRole" varchar(100)`);
      await queryRunner.query(`ALTER TABLE task_delivery_packages ADD COLUMN "agentName" varchar(200)`);
      console.log('✅ Columns added');
    } else {
      console.log('✅ Columns already exist');
    }

    // STEP 5: Backfill deliveredById from tasks
    console.log('🔗 Step 5: Backfilling deliveredById...');
    const backfillResult = await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET "deliveredById" = t."assignedToId"
      FROM tasks t
      WHERE dp."taskId" = t.id 
        AND dp."deliveredById" IS NULL 
        AND t."assignedToId" IS NOT NULL
    `);
    console.log(`✅ Backfilled deliveredById`);

    // STEP 6: Populate agentRole/agentName from agents
    console.log('👤 Step 6: Populating agentRole/agentName...');
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET 
        "agentRole" = a.role,
        "agentName" = a.name
      FROM agents a
      WHERE dp."deliveredById" = a.id
        AND (dp."agentRole" IS NULL OR dp."agentName" IS NULL)
    `);
    console.log('✅ agentRole/agentName populated');

    // STEP 7: Update draft → completed for packages with artifacts
    console.log('✅ Step 7: Updating draft packages to completed...');
    await queryRunner.query(`
      UPDATE task_delivery_packages
      SET status = 'completed'
      WHERE status = 'draft'
        AND artifacts IS NOT NULL
        AND jsonb_array_length(artifacts) > 0
    `);
    console.log('✅ Status updated');

    await queryRunner.commitTransaction();
    console.log('🎉 Phase 7 migration completed successfully!');

    // Show stats
    const stats = await queryRunner.query(`
      SELECT 
        COUNT(*) as total,
        COUNT("agentRole") as with_role,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed
      FROM task_delivery_packages
    `);
    console.log('📊 Final stats:', stats[0]);

  } catch (error) {
    await queryRunner.rollbackTransaction();
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    await queryRunner.release();
    await AppDataSource.destroy();
  }
}

runMigration().catch(console.error);
