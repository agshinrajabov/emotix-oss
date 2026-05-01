import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add database indexes for performance optimization
 * ⚠️ IMPORTANT: This migration must run AFTER all table creation migrations
 */
export class AddIndexes1730400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Users indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" ("email");
      CREATE INDEX IF NOT EXISTS "idx_users_is_active" ON "users" ("isActive");
    `);

    // Workspaces indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_workspaces_owner" ON "workspaces" ("ownerId");
      CREATE INDEX IF NOT EXISTS "idx_workspaces_is_active" ON "workspaces" ("isActive");
      CREATE INDEX IF NOT EXISTS "idx_workspaces_created_at" ON "workspaces" ("createdAt");
    `);

    // Agents indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_agents_workspace" ON "agents" ("workspaceId");
      CREATE INDEX IF NOT EXISTS "idx_agents_role" ON "agents" ("role");
      CREATE INDEX IF NOT EXISTS "idx_agents_seniority" ON "agents" ("seniorityLevel");
      CREATE INDEX IF NOT EXISTS "idx_agents_reports_to" ON "agents" ("reportsToId");
      CREATE INDEX IF NOT EXISTS "idx_agents_status" ON "agents" ("status");
      CREATE INDEX IF NOT EXISTS "idx_agents_is_active" ON "agents" ("isActive");
      CREATE INDEX IF NOT EXISTS "idx_agents_created_at" ON "agents" ("createdAt");
    `);

    // Projects indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_projects_workspace" ON "projects" ("workspaceId");
      CREATE INDEX IF NOT EXISTS "idx_projects_status" ON "projects" ("status");
      CREATE INDEX IF NOT EXISTS "idx_projects_created_at" ON "projects" ("createdAt");
      CREATE INDEX IF NOT EXISTS "idx_projects_deadline" ON "projects" ("deadline");
    `);

    // Tasks indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_tasks_project" ON "tasks" ("projectId");
      CREATE INDEX IF NOT EXISTS "idx_tasks_assigned_to" ON "tasks" ("assignedToId");
      CREATE INDEX IF NOT EXISTS "idx_tasks_status" ON "tasks" ("status");
      CREATE INDEX IF NOT EXISTS "idx_tasks_priority" ON "tasks" ("priority");
      CREATE INDEX IF NOT EXISTS "idx_tasks_created_at" ON "tasks" ("createdAt");
      CREATE INDEX IF NOT EXISTS "idx_tasks_deadline" ON "tasks" ("deadline");
    `);

    // Agent Messages indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_agent_messages_sender" ON "agent_messages" ("senderId");
      CREATE INDEX IF NOT EXISTS "idx_agent_messages_receiver" ON "agent_messages" ("receiverId");
      CREATE INDEX IF NOT EXISTS "idx_agent_messages_type" ON "agent_messages" ("type");
      CREATE INDEX IF NOT EXISTS "idx_agent_messages_is_read" ON "agent_messages" ("isRead");
      CREATE INDEX IF NOT EXISTS "idx_agent_messages_timestamp" ON "agent_messages" ("timestamp");
    `);

    // Agent Conversations indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_agent_conversations_workspace" ON "agent_conversations" ("workspaceId");
      CREATE INDEX IF NOT EXISTS "idx_agent_conversations_status" ON "agent_conversations" ("status");
      CREATE INDEX IF NOT EXISTS "idx_agent_conversations_created_at" ON "agent_conversations" ("createdAt");
    `);

    // Agent Actions indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_agent" ON "agent_actions" ("agentId");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_workspace" ON "agent_actions" ("workspaceId");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_project" ON "agent_actions" ("projectId");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_task" ON "agent_actions" ("taskId");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_type" ON "agent_actions" ("actionType");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_status" ON "agent_actions" ("status");
      CREATE INDEX IF NOT EXISTS "idx_agent_actions_created_at" ON "agent_actions" ("createdAt");
    `);

    // Design Artifacts indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_design_artifacts_project" ON "design_artifacts" ("projectId");
      CREATE INDEX IF NOT EXISTS "idx_design_artifacts_created_by" ON "design_artifacts" ("createdById");
      CREATE INDEX IF NOT EXISTS "idx_design_artifacts_type" ON "design_artifacts" ("artifactType");
      CREATE INDEX IF NOT EXISTS "idx_design_artifacts_created_at" ON "design_artifacts" ("createdAt");
    `);

    // Testing Sessions indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_testing_sessions_project" ON "testing_sessions" ("projectId");
      CREATE INDEX IF NOT EXISTS "idx_testing_sessions_created_by" ON "testing_sessions" ("createdById");
      CREATE INDEX IF NOT EXISTS "idx_testing_sessions_type" ON "testing_sessions" ("testType");
      CREATE INDEX IF NOT EXISTS "idx_testing_sessions_status" ON "testing_sessions" ("status");
      CREATE INDEX IF NOT EXISTS "idx_testing_sessions_created_at" ON "testing_sessions" ("createdAt");
    `);

    // Figma Integrations indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_figma_integrations_workspace" ON "figma_integrations" ("workspaceId");
      CREATE INDEX IF NOT EXISTS "idx_figma_integrations_project" ON "figma_integrations" ("projectId");
      CREATE INDEX IF NOT EXISTS "idx_figma_integrations_file_key" ON "figma_integrations" ("figmaFileKey");
      CREATE INDEX IF NOT EXISTS "idx_figma_integrations_sync_status" ON "figma_integrations" ("syncStatus");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop all indexes in reverse order
    const indexes = [
      'idx_figma_integrations_sync_status',
      'idx_figma_integrations_file_key',
      'idx_figma_integrations_project',
      'idx_figma_integrations_workspace',
      'idx_testing_sessions_created_at',
      'idx_testing_sessions_status',
      'idx_testing_sessions_type',
      'idx_testing_sessions_created_by',
      'idx_testing_sessions_project',
      'idx_design_artifacts_created_at',
      'idx_design_artifacts_type',
      'idx_design_artifacts_created_by',
      'idx_design_artifacts_project',
      'idx_agent_actions_created_at',
      'idx_agent_actions_status',
      'idx_agent_actions_type',
      'idx_agent_actions_task',
      'idx_agent_actions_project',
      'idx_agent_actions_workspace',
      'idx_agent_actions_agent',
      'idx_agent_conversations_created_at',
      'idx_agent_conversations_status',
      'idx_agent_conversations_workspace',
      'idx_agent_messages_timestamp',
      'idx_agent_messages_is_read',
      'idx_agent_messages_type',
      'idx_agent_messages_receiver',
      'idx_agent_messages_sender',
      'idx_tasks_deadline',
      'idx_tasks_created_at',
      'idx_tasks_priority',
      'idx_tasks_status',
      'idx_tasks_assigned_to',
      'idx_tasks_project',
      'idx_projects_deadline',
      'idx_projects_created_at',
      'idx_projects_status',
      'idx_projects_workspace',
      'idx_agents_created_at',
      'idx_agents_is_active',
      'idx_agents_status',
      'idx_agents_reports_to',
      'idx_agents_seniority',
      'idx_agents_role',
      'idx_agents_workspace',
      'idx_workspaces_created_at',
      'idx_workspaces_is_active',
      'idx_workspaces_owner',
      'idx_users_is_active',
      'idx_users_email',
    ];

    for (const index of indexes) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}";`);
    }
  }
}

