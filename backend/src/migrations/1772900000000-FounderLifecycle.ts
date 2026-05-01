import { MigrationInterface, QueryRunner } from 'typeorm';

export class FounderLifecycle1772900000000 implements MigrationInterface {
  name = 'FounderLifecycle1772900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create evidence_deliverable_links table
    await queryRunner.query(`
      CREATE TABLE "evidence_deliverable_links" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "evidenceItemId" uuid NOT NULL,
        "deliverableMessageId" uuid NOT NULL,
        "usageType" varchar(30) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_evidence_deliverable_links" PRIMARY KEY ("id"),
        CONSTRAINT "FK_edl_evidence" FOREIGN KEY ("evidenceItemId") REFERENCES "evidence_items"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_edl_message" FOREIGN KEY ("deliverableMessageId") REFERENCES "user_agent_chats"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_edl_deliverable" ON "evidence_deliverable_links" ("deliverableMessageId")`);
    await queryRunner.query(`CREATE INDEX "IDX_edl_evidence" ON "evidence_deliverable_links" ("evidenceItemId")`);

    // Create portfolio_comparisons table
    await queryRunner.query(`
      CREATE TABLE "portfolio_comparisons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "workspaceId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "name" varchar(200) NOT NULL,
        "projectIds" jsonb NOT NULL,
        "reportIds" jsonb NOT NULL,
        "recommendation" text,
        "shareToken" varchar(100),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_portfolio_comparisons" PRIMARY KEY ("id"),
        CONSTRAINT "FK_pc_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_pc_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_pc_workspace_created" ON "portfolio_comparisons" ("workspaceId", "createdAt" DESC)`);

    // Add lifecycle fields to projects
    await queryRunner.query(`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "portfolioOrder" integer`);
    await queryRunner.query(`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "lifecycleStatus" jsonb`);

    // Add revalidation fields to validation_reports
    await queryRunner.query(`ALTER TABLE "validation_reports" ADD COLUMN IF NOT EXISTS "isRevalidation" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "validation_reports" ADD COLUMN IF NOT EXISTS "analyticsSnapshot" jsonb`);
    await queryRunner.query(`ALTER TABLE "validation_reports" ADD COLUMN IF NOT EXISTS "previousScore" decimal(3,1)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vr_project_revalidation" ON "validation_reports" ("projectId", "isRevalidation")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_vr_project_revalidation"`);
    await queryRunner.query(`ALTER TABLE "validation_reports" DROP COLUMN IF EXISTS "previousScore"`);
    await queryRunner.query(`ALTER TABLE "validation_reports" DROP COLUMN IF EXISTS "analyticsSnapshot"`);
    await queryRunner.query(`ALTER TABLE "validation_reports" DROP COLUMN IF EXISTS "isRevalidation"`);
    await queryRunner.query(`ALTER TABLE "projects" DROP COLUMN IF EXISTS "lifecycleStatus"`);
    await queryRunner.query(`ALTER TABLE "projects" DROP COLUMN IF EXISTS "portfolioOrder"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "portfolio_comparisons"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "evidence_deliverable_links"`);
  }
}
