import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateAdminAuditLog1770200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      CREATE TYPE "admin_action_enum" AS ENUM (
        'user_deleted',
        'user_restored',
        'user_permanently_deleted',
        'user_banned',
        'user_unbanned',
        'user_plan_updated',
        'user_quota_updated',
        'user_status_updated',
        'workspace_deleted',
        'project_deleted',
        'task_deleted',
        'deliverable_deleted',
        'credit_adjusted',
        'workflow_force_stopped',
        'integration_revoked',
        'settings_changed'
      );
    `);

    // Create admin_audit_logs table
    await queryRunner.createTable(
      new Table({
        name: 'admin_audit_logs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'admin_id',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'action',
            type: 'admin_action_enum',
            isNullable: false,
          },
          {
            name: 'target_id',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'target_type',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'target_name',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'before',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'after',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'ip',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'user_agent',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'success',
            type: 'boolean',
            default: true,
          },
          {
            name: 'error_message',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true
    );

    // Create foreign key for admin_id
    await queryRunner.createForeignKey(
      'admin_audit_logs',
      new TableForeignKey({
        columnNames: ['admin_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    // Create indexes for performance
    await queryRunner.createIndex(
      'admin_audit_logs',
      new TableIndex({
        name: 'IDX_admin_audit_logs_admin_id',
        columnNames: ['admin_id'],
      })
    );

    await queryRunner.createIndex(
      'admin_audit_logs',
      new TableIndex({
        name: 'IDX_admin_audit_logs_action',
        columnNames: ['action'],
      })
    );

    await queryRunner.createIndex(
      'admin_audit_logs',
      new TableIndex({
        name: 'IDX_admin_audit_logs_target_id',
        columnNames: ['target_id'],
      })
    );

    await queryRunner.createIndex(
      'admin_audit_logs',
      new TableIndex({
        name: 'IDX_admin_audit_logs_created_at',
        columnNames: ['created_at'],
      })
    );

    // Migration completed - admin_audit_logs table created
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop table (indexes and foreign keys will be dropped automatically)
    await queryRunner.dropTable('admin_audit_logs');

    // Drop enum type
    await queryRunner.query(`DROP TYPE "admin_action_enum";`);

    // Migration reverted - admin_audit_logs table dropped
  }
}
