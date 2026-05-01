import { MigrationInterface, QueryRunner } from "typeorm";

export class MakePackageColumnsNullable1770700000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Make executiveSummary and methodology nullable with defaults
        // Prevents NOT NULL constraint violations when edge-case code paths
        // create packages without all fields populated
        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            ALTER COLUMN "executiveSummary" DROP NOT NULL,
            ALTER COLUMN "executiveSummary" SET DEFAULT '',
            ALTER COLUMN "methodology" DROP NOT NULL,
            ALTER COLUMN "methodology" SET DEFAULT ''
        `);

        // Add 'pending' to status check constraint if one exists
        // (PackageStatus now includes 'pending')
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Fill any NULLs before re-adding constraint
        await queryRunner.query(`
            UPDATE "task_delivery_packages"
            SET "executiveSummary" = '' WHERE "executiveSummary" IS NULL
        `);
        await queryRunner.query(`
            UPDATE "task_delivery_packages"
            SET "methodology" = '' WHERE "methodology" IS NULL
        `);

        await queryRunner.query(`
            ALTER TABLE "task_delivery_packages"
            ALTER COLUMN "executiveSummary" SET NOT NULL,
            ALTER COLUMN "executiveSummary" DROP DEFAULT,
            ALTER COLUMN "methodology" SET NOT NULL,
            ALTER COLUMN "methodology" DROP DEFAULT
        `);
    }
}
