import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLayoutToDeliveryPackage1737700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if table exists first
    const tableExists = await queryRunner.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'task_delivery_packages'
      );
    `);
    
    if (!tableExists[0]?.exists) {
      // Table doesn't exist yet, skip this migration
      return;
    }

    // Add customSections column if it doesn't exist (using raw SQL)
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'customSections'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "customSections" jsonb;
        END IF;
      END $$;
    `);

    // Add layout column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'layout'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "layout" jsonb;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "layout",
      DROP COLUMN IF EXISTS "customSections";
    `);
  }
}

