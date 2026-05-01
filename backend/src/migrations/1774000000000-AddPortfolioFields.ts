import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortfolioFields1774000000000 implements MigrationInterface {
  name = 'AddPortfolioFields1774000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "starred" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "portfolioNotes" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "projects" DROP COLUMN IF EXISTS "portfolioNotes"`);
    await queryRunner.query(`ALTER TABLE "projects" DROP COLUMN IF EXISTS "starred"`);
  }
}
