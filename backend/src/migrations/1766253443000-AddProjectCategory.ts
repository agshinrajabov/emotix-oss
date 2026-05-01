import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProjectCategory1766253443000 implements MigrationInterface {
    name = 'AddProjectCategory1766253443000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add projectCategory column to projects table
        await queryRunner.query(`
            ALTER TABLE "projects" 
            ADD COLUMN IF NOT EXISTS "projectCategory" varchar(50) NULL
        `);
        
        // Add comment for documentation
        await queryRunner.query(`
            COMMENT ON COLUMN "projects"."projectCategory" IS 
            'Project category for deliverable classification: software_development, design_product, academic_research, marketing_campaign, business_strategy, content_creation, data_analysis, general'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "projects" 
            DROP COLUMN IF EXISTS "projectCategory"
        `);
    }
}
