import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGlobalSettingsColumns1772600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Use quoted camelCase identifiers to match TypeORM entity property names.
    // IF NOT EXISTS guards allow safe re-runs on databases where columns were added manually.
    await queryRunner.query(`
      ALTER TABLE global_settings ADD COLUMN IF NOT EXISTS "featureToggles" jsonb DEFAULT NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE global_settings ADD COLUMN IF NOT EXISTS "creditPricing" jsonb DEFAULT NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE global_settings ADD COLUMN IF NOT EXISTS "maxAgentsPerMessage" integer DEFAULT 5;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE global_settings DROP COLUMN IF EXISTS "maxAgentsPerMessage";`);
    await queryRunner.query(`ALTER TABLE global_settings DROP COLUMN IF EXISTS "creditPricing";`);
    await queryRunner.query(`ALTER TABLE global_settings DROP COLUMN IF EXISTS "featureToggles";`);
  }
}
