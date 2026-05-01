import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMarketValidation1772800000000 implements MigrationInterface {
  name = 'CreateMarketValidation1772800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create validation_reports table
    await queryRunner.query(`
      CREATE TABLE "validation_reports" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "workspaceId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "ideaDescription" text NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "overallScore" decimal(3,1),
        "overallLabel" varchar(20),
        "scores" jsonb,
        "recommendations" jsonb,
        "evidenceStats" jsonb,
        "searchQueries" jsonb,
        "executionTimeMs" integer,
        "version" integer NOT NULL DEFAULT 1,
        "parentReportId" uuid,
        "shareToken" varchar(100),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_validation_reports" PRIMARY KEY ("id"),
        CONSTRAINT "FK_validation_reports_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_validation_reports_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_validation_reports_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_validation_reports_parent" FOREIGN KEY ("parentReportId") REFERENCES "validation_reports"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_validation_reports_project_created" ON "validation_reports" ("projectId", "createdAt" DESC)`);
    await queryRunner.query(`CREATE INDEX "IDX_validation_reports_workspace_created" ON "validation_reports" ("workspaceId", "createdAt" DESC)`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_validation_reports_share_token" ON "validation_reports" ("shareToken") WHERE "shareToken" IS NOT NULL`);

    // Create evidence_items table
    await queryRunner.query(`
      CREATE TABLE "evidence_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "reportId" uuid NOT NULL,
        "sourceCategory" varchar(50) NOT NULL,
        "sourceUrl" text NOT NULL,
        "sourceTitle" varchar(500) NOT NULL,
        "snippet" text NOT NULL,
        "publishedAt" TIMESTAMP,
        "sentiment" varchar(20) NOT NULL,
        "relevanceScore" decimal(3,2) NOT NULL,
        "evidenceType" varchar(30) NOT NULL,
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_evidence_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_evidence_items_report" FOREIGN KEY ("reportId") REFERENCES "validation_reports"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_evidence_items_report" ON "evidence_items" ("reportId")`);
    await queryRunner.query(`CREATE INDEX "IDX_evidence_items_source_report" ON "evidence_items" ("sourceCategory", "reportId")`);

    // Create market_watches table
    await queryRunner.query(`
      CREATE TABLE "market_watches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "workspaceId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "backgroundAgentId" uuid,
        "ideaDescription" text NOT NULL,
        "schedule" varchar(50) NOT NULL DEFAULT '0 9 * * 1',
        "frequency" varchar(20) NOT NULL DEFAULT 'weekly',
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "lastRunAt" TIMESTAMP,
        "nextRunAt" TIMESTAMP,
        "totalRuns" integer NOT NULL DEFAULT 0,
        "alertPreferences" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_market_watches" PRIMARY KEY ("id"),
        CONSTRAINT "FK_market_watches_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_market_watches_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_market_watches_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_market_watches_agent" FOREIGN KEY ("backgroundAgentId") REFERENCES "background_agents"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_market_watches_workspace_status" ON "market_watches" ("workspaceId", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_market_watches_project" ON "market_watches" ("projectId")`);

    // Create market_alerts table
    await queryRunner.query(`
      CREATE TABLE "market_alerts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "marketWatchId" uuid NOT NULL,
        "reportId" uuid NOT NULL,
        "alertType" varchar(30) NOT NULL,
        "severity" varchar(20) NOT NULL,
        "title" varchar(200) NOT NULL,
        "description" text NOT NULL,
        "evidenceIds" jsonb,
        "previousValue" jsonb,
        "currentValue" jsonb,
        "status" varchar(20) NOT NULL DEFAULT 'unread',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_market_alerts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_market_alerts_watch" FOREIGN KEY ("marketWatchId") REFERENCES "market_watches"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_market_alerts_report" FOREIGN KEY ("reportId") REFERENCES "validation_reports"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_market_alerts_watch_status_created" ON "market_alerts" ("marketWatchId", "status", "createdAt" DESC)`);

    // Add marketContext column to projects table
    await queryRunner.query(`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "marketContext" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "projects" DROP COLUMN IF EXISTS "marketContext"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "market_alerts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "market_watches"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "evidence_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "validation_reports"`);
  }
}
