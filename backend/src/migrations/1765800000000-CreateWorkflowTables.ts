import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWorkflowTables1765800000000 implements MigrationInterface {
  name = 'CreateWorkflowTables1765800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create workflow_templates table
    await queryRunner.query(`
      CREATE TABLE "workflow_templates" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(200) NOT NULL,
        "description" text,
        "workspaceId" uuid,
        "nodes" jsonb NOT NULL DEFAULT '[]',
        "edges" jsonb NOT NULL DEFAULT '[]',
        "category" varchar(50),
        "isDefault" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "usageCount" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workflow_templates" PRIMARY KEY ("id"),
        CONSTRAINT "FK_workflow_templates_workspace" FOREIGN KEY ("workspaceId") 
          REFERENCES "workspaces"("id") ON DELETE CASCADE
      )
    `);

    // Create workflow_executions table
    await queryRunner.query(`
      CREATE TABLE "workflow_executions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "templateId" uuid,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "nodes" jsonb NOT NULL DEFAULT '[]',
        "edges" jsonb NOT NULL DEFAULT '[]',
        "nodeStates" jsonb NOT NULL DEFAULT '{}',
        "context" jsonb NOT NULL DEFAULT '{}',
        "activeNodeIds" text,
        "pausedAtNodeId" uuid,
        "pauseReason" text,
        "stats" jsonb NOT NULL DEFAULT '{}',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "startedAt" TIMESTAMP,
        "completedAt" TIMESTAMP,
        "startedByUserId" uuid,
        CONSTRAINT "PK_workflow_executions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_workflow_executions_project" FOREIGN KEY ("projectId") 
          REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_workflow_executions_template" FOREIGN KEY ("templateId") 
          REFERENCES "workflow_templates"("id") ON DELETE SET NULL
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_templates_workspace" ON "workflow_templates" ("workspaceId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_templates_category" ON "workflow_templates" ("category")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_templates_isActive" ON "workflow_templates" ("isActive")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_executions_project" ON "workflow_executions" ("projectId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_executions_status" ON "workflow_executions" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_workflow_executions_template" ON "workflow_executions" ("templateId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_executions_template"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_executions_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_executions_project"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_templates_isActive"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_templates_category"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_workflow_templates_workspace"`);
    
    // Drop tables
    await queryRunner.query(`DROP TABLE IF EXISTS "workflow_executions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "workflow_templates"`);
  }
}
