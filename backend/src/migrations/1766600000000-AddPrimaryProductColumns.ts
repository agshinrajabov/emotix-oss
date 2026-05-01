import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPrimaryProductColumns1766600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if table exists first
    const tableExists = await queryRunner.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'task_delivery_packages'
      );
    `);
    
    if (!tableExists[0]?.exists) {
      return;
    }

    // Add primaryProduct column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'primaryProduct'
        ) THEN 
          ALTER TABLE task_delivery_packages 
          ADD COLUMN "primaryProduct" jsonb;
        END IF;
      END $$;
    `);

    // Add supportingContent column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'supportingContent'
        ) THEN 
          ALTER TABLE task_delivery_packages 
          ADD COLUMN "supportingContent" jsonb;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "primaryProduct",
      DROP COLUMN IF EXISTS "supportingContent";
    `);
  }
}
