import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReasoningToDeliverables1766700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "deliverables" 
      ADD COLUMN IF NOT EXISTS "reasoning" jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "deliverables" 
      DROP COLUMN IF EXISTS "reasoning"
    `);
  }
}
