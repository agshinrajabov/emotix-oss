import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLastReengagementEmailToUser1770217111580 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastReengagementEmail" TIMESTAMP`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "lastReengagementEmail"`);
    }

}
