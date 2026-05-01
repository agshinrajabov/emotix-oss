import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePromoCodeSystem1772900000000 implements MigrationInterface {
  name = 'CreatePromoCodeSystem1772900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      CREATE TYPE "promo_code_discount_type_enum" AS ENUM ('percentage', 'fixed_amount', 'trial_extension')
    `);

    await queryRunner.query(`
      CREATE TYPE "promo_code_duration_enum" AS ENUM ('once', 'repeating', 'forever')
    `);

    await queryRunner.query(`
      CREATE TYPE "promo_code_status_enum" AS ENUM ('active', 'disabled', 'expired')
    `);

    await queryRunner.query(`
      CREATE TYPE "promo_code_sync_status_enum" AS ENUM ('synced', 'pending', 'failed')
    `);

    // Create promo_codes table (camelCase columns — no naming strategy configured)
    await queryRunner.query(`
      CREATE TABLE "promo_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL,
        "discountType" "promo_code_discount_type_enum" NOT NULL,
        "discountValue" decimal(10,2) NOT NULL,
        "discountDuration" "promo_code_duration_enum" NOT NULL,
        "durationInMonths" integer,
        "expiresAt" TIMESTAMP,
        "maxRedemptions" integer,
        "maxPerUser" integer NOT NULL DEFAULT 1,
        "channel" varchar(100) NOT NULL,
        "applicablePlans" jsonb NOT NULL DEFAULT '["starter","pro"]',
        "status" "promo_code_status_enum" NOT NULL DEFAULT 'active',
        "notes" text,
        "stripeCouponId" varchar(255),
        "stripePromotionCodeId" varchar(255),
        "syncStatus" "promo_code_sync_status_enum" NOT NULL DEFAULT 'synced',
        "totalRedemptions" integer NOT NULL DEFAULT 0,
        "totalDiscountGiven" decimal(12,2) NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_promo_codes_code" UNIQUE ("code"),
        CONSTRAINT "PK_promo_codes" PRIMARY KEY ("id")
      )
    `);

    // Create promo_redemptions table
    await queryRunner.query(`
      CREATE TABLE "promo_redemptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "promo_code_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "planTier" varchar(50) NOT NULL,
        "billingPeriod" varchar(20) NOT NULL,
        "originalPrice" decimal(10,2) NOT NULL,
        "discountAmount" decimal(10,2) NOT NULL,
        "finalPrice" decimal(10,2) NOT NULL,
        "stripeSubscriptionId" varchar(255),
        "stripeCheckoutSessionId" varchar(255),
        "redeemedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_promo_redemptions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promo_redemptions_promo_code" FOREIGN KEY ("promo_code_id") REFERENCES "promo_codes"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_promo_redemptions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    // Indexes on promo_codes
    await queryRunner.query(`CREATE INDEX "IDX_promo_codes_status" ON "promo_codes" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_promo_codes_channel" ON "promo_codes" ("channel")`);
    await queryRunner.query(`CREATE INDEX "IDX_promo_codes_expiresAt" ON "promo_codes" ("expiresAt")`);

    // Indexes on promo_redemptions
    await queryRunner.query(`CREATE INDEX "IDX_promo_redemptions_promo_code_id" ON "promo_redemptions" ("promo_code_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_promo_redemptions_user_id" ON "promo_redemptions" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_promo_redemptions_redeemedAt" ON "promo_redemptions" ("redeemedAt")`);

    // Unique constraint: one redemption per user per promo per subscription
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_promo_redemptions_code_user_subscription"
      ON "promo_redemptions" ("promo_code_id", "user_id", "stripeSubscriptionId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_promo_redemptions_code_user_subscription"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_redemptions_redeemedAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_redemptions_user_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_redemptions_promo_code_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_codes_expiresAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_codes_channel"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_promo_codes_status"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "promo_redemptions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promo_codes"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "promo_code_sync_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "promo_code_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "promo_code_duration_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "promo_code_discount_type_enum"`);
  }
}
