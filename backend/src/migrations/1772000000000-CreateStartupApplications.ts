import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStartupApplications1772000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "startup_applications" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "founderName" varchar NOT NULL,
        "email" varchar NOT NULL,
        "startupName" varchar NOT NULL,
        "websiteUrl" varchar,
        "stage" varchar NOT NULL,
        "industry" varchar NOT NULL,
        "teamSize" varchar NOT NULL,
        "description" text NOT NULL,
        "challenge" text NOT NULL,
        "referralSource" varchar NOT NULL,
        "status" varchar NOT NULL DEFAULT 'pending',
        "creditGrantStatus" varchar NOT NULL DEFAULT 'not_applicable',
        "rejectionReason" varchar,
        "reviewedByAdminId" varchar,
        "reviewedByAdminName" varchar,
        "reviewedAt" TIMESTAMP,
        "linkedUserId" varchar,
        "pendingEmailJobId" varchar,
        "approvedAt" TIMESTAMP,
        "submissionIp" varchar,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    // Unique index: one application per email
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_startup_applications_email"
        ON "startup_applications" ("email")
    `);

    // Filter by status
    await queryRunner.query(`
      CREATE INDEX "IDX_startup_applications_status"
        ON "startup_applications" ("status")
    `);

    // Auth service check for pending grants
    await queryRunner.query(`
      CREATE INDEX "IDX_startup_applications_credit_grant"
        ON "startup_applications" ("email", "creditGrantStatus")
        WHERE "creditGrantStatus" = 'pending'
    `);

    // Superadmin default sort
    await queryRunner.query(`
      CREATE INDEX "IDX_startup_applications_created_at"
        ON "startup_applications" ("createdAt" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_startup_applications_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_startup_applications_credit_grant"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_startup_applications_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_startup_applications_email"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "startup_applications"`);
  }
}
