import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Add Cost Tracking and SuperAdmin Foundation
 * 
 * Purpose:
 * 1. Track all OpenAI API usage (tokens, cost, model)
 * 2. Monitor user quotas and usage patterns
 * 3. Enable SuperAdmin cost analytics
 * 4. Prepare for Stripe integration
 */
export class AddCostTrackingAndSuperAdmin1730100000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ============================================
    // 1. API Usage Logs (Every OpenAI call tracked)
    // ============================================
    
    // Check if table already exists (from schema:sync)
    const tableExists = await queryRunner.hasTable('api_usage_logs');
    
    // Column name mapping: Entity uses camelCase, migration uses snake_case
    let columnNames: Record<string, string> = {
      createdAt: 'created_at',
      apiType: 'api_type',
      user: 'user_id',
      workspace: 'workspace_id',
      agent: 'agent_id',
      task: 'task_id',
      inputTokens: 'input_tokens',
      outputTokens: 'output_tokens',
      totalTokens: 'total_tokens',
      inputCost: 'input_cost',
      outputCost: 'output_cost',
      totalCost: 'total_cost',
      requestData: 'request_data',
      responseData: 'response_data',
      executionTimeMs: 'execution_time_ms',
      errorMessage: 'error_message',
    };
    
    if (tableExists) {
      // Check actual column names in database (schema:sync uses camelCase)
      const columns = await queryRunner.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'api_usage_logs'
      `);
      
      const dbColumns = columns.map((c: { column_name: string }) => c.column_name);
      
      // Detect naming strategy: if camelCase columns exist, use them; otherwise use snake_case
      if (dbColumns.includes('apiType')) {
        // Use camelCase (schema:sync naming)
        columnNames = {
          createdAt: '"createdAt"',
          apiType: '"apiType"',
          user: 'user_id',
          workspace: 'workspace_id',
          agent: 'agent_id',
          task: 'task_id',
          inputTokens: '"inputTokens"',
          outputTokens: '"outputTokens"',
          totalTokens: '"totalTokens"',
          inputCost: '"inputCost"',
          outputCost: '"outputCost"',
          totalCost: '"totalCost"',
          requestData: '"requestData"',
          responseData: '"responseData"',
          executionTimeMs: '"executionTimeMs"',
          errorMessage: '"errorMessage"',
          model: '"model"',
          endpoint: '"endpoint"',
          status: '"status"',
        };
      }
    } else {
      await queryRunner.query(`
      CREATE TABLE api_usage_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        
        -- User/Workspace tracking
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
        agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
        task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
        
        -- API Call details
        api_type VARCHAR(50) NOT NULL, -- 'chat', 'embedding', 'tool_call'
        model VARCHAR(100) NOT NULL, -- 'gpt-4o', 'gpt-4o-mini', 'text-embedding-3-small'
        endpoint VARCHAR(255) NOT NULL, -- '/chat/completions', '/embeddings'
        
        -- Token usage
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        
        -- Cost calculation (in USD)
        input_cost DECIMAL(10, 6) NOT NULL DEFAULT 0,
        output_cost DECIMAL(10, 6) NOT NULL DEFAULT 0,
        total_cost DECIMAL(10, 6) NOT NULL DEFAULT 0,
        
        -- Request metadata
        request_data JSONB, -- Original request (sanitized)
        response_data JSONB, -- Response metadata
        execution_time_ms INTEGER, -- How long the call took
        
        -- Status
        status VARCHAR(50) NOT NULL DEFAULT 'success', -- 'success', 'error', 'rate_limited'
        error_message TEXT,
        
        -- Timestamps
        created_at TIMESTAMP DEFAULT NOW()
      );
      `);
    }
    
    // Create indexes (with correct column names based on what exists)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_user_id ON api_usage_logs(${columnNames.user});
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_workspace_id ON api_usage_logs(${columnNames.workspace});
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_created_at ON api_usage_logs(${columnNames.createdAt});
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_model ON api_usage_logs(${columnNames.model || 'model'});
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_api_type ON api_usage_logs(${columnNames.apiType});
      CREATE INDEX IF NOT EXISTS idx_api_usage_logs_status ON api_usage_logs(${columnNames.status || 'status'});
    `);

    // ============================================
    // 2. User Quotas (Current period usage)
    // ============================================
    const userQuotasExists = await queryRunner.hasTable('user_quotas');
    
    if (!userQuotasExists) {
      await queryRunner.query(`
        CREATE TABLE user_quotas (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          
          -- User/Workspace
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          
          -- Current period (resets monthly)
          period_start TIMESTAMP NOT NULL,
          period_end TIMESTAMP NOT NULL,
          
          -- Usage counters
          tasks_used INTEGER NOT NULL DEFAULT 0,
          tokens_used BIGINT NOT NULL DEFAULT 0,
          chat_messages_used INTEGER NOT NULL DEFAULT 0,
          api_calls_used INTEGER NOT NULL DEFAULT 0,
          agents_created INTEGER NOT NULL DEFAULT 0,
          projects_created INTEGER NOT NULL DEFAULT 0,
          
          -- Cost tracking (for SuperAdmin)
          total_cost_usd DECIMAL(10, 2) NOT NULL DEFAULT 0,
          
          -- Timestamps
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          UNIQUE(user_id, workspace_id, period_start)
        );
      `);
    }
    
    // Detect column names for indexes
    const userQuotasColumns = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'user_quotas'
    `);
    const userQuotasColumnNames = userQuotasColumns.map((c: { column_name: string }) => c.column_name);
    
    const periodStartCol = userQuotasColumnNames.includes('periodStart') ? '"periodStart"' : 'period_start';
    const periodEndCol = userQuotasColumnNames.includes('periodEnd') ? '"periodEnd"' : 'period_end';
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_user_quotas_user_id ON user_quotas(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_quotas_workspace_id ON user_quotas(workspace_id);
      CREATE INDEX IF NOT EXISTS idx_user_quotas_period ON user_quotas(${periodStartCol}, ${periodEndCol});
    `);

    // ============================================
    // 3. Cost Metrics (Aggregated analytics)
    // ============================================
    const costMetricsExists = await queryRunner.hasTable('cost_metrics');
    
    if (!costMetricsExists) {
      await queryRunner.query(`
        CREATE TABLE cost_metrics (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          
          -- Aggregation level
          metric_type VARCHAR(50) NOT NULL, -- 'daily', 'weekly', 'monthly', 'user', 'workspace'
          metric_date DATE NOT NULL,
          
          -- Optional filters
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
          
          -- Usage stats
          total_api_calls INTEGER NOT NULL DEFAULT 0,
          total_tokens BIGINT NOT NULL DEFAULT 0,
          total_tasks INTEGER NOT NULL DEFAULT 0,
          total_chat_messages INTEGER NOT NULL DEFAULT 0,
          
          -- Cost breakdown by model
          gpt4o_cost DECIMAL(10, 4) NOT NULL DEFAULT 0,
          gpt4o_mini_cost DECIMAL(10, 4) NOT NULL DEFAULT 0,
          gpt35_turbo_cost DECIMAL(10, 4) NOT NULL DEFAULT 0,
          embedding_cost DECIMAL(10, 4) NOT NULL DEFAULT 0,
          
          -- Total cost
          total_cost_usd DECIMAL(10, 4) NOT NULL DEFAULT 0,
          
          -- Timestamps
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          UNIQUE(metric_type, metric_date, user_id, workspace_id)
        );
      `);
    }
    
    // Detect column names for indexes
    const costMetricsColumns = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'cost_metrics'
    `);
    const costMetricsColumnNames = costMetricsColumns.map((c: { column_name: string }) => c.column_name);
    
    const metricTypeCol = costMetricsColumnNames.includes('metricType') ? '"metricType"' : 'metric_type';
    const metricDateCol = costMetricsColumnNames.includes('metricDate') ? '"metricDate"' : 'metric_date';
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_cost_metrics_type_date ON cost_metrics(${metricTypeCol}, ${metricDateCol});
      CREATE INDEX IF NOT EXISTS idx_cost_metrics_user_id ON cost_metrics(user_id);
      CREATE INDEX IF NOT EXISTS idx_cost_metrics_workspace_id ON cost_metrics(workspace_id);
    `);

    // ============================================
    // 4. Update usage_limits table with new values (if table exists)
    // ============================================
    const usageLimitsExists = await queryRunner.hasTable('usage_limits');
    
    if (usageLimitsExists) {
      await queryRunner.query(`
        -- Add ALL missing columns (if not exists)
        ALTER TABLE usage_limits 
          ADD COLUMN IF NOT EXISTS max_workspaces INTEGER DEFAULT 1,
          ADD COLUMN IF NOT EXISTS max_agents INTEGER DEFAULT 3,
          ADD COLUMN IF NOT EXISTS max_projects INTEGER DEFAULT 5,
          ADD COLUMN IF NOT EXISTS max_tasks_per_month INTEGER DEFAULT 50,
          ADD COLUMN IF NOT EXISTS max_tokens_per_month BIGINT DEFAULT 0,
          ADD COLUMN IF NOT EXISTS max_chat_messages_per_month INTEGER DEFAULT 0,
          ADD COLUMN IF NOT EXISTS max_cost_per_month_usd DECIMAL(10, 2) DEFAULT 0,
          ADD COLUMN IF NOT EXISTS analytics_retention_days INTEGER DEFAULT 7,
          ADD COLUMN IF NOT EXISTS has_priority_support BOOLEAN DEFAULT false,
          ADD COLUMN IF NOT EXISTS has_api_access BOOLEAN DEFAULT false,
          ADD COLUMN IF NOT EXISTS has_integrations BOOLEAN DEFAULT false;
        
        -- Update FREE tier
        UPDATE usage_limits SET 
          max_workspaces = 1,
          max_agents = 3,
          max_projects = 5,
          max_tasks_per_month = 50,
          max_tokens_per_month = 50000,
          max_chat_messages_per_month = 20,
          max_cost_per_month_usd = 5.00,
          analytics_retention_days = 7,
          has_priority_support = false,
          has_api_access = false,
          has_integrations = false
        WHERE plan_tier = 'free';
        
        -- Update PRO tier (OPTIMIZED VALUES!)
        UPDATE usage_limits SET 
          max_workspaces = 5,
          max_agents = 15,
          max_projects = -1, -- unlimited
          max_tasks_per_month = 300, -- REDUCED from 500
          max_tokens_per_month = 300000, -- REDUCED from 500000
          max_chat_messages_per_month = 200, -- NEW
          max_cost_per_month_usd = 50.00, -- Safety limit
          analytics_retention_days = 30,
          has_priority_support = true,
          has_api_access = false,
          has_integrations = true
        WHERE plan_tier = 'pro';
        
        -- Update TEAM tier (OPTIMIZED VALUES!)
        UPDATE usage_limits SET 
          max_workspaces = -1, -- unlimited
          max_agents = -1, -- unlimited
          max_projects = -1, -- unlimited
          max_tasks_per_month = 1500, -- REDUCED from 2000
          max_tokens_per_month = 1500000, -- REDUCED from 2000000
          max_chat_messages_per_month = 1000, -- NEW
          max_cost_per_month_usd = 200.00, -- Safety limit
          analytics_retention_days = 90,
          has_priority_support = true,
          has_api_access = true,
          has_integrations = true
        WHERE plan_tier = 'team';
        
        -- Update ENTERPRISE tier
        UPDATE usage_limits SET 
          max_workspaces = -1,
          max_agents = -1,
          max_projects = -1,
          max_tasks_per_month = -1, -- unlimited
          max_tokens_per_month = -1, -- unlimited
          max_chat_messages_per_month = -1, -- unlimited
          max_cost_per_month_usd = -1, -- unlimited
          analytics_retention_days = 365,
          has_priority_support = true,
          has_api_access = true,
          has_integrations = true
        WHERE plan_tier = 'enterprise';
      `);
      console.log('✅ Updated usage_limits table');
    } else {
      console.log('⚠️  usage_limits table does not exist, skipping (this table is deprecated - limits are now calculated dynamically)');
    }

    // ============================================
    // 5. Add SuperAdmin role to users table
    // ============================================
    await queryRunner.query(`
      ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'user'; -- 'user', 'admin', 'superadmin'
      
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop in reverse order
    await queryRunner.query(`DROP TABLE IF EXISTS cost_metrics CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_quotas CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS api_usage_logs CASCADE;`);
    
    // Remove new columns from usage_limits
    await queryRunner.query(`
      ALTER TABLE usage_limits 
        DROP COLUMN IF EXISTS max_chat_messages_per_month,
        DROP COLUMN IF EXISTS max_cost_per_month_usd;
    `);
    
    // Remove role column from users
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS role;`);
  }
}

