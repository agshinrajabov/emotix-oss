import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPartialCompletionAndHumanReviews1770300000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add partial completion tracking to task_delivery_packages
        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            ADD COLUMN IF NOT EXISTS "isPartial" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "failedSubtaskCount" int NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "totalSubtaskCount" int NOT NULL DEFAULT 0
        `);

        // Add human reviews applied to deliverables
        await queryRunner.query(`
            ALTER TABLE "deliverables"
            ADD COLUMN IF NOT EXISTS "humanReviewsApplied" jsonb
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            DROP COLUMN IF EXISTS "isPartial",
            DROP COLUMN IF EXISTS "failedSubtaskCount",
            DROP COLUMN IF EXISTS "totalSubtaskCount"
        `);

        await queryRunner.query(`
            ALTER TABLE "deliverables"
            DROP COLUMN IF EXISTS "humanReviewsApplied"
        `);
    }
}
