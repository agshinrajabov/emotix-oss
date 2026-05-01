import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDynamicSectionsToPackage1770217500000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add missing columns to task_delivery_packages
        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            ADD COLUMN IF NOT EXISTS "dynamicSections" jsonb,
            ADD COLUMN IF NOT EXISTS "metadata" jsonb,
            ADD COLUMN IF NOT EXISTS "deploymentUrl" varchar(500),
            ADD COLUMN IF NOT EXISTS "deploymentStatus" varchar(20),
            ADD COLUMN IF NOT EXISTS "deploymentSubdomain" varchar(100)
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            DROP COLUMN IF EXISTS "dynamicSections",
            DROP COLUMN IF EXISTS "metadata",
            DROP COLUMN IF EXISTS "deploymentUrl",
            DROP COLUMN IF EXISTS "deploymentStatus",
            DROP COLUMN IF EXISTS "deploymentSubdomain"
        `);
    }
}
