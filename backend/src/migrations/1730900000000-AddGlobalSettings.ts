import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGlobalSettings1730900000000 implements MigrationInterface {
  name = 'AddGlobalSettings1730900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create global_settings table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "global_settings" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "aiModelStrategy" varchar(50) NOT NULL DEFAULT 'openai_only',
        "qualityThreshold" decimal(3,1) NOT NULL DEFAULT 7.0,
        "hybridConfig" jsonb NOT NULL DEFAULT '{"deepseekForSimpleTasks":true,"openaiForWebSearch":true,"openaiForApprovals":true,"qualityRetryEnabled":true}',
        "deepseekApiKey" varchar(255),
        "deepseekApiEndpoint" varchar(255) NOT NULL DEFAULT 'https://api.deepseek.com/v1',
        "enableCostTracking" boolean NOT NULL DEFAULT true,
        "enableQualityMonitoring" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    // Insert default settings (only if table is empty)
    await queryRunner.query(`
      INSERT INTO "global_settings" ("aiModelStrategy", "qualityThreshold", "hybridConfig")
      SELECT 'openai_only', 7.0, '{"deepseekForSimpleTasks":true,"openaiForWebSearch":true,"openaiForApprovals":true,"qualityRetryEnabled":true}'::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM "global_settings")
    `);

    console.log('✅ Created global_settings table with default configuration');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "global_settings"`);
    console.log('❌ Dropped global_settings table');
  }
}

