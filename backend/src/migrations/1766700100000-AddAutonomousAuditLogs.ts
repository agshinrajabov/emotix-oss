import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

export class AddAutonomousAuditLogs1766700100000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type for log level
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'autonomous_audit_logs_level_enum') THEN
          CREATE TYPE autonomous_audit_logs_level_enum AS ENUM ('info', 'warn', 'error', 'success', 'debug');
        END IF;
      END$$;
    `);

    // Create the autonomous_audit_logs table
    await queryRunner.createTable(
      new Table({
        name: 'autonomous_audit_logs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'workspaceId',
            type: 'uuid',
          },
          {
            name: 'cycleId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'event',
            type: 'varchar',
          },
          {
            name: 'level',
            type: 'autonomous_audit_logs_level_enum',
            default: "'info'",
          },
          {
            name: 'message',
            type: 'text',
          },
          {
            name: 'data',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'reasoning',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true
    );

    // Add foreign key to workspaces
    await queryRunner.createForeignKey(
      'autonomous_audit_logs',
      new TableForeignKey({
        columnNames: ['workspaceId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'workspaces',
        onDelete: 'CASCADE',
      })
    );

    // Add foreign key to autonomous_cycles (optional)
    await queryRunner.createForeignKey(
      'autonomous_audit_logs',
      new TableForeignKey({
        columnNames: ['cycleId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'autonomous_cycles',
        onDelete: 'SET NULL',
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('autonomous_audit_logs');
    await queryRunner.query(`DROP TYPE IF EXISTS autonomous_audit_logs_level_enum`);
  }
}
