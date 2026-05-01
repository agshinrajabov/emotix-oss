import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Create ui_designs table
 * 
 * High-fidelity AI-generated UI designs
 * SEPARATE from wireframes - this is for production-ready visual designs
 */
export class CreateUIDesignsTable1765000000000 implements MigrationInterface {
  name = 'CreateUIDesignsTable1765000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create ui_designs table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ui_designs" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "taskId" uuid,
        "agentId" uuid NOT NULL,
        "projectId" uuid NOT NULL,
        "workspaceId" uuid NOT NULL,
        "screenName" varchar(255) NOT NULL,
        "screenType" varchar(50) NOT NULL,
        "style" varchar(50) NOT NULL,
        "deviceType" varchar(50) NOT NULL,
        "darkMode" boolean DEFAULT false,
        "content" text NOT NULL,
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "status" varchar(50) DEFAULT 'generated',
        "copyCount" integer DEFAULT 0,
        "exportCount" integer DEFAULT 0,
        "createdAt" timestamp DEFAULT now(),
        "updatedAt" timestamp DEFAULT now(),
        CONSTRAINT "fk_ui_designs_task" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_ui_designs_agent" FOREIGN KEY ("agentId") REFERENCES "agents"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_ui_designs_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_ui_designs_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE
      )
    `);

    // Create indexes for performance
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_task" ON "ui_designs" ("taskId")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_agent" ON "ui_designs" ("agentId")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_project" ON "ui_designs" ("projectId")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_workspace" ON "ui_designs" ("workspaceId")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_style" ON "ui_designs" ("style")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_ui_designs_screen_type" ON "ui_designs" ("screenType")
    `);

    console.log('✅ Created ui_designs table with indexes');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_screen_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_style"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_workspace"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_project"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_agent"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ui_designs_task"`);
    
    // Drop table
    await queryRunner.query(`DROP TABLE IF EXISTS "ui_designs"`);

    console.log('✅ Dropped ui_designs table');
  }
}

