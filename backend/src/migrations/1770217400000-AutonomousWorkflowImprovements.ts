import { MigrationInterface, QueryRunner } from "typeorm";

export class AutonomousWorkflowImprovements1770217400000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Create AI Director Memory table for persistence
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "ai_director_memories" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "workspaceId" uuid NOT NULL,
                "recentDecisions" jsonb NOT NULL DEFAULT '[]',
                "agentInsights" jsonb NOT NULL DEFAULT '[]',
                "projectContext" jsonb NOT NULL DEFAULT '[]',
                "currentApproach" varchar NOT NULL DEFAULT 'thorough',
                "lastCycleSummary" text,
                "cycleCount" integer NOT NULL DEFAULT 0,
                "learningMetrics" jsonb NOT NULL DEFAULT '{}',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_ai_director_memories" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_ai_director_memories_workspace" UNIQUE ("workspaceId")
            )
        `);

        // 2. Create Tool Effectiveness Analytics table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "tool_effectiveness_analytics" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "workspaceId" uuid NOT NULL,
                "toolName" varchar(100) NOT NULL,
                "totalExecutions" integer NOT NULL DEFAULT 0,
                "successfulExecutions" integer NOT NULL DEFAULT 0,
                "failedExecutions" integer NOT NULL DEFAULT 0,
                "avgQualityScore" decimal(5,2) NOT NULL DEFAULT 0,
                "avgPredictedQuality" decimal(5,2) NOT NULL DEFAULT 0,
                "predictionAccuracy" decimal(5,2) NOT NULL DEFAULT 0,
                "avgCostPerExecution" decimal(10,4) NOT NULL DEFAULT 0,
                "totalCost" decimal(10,4) NOT NULL DEFAULT 0,
                "avgExecutionTimeMs" integer NOT NULL DEFAULT 0,
                "minExecutionTimeMs" integer NOT NULL DEFAULT 0,
                "maxExecutionTimeMs" integer NOT NULL DEFAULT 0,
                "totalRetries" integer NOT NULL DEFAULT 0,
                "avgRetriesPerExecution" decimal(5,2) NOT NULL DEFAULT 0,
                "successRateByTaskType" jsonb NOT NULL DEFAULT '{}',
                "qualityDistribution" jsonb NOT NULL DEFAULT '{}',
                "dailyMetrics" jsonb NOT NULL DEFAULT '[]',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_tool_effectiveness_analytics" PRIMARY KEY ("id")
            )
        `);

        // Add indexes for tool effectiveness analytics
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_tool_effectiveness_workspace_tool"
            ON "tool_effectiveness_analytics" ("workspaceId", "toolName")
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_tool_effectiveness_tool"
            ON "tool_effectiveness_analytics" ("toolName")
        `);

        // 3. Add new columns to workflow_templates for auto-generation
        await queryRunner.query(`
            ALTER TABLE "workflow_templates"
            ADD COLUMN IF NOT EXISTS "source" varchar DEFAULT 'manual',
            ADD COLUMN IF NOT EXISTS "sourceCycleId" uuid,
            ADD COLUMN IF NOT EXISTS "sourceProjectId" uuid,
            ADD COLUMN IF NOT EXISTS "tags" text DEFAULT '',
            ADD COLUMN IF NOT EXISTS "metrics" jsonb DEFAULT '{}',
            ADD COLUMN IF NOT EXISTS "popularity" integer DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "isPublic" boolean DEFAULT false,
            ADD COLUMN IF NOT EXISTS "requirements" jsonb DEFAULT '{}',
            ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1,
            ADD COLUMN IF NOT EXISTS "previousVersionId" uuid
        `);

        // Add indexes for workflow templates
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_workflow_templates_public"
            ON "workflow_templates" ("isPublic")
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_workflow_templates_popularity"
            ON "workflow_templates" ("popularity")
        `);

        // 4. Add task-type quality thresholds and retry config to credit_config
        await queryRunner.query(`
            ALTER TABLE "credit_config"
            ADD COLUMN IF NOT EXISTS "taskTypeQualityThresholds" jsonb DEFAULT '{
                "default": 70,
                "interview": 75,
                "survey": 70,
                "competitorAnalysis": 75,
                "journeyMap": 70,
                "persona": 70,
                "heuristicEvaluation": 80,
                "wireframe": 65,
                "uiDesign": 70,
                "informationArchitecture": 75,
                "mindMap": 60,
                "flowchart": 65,
                "analysis": 70,
                "exploration": 55,
                "validation": 80
            }'::jsonb,
            ADD COLUMN IF NOT EXISTS "autonomousRetryConfig" jsonb DEFAULT '{
                "enabled": true,
                "maxRetries": 3,
                "baseDelayMs": 5000,
                "maxDelayMs": 60000,
                "backoffMultiplier": 2,
                "retryableErrors": ["timeout", "rate_limit", "temporary_failure", "network_error", "ai_service_unavailable"]
            }'::jsonb
        `);

        // 5. Add goal achievement tracking to workspace autonomousGoals
        // This enhances the existing autonomousGoals field
        await queryRunner.query(`
            UPDATE "workspaces"
            SET "autonomousGoals" = COALESCE("autonomousGoals", '{}'::jsonb) || '{
                "visualizationData": {
                    "progressHistory": [],
                    "milestones": [],
                    "estimatedCompletionDate": null
                }
            }'::jsonb
            WHERE "autonomousGoals" IS NOT NULL
            AND NOT ("autonomousGoals" ? 'visualizationData')
        `);

        // 6. Add template generation tracking to autonomous_cycles
        await queryRunner.query(`
            ALTER TABLE "autonomous_cycles"
            ADD COLUMN IF NOT EXISTS "templateGenerated" boolean DEFAULT false,
            ADD COLUMN IF NOT EXISTS "generatedTemplateId" uuid
        `);

        // Add index for finding cycles ready for template generation
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_autonomous_cycles_template"
            ON "autonomous_cycles" ("status", "templateGenerated", "completedAt")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove tool effectiveness analytics
        await queryRunner.query(`DROP TABLE IF EXISTS "tool_effectiveness_analytics"`);

        // Remove AI director memories
        await queryRunner.query(`DROP TABLE IF EXISTS "ai_director_memories"`);

        // Remove new columns from workflow_templates
        await queryRunner.query(`
            ALTER TABLE "workflow_templates"
            DROP COLUMN IF EXISTS "source",
            DROP COLUMN IF EXISTS "sourceCycleId",
            DROP COLUMN IF EXISTS "sourceProjectId",
            DROP COLUMN IF EXISTS "tags",
            DROP COLUMN IF EXISTS "metrics",
            DROP COLUMN IF EXISTS "popularity",
            DROP COLUMN IF EXISTS "isPublic",
            DROP COLUMN IF EXISTS "requirements",
            DROP COLUMN IF EXISTS "version",
            DROP COLUMN IF EXISTS "previousVersionId"
        `);

        // Remove new columns from credit_config
        await queryRunner.query(`
            ALTER TABLE "credit_config"
            DROP COLUMN IF EXISTS "taskTypeQualityThresholds",
            DROP COLUMN IF EXISTS "autonomousRetryConfig"
        `);

        // Remove new columns from autonomous_cycles
        await queryRunner.query(`
            ALTER TABLE "autonomous_cycles"
            DROP COLUMN IF EXISTS "templateGenerated",
            DROP COLUMN IF EXISTS "generatedTemplateId"
        `);

        // Drop index
        await queryRunner.query(`
            DROP INDEX IF EXISTS "IDX_autonomous_cycles_template"
        `);
    }
}
