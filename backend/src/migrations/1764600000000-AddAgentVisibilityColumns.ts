import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgentVisibilityColumns1764600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add isVisible column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'agents' 
          AND column_name = 'isVisible'
        ) THEN 
          ALTER TABLE agents ADD COLUMN "isVisible" boolean DEFAULT true;
        END IF;
      END $$;
    `);

    // Add isAutoCreated column if it doesn't exist
    await queryRunner.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'agents' 
          AND column_name = 'isAutoCreated'
        ) THEN 
          ALTER TABLE agents ADD COLUMN "isAutoCreated" boolean DEFAULT false;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE agents 
      DROP COLUMN IF EXISTS "isAutoCreated",
      DROP COLUMN IF EXISTS "isVisible";
    `);
  }
}

