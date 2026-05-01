import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Add Subscriptions Table for Stripe Integration
 * 
 * Purpose:
 * - Track Stripe subscription status
 * - Link users to their subscription plans
 * - Enable billing and usage limit enforcement
 */
export class AddSubscriptionsTable1730200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const subscriptionsExists = await queryRunner.hasTable('subscriptions');
    
    if (!subscriptionsExists) {
      await queryRunner.query(`
        -- Subscriptions table
        CREATE TABLE subscriptions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          
          -- User/Workspace
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          
          -- Stripe IDs
          stripe_customer_id VARCHAR(255) NOT NULL UNIQUE,
          stripe_subscription_id VARCHAR(255) UNIQUE,
          
          -- Plan details
          plan_tier VARCHAR(50) NOT NULL DEFAULT 'free', -- 'free', 'pro', 'team', 'enterprise'
          stripe_price_id VARCHAR(100), -- Stripe Price ID
          
          -- Status
          status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'canceled', 'past_due', 'unpaid', 'incomplete', 'trialing'
          
          -- Billing period
          current_period_start TIMESTAMP,
          current_period_end TIMESTAMP,
          
          -- Cancellation
          cancel_at_period_end BOOLEAN DEFAULT false,
          canceled_at TIMESTAMP,
          trial_end TIMESTAMP,
          
          -- Timestamps
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          -- Unique constraint: one subscription per user/workspace
          UNIQUE(user_id, workspace_id)
        );
      `);
    }
    
    // Detect column names for indexes (schema:sync uses camelCase)
    const subscriptionsColumns = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'subscriptions'
    `);
    const subscriptionsColumnNames = subscriptionsColumns.map((c: { column_name: string }) => c.column_name);
    
    // Map column names: camelCase (from schema:sync) vs snake_case (from migration)
    const stripeCustomerIdCol = subscriptionsColumnNames.includes('stripeCustomerId') 
      ? '"stripeCustomerId"' 
      : 'stripe_customer_id';
    const stripeSubscriptionIdCol = subscriptionsColumnNames.includes('stripeSubscriptionId') 
      ? '"stripeSubscriptionId"' 
      : 'stripe_subscription_id';
    const planTierCol = subscriptionsColumnNames.includes('planTier') 
      ? '"planTier"' 
      : 'plan_tier';
    
    await queryRunner.query(`
      -- Indexes
      CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
      CREATE INDEX IF NOT EXISTS idx_subscriptions_workspace_id ON subscriptions(workspace_id);
      CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer_id ON subscriptions(${stripeCustomerIdCol});
      CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription_id ON subscriptions(${stripeSubscriptionIdCol});
      CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_tier ON subscriptions(${planTierCol});
      CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS subscriptions CASCADE;`);
  }
}

