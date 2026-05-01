import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRelatedDeliverablesColumn1734696164000 implements MigrationInterface {
  name = 'AddRelatedDeliverablesColumn1734696164000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "task_delivery_packages" 
      ADD COLUMN IF NOT EXISTS "relatedDeliverables" jsonb DEFAULT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "task_delivery_packages" 
      DROP COLUMN IF EXISTS "relatedDeliverables"
    `);
  }
}
