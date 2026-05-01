import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Add Credit System Tables
 * 
 * Creates:
 * - user_credits: Tracks credit balances per user/workspace
 * - credit_transactions: Immutable log of all credit movements
 * - credit_config: Global credit system configuration (singleton)
 */
export class AddCreditSystem1735400000000 implements MigrationInterface {
  name = 'AddCreditSystem1735400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create user_credits table (IF NOT EXISTS for idempotency)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user_credits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "workspace_id" uuid,
        "balance" numeric(12,4) NOT NULL DEFAULT 0,
        "subscriptionCredits" numeric(12,4) NOT NULL DEFAULT 0,
        "purchasedCredits" numeric(12,4) NOT NULL DEFAULT 0,
        "rolloverCredits" numeric(12,4) NOT NULL DEFAULT 0,
        "bonusCredits" numeric(12,4) NOT NULL DEFAULT 0,
        "totalCreditsUsed" numeric(12,4) NOT NULL DEFAULT 0,
        "currentPeriodUsage" numeric(12,4) NOT NULL DEFAULT 0,
        "autoRefillEnabled" boolean NOT NULL DEFAULT false,
        "autoRefillThreshold" numeric(12,4),
        "autoRefillAmount" numeric(12,4),
        "autoRefillPackageId" varchar(50),
        "currentPeriodStart" TIMESTAMP,
        "currentPeriodEnd" TIMESTAMP,
        "lastCreditAddition" TIMESTAMP,
        "lastCreditUsage" TIMESTAMP,
        "lowBalanceNotified" boolean NOT NULL DEFAULT false,
        "lowBalanceThreshold" numeric(12,4) NOT NULL DEFAULT 20,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_credits" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_credits_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_user_credits_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE
      )
    `);

    // Create unique index for user/workspace combination (IF NOT EXISTS)
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_user_credits_user_workspace" ON "user_credits" ("user_id", "workspace_id")
    `);

    // Create credit_transactions table (IF NOT EXISTS for idempotency)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credit_transactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "workspace_id" uuid,
        "type" varchar(50) NOT NULL,
        "amount" numeric(12,4) NOT NULL,
        "balanceAfter" numeric(12,4) NOT NULL,
        "description" text NOT NULL,
        "taskId" uuid,
        "agentId" uuid,
        "deliverableId" uuid,
        "stripePaymentIntentId" varchar(255),
        "packageId" varchar(50),
        "amountPaidUsd" numeric(10,2),
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credit_transactions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_credit_transactions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_credit_transactions_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL
      )
    `);

    // Create indexes for credit_transactions (IF NOT EXISTS)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_credit_transactions_user" ON "credit_transactions" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_credit_transactions_workspace" ON "credit_transactions" ("workspace_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_credit_transactions_created" ON "credit_transactions" ("createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_credit_transactions_type" ON "credit_transactions" ("type")`);

    // Create credit_config table (IF NOT EXISTS for idempotency)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credit_config" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "baseCostPerCredit" numeric(10,6) NOT NULL DEFAULT 0.07,
        "marginMultiplier" numeric(5,2) NOT NULL DEFAULT 1.5,
        "subscriptionCredits" jsonb NOT NULL DEFAULT '{"free": 50, "pro": 500, "team": 2000, "enterprise": 10000}',
        "creditPackages" jsonb NOT NULL DEFAULT '[
          {"id": "starter", "name": "Starter", "credits": 50, "priceUsd": 5, "bonusPercent": 0, "active": true},
          {"id": "standard", "name": "Standard", "credits": 110, "priceUsd": 10, "bonusPercent": 10, "popular": true, "active": true},
          {"id": "pro", "name": "Pro", "credits": 300, "priceUsd": 25, "bonusPercent": 20, "active": true},
          {"id": "business", "name": "Business", "credits": 700, "priceUsd": 50, "bonusPercent": 40, "active": true},
          {"id": "enterprise", "name": "Enterprise", "credits": 1600, "priceUsd": 100, "bonusPercent": 60, "active": true}
        ]',
        "subscriptionDiscounts" jsonb NOT NULL DEFAULT '{"free": 0, "pro": 10, "team": 20, "enterprise": 30}',
        "autopilotCredits" jsonb NOT NULL DEFAULT '{"minBalanceToRun": 5, "creditsPerCycle": 2, "maxCyclesPerDay": 12, "pauseOnLowBalance": true, "warningThreshold": 20}',
        "taskCreditCosts" jsonb NOT NULL DEFAULT '{"interview": 10, "survey": 6, "competitorAnalysis": 8, "journeyMap": 5, "persona": 4, "heuristicEvaluation": 7, "wireframe": 6, "informationArchitecture": 5, "mindMap": 3, "flowchart": 4, "chatMessage": 0.2, "aiDirectorCycle": 2, "webSearch": 1}',
        "rolloverConfig" jsonb NOT NULL DEFAULT '{"enabled": true, "maxRolloverPercent": 50, "rolloverExpireDays": 0}',
        "creditSystemEnabled" boolean NOT NULL DEFAULT true,
        "allowCreditPurchases" boolean NOT NULL DEFAULT true,
        "showCreditEstimates" boolean NOT NULL DEFAULT true,
        "enforceCreditsForTasks" boolean NOT NULL DEFAULT true,
        "lastUpdatedBy" varchar(255),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_credit_config" PRIMARY KEY ("id")
      )
    `);

    // Insert default config (only if table is empty)
    await queryRunner.query(`
      INSERT INTO "credit_config" (id)
      SELECT uuid_generate_v4()
      WHERE NOT EXISTS (SELECT 1 FROM "credit_config")
    `);

    console.log('✅ Credit system tables created successfully');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse order
    await queryRunner.query(`DROP TABLE IF EXISTS "credit_config"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_credit_transactions_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_credit_transactions_created"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_credit_transactions_workspace"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_credit_transactions_user"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credit_transactions"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_credits_user_workspace"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_credits"`);

    console.log('✅ Credit system tables dropped successfully');
  }
}

