import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔧 Phase 7: Deep Root Cause Fixes for Deliverable Issues
 * 
 * This migration addresses:
 * 1. Duplicate packages (78% duplicate rate) - Clean and add unique constraint
 * 2. Agent attribution null (52%) - Backfill deliveredById and add agentRole column
 * 
 * CRITICAL: Run this migration with caution - it deletes duplicate packages
 */
export class FixDeliverableRootCauses1767600000000 implements MigrationInterface {
  name = 'FixDeliverableRootCauses1767600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('🔧 Starting Phase 7: Deep Root Cause Fixes...');

    // ============================================
    // STEP 1: Clean up duplicate packages
    // Keep only the NEWEST package per taskId
    // ============================================
    console.log('📦 Step 1: Cleaning duplicate packages...');
    
    // First, identify duplicate taskIds (for logging)
    const duplicates = await queryRunner.query(`
      SELECT "taskId", COUNT(*) as count 
      FROM task_delivery_packages 
      GROUP BY "taskId" 
      HAVING COUNT(*) > 1
    `);
    
    console.log(`Found ${duplicates.length} taskIds with duplicates`);
    
    // Delete older duplicates, keeping only the newest per taskId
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
    
    console.log(`✅ Deleted duplicate packages`);

    // ============================================
    // STEP 2: Add unique constraint on taskId
    // This prevents future duplicates at DB level
    // ============================================
    console.log('🔒 Step 2: Adding unique constraint on taskId...');
    
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      ADD CONSTRAINT "UQ_task_delivery_packages_taskId" UNIQUE ("taskId")
    `);
    
    console.log('✅ Unique constraint added');

    // ============================================
    // STEP 3: Add agentRole column for denormalization
    // This ensures fast queries without joins
    // ============================================
    console.log('📊 Step 3: Adding agentRole column...');
    
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      ADD COLUMN IF NOT EXISTS "agentRole" varchar(100)
    `);
    
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      ADD COLUMN IF NOT EXISTS "agentName" varchar(200)
    `);
    
    console.log('✅ agentRole and agentName columns added');

    // ============================================
    // STEP 4: Backfill deliveredById from task.assignedToId
    // Fixes the 52% null agent attribution issue
    // ============================================
    console.log('🔗 Step 4: Backfilling deliveredById...');
    
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET "deliveredById" = t."assignedToId"
      FROM tasks t
      WHERE dp."taskId" = t.id 
        AND dp."deliveredById" IS NULL 
        AND t."assignedToId" IS NOT NULL
    `);
    
    console.log('✅ deliveredById backfilled from tasks.assignedToId');

    // ============================================
    // STEP 5: Populate agentRole and agentName from agents table
    // ============================================
    console.log('👤 Step 5: Populating agentRole and agentName...');
    
    await queryRunner.query(`
      UPDATE task_delivery_packages dp
      SET 
        "agentRole" = a.role,
        "agentName" = a.name
      FROM agents a
      WHERE dp."deliveredById" = a.id
        AND (dp."agentRole" IS NULL OR dp."agentName" IS NULL)
    `);
    
    console.log('✅ agentRole and agentName populated');

    // ============================================
    // STEP 6: Update status to completed for packages with artifacts
    // ============================================
    console.log('✅ Step 6: Updating draft packages with artifacts to completed...');
    
    await queryRunner.query(`
      UPDATE task_delivery_packages
      SET status = 'completed'
      WHERE status = 'draft'
        AND artifacts IS NOT NULL
        AND jsonb_array_length(artifacts) > 0
    `);
    
    console.log('✅ Status updated for packages with artifacts');

    console.log('🎉 Phase 7 migration completed successfully!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    console.log('⏪ Rolling back Phase 7 fixes...');

    // Remove unique constraint
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP CONSTRAINT IF EXISTS "UQ_task_delivery_packages_taskId"
    `);

    // Drop new columns
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "agentRole"
    `);
    
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "agentName"
    `);

    // Note: Cannot restore deleted duplicates or reset deliveredById
    console.log('⚠️ Duplicates cannot be restored. deliveredById values preserved.');
  }
}
