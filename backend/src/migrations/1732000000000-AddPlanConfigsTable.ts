import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * ✅ PRODUCTION: Plan Configs Database Migration
 * 
 * Creates `plan_configs` table to store dynamic plan configurations
 * instead of hardcoding in PlanConfigService.
 * 
 * Benefits:
 * - Update limits without code deployment
 * - Historical tracking of plan changes
 * - Per-workspace custom limits
 * - A/B testing different plan structures
 * - Admin panel for plan management
 * 
 * Structure:
 * - id: UUID
 * - plan_tier: 'free' | 'pro' | 'team' | 'enterprise'
 * - config_key: 'maxSurveyResponses' | 'maxInterviewQuestionsPerInterview' | etc
 * - config_value: JSON (flexible structure)
 * - workspace_id: Optional (for workspace-specific overrides)
 * - is_active: Boolean (for A/B testing)
 * - valid_from / valid_to: Date range
 * - created_at / updated_at
 */

export class AddPlanConfigsTable1732000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create plan_configs table
    await queryRunner.createTable(
      new Table({
        name: 'plan_configs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'plan_tier',
            type: 'varchar',
            length: '20',
            comment: 'Plan tier: free, pro, team, enterprise',
          },
          {
            name: 'config_key',
            type: 'varchar',
            length: '100',
            comment: 'Configuration key (e.g., maxSurveyResponses)',
          },
          {
            name: 'config_value',
            type: 'jsonb',
            comment: 'Configuration value (flexible JSON structure)',
          },
          {
            name: 'workspace_id',
            type: 'uuid',
            isNullable: true,
            comment: 'Optional: Workspace-specific override',
          },
          {
            name: 'is_active',
            type: 'boolean',
            default: true,
            comment: 'Whether this config is currently active',
          },
          {
            name: 'valid_from',
            type: 'timestamp with time zone',
            default: 'now()',
            comment: 'Config valid from this date',
          },
          {
            name: 'valid_to',
            type: 'timestamp with time zone',
            isNullable: true,
            comment: 'Config valid until this date (null = indefinite)',
          },
          {
            name: 'description',
            type: 'text',
            isNullable: true,
            comment: 'Human-readable description of this config',
          },
          {
            name: 'created_by',
            type: 'uuid',
            isNullable: true,
            comment: 'User who created this config (admin)',
          },
          {
            name: 'created_at',
            type: 'timestamp with time zone',
            default: 'now()',
          },
          {
            name: 'updated_at',
            type: 'timestamp with time zone',
            default: 'now()',
          },
        ],
      }),
      true
    );

    // Create indexes for fast lookups
    await queryRunner.createIndex(
      'plan_configs',
      new TableIndex({
        name: 'IDX_plan_configs_plan_tier',
        columnNames: ['plan_tier'],
      })
    );

    await queryRunner.createIndex(
      'plan_configs',
      new TableIndex({
        name: 'IDX_plan_configs_config_key',
        columnNames: ['config_key'],
      })
    );

    await queryRunner.createIndex(
      'plan_configs',
      new TableIndex({
        name: 'IDX_plan_configs_workspace_id',
        columnNames: ['workspace_id'],
      })
    );

    await queryRunner.createIndex(
      'plan_configs',
      new TableIndex({
        name: 'IDX_plan_configs_active',
        columnNames: ['is_active'],
      })
    );

    // Composite index for common query pattern
    await queryRunner.createIndex(
      'plan_configs',
      new TableIndex({
        name: 'IDX_plan_configs_lookup',
        columnNames: ['plan_tier', 'config_key', 'is_active'],
      })
    );

    // Insert default plan configurations
    await this.insertDefaultConfigs(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.dropIndex('plan_configs', 'IDX_plan_configs_lookup');
    await queryRunner.dropIndex('plan_configs', 'IDX_plan_configs_active');
    await queryRunner.dropIndex('plan_configs', 'IDX_plan_configs_workspace_id');
    await queryRunner.dropIndex('plan_configs', 'IDX_plan_configs_config_key');
    await queryRunner.dropIndex('plan_configs', 'IDX_plan_configs_plan_tier');

    // Drop table
    await queryRunner.dropTable('plan_configs');
  }

  /**
   * Insert default plan configurations
   */
  private async insertDefaultConfigs(queryRunner: QueryRunner): Promise<void> {
    const configs = [
      // FREE TIER
      {
        plan_tier: 'free',
        config_key: 'research_limits',
        config_value: JSON.stringify({
          maxSurveyResponses: 15,
          maxInterviewQuestionsPerInterview: 5,
          maxContentLength: 40000,
          maxTimeoutMinutes: 10,
          maxWebSearchesPerTask: 3,
          recommended: {
            surveyResponses: 10,
            interviewQuestions: 3,
          },
        }),
        description: 'Research limits for free tier',
      },
      
      // PRO TIER
      {
        plan_tier: 'pro',
        config_key: 'research_limits',
        config_value: JSON.stringify({
          maxSurveyResponses: 60,
          maxInterviewQuestionsPerInterview: 12,
          maxContentLength: 100000,
          maxTimeoutMinutes: 20,
          maxWebSearchesPerTask: 10,
          recommended: {
            surveyResponses: 30,
            interviewQuestions: 8,
          },
        }),
        description: 'Research limits for pro tier',
      },
      
      // TEAM TIER
      {
        plan_tier: 'team',
        config_key: 'research_limits',
        config_value: JSON.stringify({
          maxSurveyResponses: 200,
          maxInterviewQuestionsPerInterview: 20,
          maxContentLength: 200000,
          maxTimeoutMinutes: 40,
          maxWebSearchesPerTask: 30,
          recommended: {
            surveyResponses: 100,
            interviewQuestions: 15,
          },
        }),
        description: 'Research limits for team tier',
      },
      
      // ENTERPRISE TIER
      {
        plan_tier: 'enterprise',
        config_key: 'research_limits',
        config_value: JSON.stringify({
          maxSurveyResponses: -1, // Unlimited
          maxInterviewQuestionsPerInterview: -1, // Unlimited
          maxContentLength: 500000,
          maxTimeoutMinutes: 60,
          maxWebSearchesPerTask: -1, // Unlimited
          recommended: {
            surveyResponses: 150,
            interviewQuestions: 20,
          },
        }),
        description: 'Research limits for enterprise tier (unlimited)',
      },

      // Retry configs
      {
        plan_tier: 'free',
        config_key: 'retry_limits',
        config_value: JSON.stringify({
          maxRetries: 2,
          baseDelayMs: 2000,
          maxDelayMs: 30000,
        }),
        description: 'Retry limits for free tier',
      },
      {
        plan_tier: 'pro',
        config_key: 'retry_limits',
        config_value: JSON.stringify({
          maxRetries: 5,
          baseDelayMs: 2000,
          maxDelayMs: 60000,
        }),
        description: 'Retry limits for pro tier',
      },
      {
        plan_tier: 'team',
        config_key: 'retry_limits',
        config_value: JSON.stringify({
          maxRetries: 8,
          baseDelayMs: 2000,
          maxDelayMs: 60000,
        }),
        description: 'Retry limits for team tier',
      },
      {
        plan_tier: 'enterprise',
        config_key: 'retry_limits',
        config_value: JSON.stringify({
          maxRetries: 15,
          baseDelayMs: 1000,
          maxDelayMs: 120000,
        }),
        description: 'Retry limits for enterprise tier',
      },
    ];

    for (const config of configs) {
      await queryRunner.query(
        `INSERT INTO plan_configs (plan_tier, config_key, config_value, description) 
         VALUES ($1, $2, $3::jsonb, $4)`,
        [config.plan_tier, config.config_key, config.config_value, config.description]
      );
    }
  }
}

