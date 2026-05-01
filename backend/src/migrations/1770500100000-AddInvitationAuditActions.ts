import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInvitationAuditActions1770500100000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "admin_action_enum" ADD VALUE IF NOT EXISTS 'invitation_sent';`);
    await queryRunner.query(`ALTER TYPE "admin_action_enum" ADD VALUE IF NOT EXISTS 'invitation_bulk_sent';`);
    await queryRunner.query(`ALTER TYPE "admin_action_enum" ADD VALUE IF NOT EXISTS 'invitation_resent';`);
    await queryRunner.query(`ALTER TYPE "admin_action_enum" ADD VALUE IF NOT EXISTS 'invitation_revoked';`);
    await queryRunner.query(`ALTER TYPE "admin_action_enum" ADD VALUE IF NOT EXISTS 'verification_code_resent';`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL doesn't support removing individual enum values
    // This would require recreating the type, which is destructive
    // Left as no-op for safety
  }
}
