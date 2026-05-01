import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDeliverableVersionsAndProjectInsights1770600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create deliverable_versions table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "deliverable_versions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "deliverableId" uuid NOT NULL,
        "version" integer NOT NULL,
        "content" jsonb NOT NULL,
        "changeType" varchar NOT NULL,
        "changeDescription" varchar,
        "changedBy" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_deliverable_versions_deliverable" FOREIGN KEY ("deliverableId")
          REFERENCES "deliverables"("id") ON DELETE CASCADE
      )
    `);

    // Create project_insights table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "project_insights" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "toolName" varchar NOT NULL,
        "deliverableId" uuid,
        "summary" text NOT NULL,
        "keyFindings" jsonb NOT NULL DEFAULT '[]',
        "recommendations" jsonb NOT NULL DEFAULT '[]',
        "confidence" varchar NOT NULL DEFAULT 'medium',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_project_insights_project" FOREIGN KEY ("projectId")
          REFERENCES "projects"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "project_insights"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "deliverable_versions"`);
  }
}
