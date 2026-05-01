import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Migration: Add Digital Office fields to projects table
 * 
 * Adds:
 * - dashboardLayout: varchar(50) - stores layout type (startup_mvp, research_lab, etc.)
 * - productAnalysis: jsonb - stores AI analysis results
 * - isAutonomous: boolean - 24/7 mode flag
 * - autonomousCreditBudget: integer - credit limit for autonomous ops
 * - lastAutonomousRun: timestamp - last autonomous run time
 */
export class AddDigitalOfficeFieldsSimple1765702000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add Digital Office columns to projects table
        await queryRunner.query(`
            ALTER TABLE "projects" 
            ADD COLUMN IF NOT EXISTS "dashboardLayout" character varying(50),
            ADD COLUMN IF NOT EXISTS "productAnalysis" jsonb,
            ADD COLUMN IF NOT EXISTS "isAutonomous" boolean DEFAULT false,
            ADD COLUMN IF NOT EXISTS "autonomousCreditBudget" integer,
            ADD COLUMN IF NOT EXISTS "lastAutonomousRun" TIMESTAMP
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "projects" 
            DROP COLUMN IF EXISTS "dashboardLayout",
            DROP COLUMN IF EXISTS "productAnalysis",
            DROP COLUMN IF EXISTS "isAutonomous",
            DROP COLUMN IF EXISTS "autonomousCreditBudget",
            DROP COLUMN IF EXISTS "lastAutonomousRun"
        `);
    }
}
