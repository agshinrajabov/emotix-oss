import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderColumnToTasks1730800000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add order column to tasks table for subtask sequencing
    await queryRunner.query(`
      ALTER TABLE "tasks" 
      ADD COLUMN IF NOT EXISTS "order" INTEGER
    `);

    console.log('✅ Added order column to tasks table');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove order column
    await queryRunner.query(`
      ALTER TABLE "tasks" 
      DROP COLUMN IF EXISTS "order"
    `);

    console.log('✅ Removed order column from tasks table');
  }
}

