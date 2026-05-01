import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductTypeToDeliveryPackage1766500000000 implements MigrationInterface {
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

    // Add productType column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'productType'
        ) THEN 
          ALTER TABLE task_delivery_packages 
          ADD COLUMN "productType" varchar(50) DEFAULT 'report';
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "productType";
    `);
  }
}
