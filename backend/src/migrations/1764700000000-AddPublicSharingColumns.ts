import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPublicSharingColumns1764700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add isPublic column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'isPublic'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "isPublic" boolean DEFAULT false;
        END IF;
      END $$;
    `);

    // Add shareToken column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'shareToken'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "shareToken" varchar(64) UNIQUE;
        END IF;
      END $$;
    `);

    // Add sharedAt column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'sharedAt'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "sharedAt" timestamp;
        END IF;
      END $$;
    `);

    // Add reportType column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'task_delivery_packages' 
          AND column_name = 'reportType'
        ) THEN 
          ALTER TABLE task_delivery_packages ADD COLUMN "reportType" varchar(50);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE task_delivery_packages 
      DROP COLUMN IF EXISTS "reportType",
      DROP COLUMN IF EXISTS "sharedAt",
      DROP COLUMN IF EXISTS "shareToken",
      DROP COLUMN IF EXISTS "isPublic";
    `);
  }
}

