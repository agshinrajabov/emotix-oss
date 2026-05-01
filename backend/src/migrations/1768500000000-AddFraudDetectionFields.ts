import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🛡️ ADD FRAUD DETECTION FIELDS TO USERS TABLE
 * 
 * Adds fields for multi-account abuse prevention:
 * - ipHistory: Track IPs used during login/register
 * - deviceFingerprints: Device fingerprint tracking
 * - fraudScore: 0-100 suspicion score
 * - fraudFlags: Array of detected fraud indicators
 * - registrationIp: IP at signup
 * - registrationFingerprint: Device ID at signup
 */
export class AddFraudDetectionFields1768500000000 implements MigrationInterface {
  name = 'AddFraudDetectionFields1768500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add IP History column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "ipHistory" jsonb DEFAULT '[]'
    `);

    // Add Device Fingerprints column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "deviceFingerprints" jsonb DEFAULT '[]'
    `);

    // Add Fraud Score column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "fraudScore" integer DEFAULT 0
    `);

    // Add Fraud Flags column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "fraudFlags" jsonb
    `);

    // Add Registration IP column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "registrationIp" varchar(255)
    `);

    // Add Registration Fingerprint column
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD COLUMN IF NOT EXISTS "registrationFingerprint" varchar(255)
    `);

    // Create index on fraudScore for fast SuperAdmin queries
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_fraudScore" 
      ON "users" ("fraudScore") 
      WHERE "fraudScore" > 0
    `);

    // Create index on registrationIp for IP cluster detection
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_registrationIp" 
      ON "users" ("registrationIp") 
      WHERE "registrationIp" IS NOT NULL
    `);

    console.log('✅ Fraud detection fields added to users table');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_registrationIp"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_fraudScore"`);

    // Drop columns
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "registrationFingerprint"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "registrationIp"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "fraudFlags"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "fraudScore"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "deviceFingerprints"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "ipHistory"`);

    console.log('✅ Fraud detection fields removed from users table');
  }
}
