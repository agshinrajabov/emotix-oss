import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreditRedesign1772700000000 implements MigrationInterface {
  name = 'CreditRedesign1772700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Create credit_top_ups table
    await queryRunner.query(`
      CREATE TABLE "credit_top_ups" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "purchasedAmount" integer NOT NULL,
        "remainingAmount" integer NOT NULL,
        "priceUsd" decimal(8,2) NOT NULL,
        "stripePaymentIntentId" varchar(255) NOT NULL,
        "purchaseDate" TIMESTAMP NOT NULL,
        "expiryDate" TIMESTAMP NOT NULL,
        "expired" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credit_top_ups" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_credit_top_ups_stripe" UNIQUE ("stripePaymentIntentId"),
        CONSTRAINT "FK_credit_top_ups_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_credit_top_ups_user_expired_date" ON "credit_top_ups" ("user_id", "expired", "purchaseDate")
    `);

    // 2. Merge dual-pool credits: for each user with multiple records, sum into one
    // First, find users with multiple credit records
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id, user_id,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY
            CASE WHEN workspace_id IS NOT NULL THEN 0 ELSE 1 END, "createdAt" ASC
          ) as rn
        FROM user_credits
      ),
      duplicates AS (
        SELECT uc.id, uc.user_id
        FROM user_credits uc
        JOIN ranked r ON r.id = uc.id
        WHERE r.rn > 1
      ),
      sums AS (
        SELECT d.user_id,
          SUM(uc.balance) as extra_balance,
          SUM(uc."subscriptionCredits") as extra_sub,
          SUM(uc."purchasedCredits") as extra_purchased,
          SUM(uc."rolloverCredits") as extra_rollover,
          SUM(uc."bonusCredits") as extra_bonus,
          SUM(uc."totalCreditsUsed") as extra_used,
          SUM(uc."currentPeriodUsage") as extra_usage
        FROM duplicates d
        JOIN user_credits uc ON uc.id = d.id
        GROUP BY d.user_id
      )
      UPDATE user_credits uc SET
        balance = uc.balance + COALESCE(s.extra_balance, 0),
        "subscriptionCredits" = uc."subscriptionCredits" + COALESCE(s.extra_sub, 0),
        "purchasedCredits" = uc."purchasedCredits" + COALESCE(s.extra_purchased, 0),
        "rolloverCredits" = uc."rolloverCredits" + COALESCE(s.extra_rollover, 0),
        "bonusCredits" = uc."bonusCredits" + COALESCE(s.extra_bonus, 0),
        "totalCreditsUsed" = uc."totalCreditsUsed" + COALESCE(s.extra_used, 0),
        "currentPeriodUsage" = uc."currentPeriodUsage" + COALESCE(s.extra_usage, 0)
      FROM sums s
      JOIN ranked r ON r.user_id = s.user_id AND r.rn = 1
      WHERE uc.id = r.id AND uc.user_id = s.user_id
    `);

    // Delete duplicate records (keep the primary one, rn=1)
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id, user_id,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY
            CASE WHEN workspace_id IS NOT NULL THEN 0 ELSE 1 END, "createdAt" ASC
          ) as rn
        FROM user_credits
      )
      DELETE FROM user_credits WHERE id IN (
        SELECT id FROM ranked WHERE rn > 1
      )
    `);

    // 3. Drop old unique constraint and workspace column
    // First find and drop the existing index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_user_credits_user_workspace"
    `);

    // Drop any unique constraints involving workspace_id
    await queryRunner.query(`
      DO $$
      DECLARE
        r RECORD;
      BEGIN
        FOR r IN (
          SELECT conname FROM pg_constraint
          WHERE conrelid = 'user_credits'::regclass
          AND contype = 'u'
          AND array_length(conkey, 1) > 1
        ) LOOP
          EXECUTE 'ALTER TABLE user_credits DROP CONSTRAINT ' || r.conname;
        END LOOP;
      END $$;
    `);

    // 4. Add new columns before dropping workspace (so migration is safe)
    await queryRunner.query(`
      ALTER TABLE "user_credits"
        ADD COLUMN IF NOT EXISTS "dailyBonusRemaining" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "dailyBonusLastReset" TIMESTAMP,
        ADD COLUMN IF NOT EXISTS "planTier" varchar(20) NOT NULL DEFAULT 'free'
    `);

    // 5. Convert decimal balances to integers using CEIL (so users gain slightly)
    await queryRunner.query(`
      UPDATE "user_credits" SET
        balance = CEIL(balance),
        "subscriptionCredits" = CEIL("subscriptionCredits"),
        "rolloverCredits" = CEIL("rolloverCredits"),
        "bonusCredits" = CEIL("bonusCredits"),
        "totalCreditsUsed" = CEIL("totalCreditsUsed"),
        "currentPeriodUsage" = CEIL("currentPeriodUsage")
    `);

    // 6. Alter column types from decimal to integer
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "balance" TYPE integer USING "balance"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "subscriptionCredits" TYPE integer USING "subscriptionCredits"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "rolloverCredits" TYPE integer USING "rolloverCredits"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "bonusCredits" TYPE integer USING "bonusCredits"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "totalCreditsUsed" TYPE integer USING "totalCreditsUsed"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "currentPeriodUsage" TYPE integer USING "currentPeriodUsage"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "lowBalanceThreshold" TYPE integer USING COALESCE("lowBalanceThreshold"::integer, 10)`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "autoRefillThreshold" TYPE integer USING "autoRefillThreshold"::integer`);
    await queryRunner.query(`ALTER TABLE "user_credits" ALTER COLUMN "autoRefillAmount" TYPE integer USING "autoRefillAmount"::integer`);

    // 7. Drop workspace_id column and purchasedCredits
    await queryRunner.query(`ALTER TABLE "user_credits" DROP COLUMN IF EXISTS "workspace_id"`);
    await queryRunner.query(`ALTER TABLE "user_credits" DROP COLUMN IF EXISTS "purchasedCredits"`);

    // 8. Add unique constraint on user_id only
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_user_credits_user_id" ON "user_credits" ("user_id")
    `);

    // 9. Update subscription planTier values
    await queryRunner.query(`UPDATE "subscriptions" SET "planTier" = 'starter' WHERE "planTier" = 'pro'`);
    await queryRunner.query(`UPDATE "subscriptions" SET "planTier" = 'pro' WHERE "planTier" = 'team'`);
    await queryRunner.query(`UPDATE "subscriptions" SET "planTier" = 'pro' WHERE "planTier" = 'enterprise'`);

    // 10. Sync planTier on user_credits from subscriptions
    await queryRunner.query(`
      UPDATE "user_credits" uc SET "planTier" = COALESCE(
        (SELECT s."planTier" FROM "subscriptions" s
         WHERE s."user_id" = uc."user_id"
         AND s."status" = 'active'
         LIMIT 1),
        'free'
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse migration (best-effort — data merge is not fully reversible)
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_credits_user_id"`);
    await queryRunner.query(`ALTER TABLE "user_credits" ADD COLUMN IF NOT EXISTS "workspace_id" uuid`);
    await queryRunner.query(`ALTER TABLE "user_credits" ADD COLUMN IF NOT EXISTS "purchasedCredits" decimal(12,4) DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "user_credits" DROP COLUMN IF EXISTS "dailyBonusRemaining"`);
    await queryRunner.query(`ALTER TABLE "user_credits" DROP COLUMN IF EXISTS "dailyBonusLastReset"`);
    await queryRunner.query(`ALTER TABLE "user_credits" DROP COLUMN IF EXISTS "planTier"`);

    // Revert subscription tiers
    await queryRunner.query(`UPDATE "subscriptions" SET "planTier" = 'team' WHERE "planTier" = 'pro' AND "stripePriceId" IS NOT NULL`);
    await queryRunner.query(`UPDATE "subscriptions" SET "planTier" = 'pro' WHERE "planTier" = 'starter'`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_credit_top_ups_user_expired_date"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credit_top_ups"`);
  }
}
