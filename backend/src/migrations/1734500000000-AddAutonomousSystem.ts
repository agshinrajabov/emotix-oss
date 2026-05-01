import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from 'typeorm';

export class AddAutonomousSystem1734500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Add autonomous config to workspaces
    await queryRunner.addColumn(
      'workspaces',
      new TableColumn({
        name: 'autonomousConfig',
        type: 'jsonb',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'workspaces',
      new TableColumn({
        name: 'autonomousModeActive',
        type: 'boolean',
        default: false,
      })
    );

    // 2. Create autonomous_tasks table
    await queryRunner.createTable(
      new Table({
        name: 'autonomous_tasks',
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
            name: 'poAgentId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'assignedToId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'executedTaskId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'title',
            type: 'varchar',
          },
          {
            name: 'description',
            type: 'text',
          },
          {
            name: 'type',
            type: 'enum',
            enum: ['improvement', 'analysis', 'exploration', 'validation'],
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['suggested', 'quality_check', 'approved', 'rejected', 'running', 'completed', 'failed'],
            default: "'suggested'",
          },
          {
            name: 'priority',
            type: 'integer',
            default: 50,
          },
          {
            name: 'predictedQuality',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'actualQuality',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'executionMetadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'reasoning',
            type: 'text',
          },
          {
            name: 'analysisData',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'autoApproved',
            type: 'boolean',
            default: false,
          },
          {
            name: 'autoRejectionReason',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'now()',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true
    );

    // 3. Create autonomous_cycles table
    await queryRunner.createTable(
      new Table({
        name: 'autonomous_cycles',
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
            name: 'poAgentId',
            type: 'uuid',
          },
          {
            name: 'cycleNumber',
            type: 'integer',
          },
          {
            name: 'healthAnalysis',
            type: 'jsonb',
          },
          {
            name: 'tasksGenerated',
            type: 'integer',
            default: 0,
          },
          {
            name: 'tasksAutoApproved',
            type: 'integer',
            default: 0,
          },
          {
            name: 'tasksAutoRejected',
            type: 'integer',
            default: 0,
          },
          {
            name: 'tasksExecuted',
            type: 'integer',
            default: 0,
          },
          {
            name: 'tasksCompleted',
            type: 'integer',
            default: 0,
          },
          {
            name: 'tasksFailed',
            type: 'integer',
            default: 0,
          },
          {
            name: 'totalCost',
            type: 'decimal',
            precision: 10,
            scale: 4,
            default: 0,
          },
          {
            name: 'budgetRemaining',
            type: 'decimal',
            precision: 10,
            scale: 4,
            default: 0,
          },
          {
            name: 'startedAt',
            type: 'timestamp',
          },
          {
            name: 'completedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'duration',
            type: 'integer',
            isNullable: true,
          },
          {
            name: 'status',
            type: 'varchar',
            default: "'running'",
          },
          {
            name: 'learnings',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true
    );

    // 4. Add foreign keys
    await queryRunner.createForeignKey(
      'autonomous_tasks',
      new TableForeignKey({
        columnNames: ['workspaceId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'workspaces',
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'autonomous_tasks',
      new TableForeignKey({
        columnNames: ['poAgentId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'agents',
        onDelete: 'SET NULL',
      })
    );

    await queryRunner.createForeignKey(
      'autonomous_tasks',
      new TableForeignKey({
        columnNames: ['assignedToId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'agents',
        onDelete: 'SET NULL',
      })
    );

    await queryRunner.createForeignKey(
      'autonomous_tasks',
      new TableForeignKey({
        columnNames: ['executedTaskId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'tasks',
        onDelete: 'SET NULL',
      })
    );

    await queryRunner.createForeignKey(
      'autonomous_cycles',
      new TableForeignKey({
        columnNames: ['workspaceId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'workspaces',
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'autonomous_cycles',
      new TableForeignKey({
        columnNames: ['poAgentId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'agents',
        onDelete: 'CASCADE',
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign keys
    const autonomousTasksTable = await queryRunner.getTable('autonomous_tasks');
    const autonomousCyclesTable = await queryRunner.getTable('autonomous_cycles');

    if (autonomousTasksTable) {
      const tasksForeignKeys = autonomousTasksTable.foreignKeys.filter(
        (fk) => fk.columnNames.indexOf('workspaceId') !== -1 ||
                fk.columnNames.indexOf('poAgentId') !== -1 ||
                fk.columnNames.indexOf('assignedToId') !== -1 ||
                fk.columnNames.indexOf('executedTaskId') !== -1
      );
      for (const fk of tasksForeignKeys) {
        await queryRunner.dropForeignKey('autonomous_tasks', fk);
      }
    }

    if (autonomousCyclesTable) {
      const cyclesForeignKeys = autonomousCyclesTable.foreignKeys.filter(
        (fk) => fk.columnNames.indexOf('workspaceId') !== -1 ||
                fk.columnNames.indexOf('poAgentId') !== -1
      );
      for (const fk of cyclesForeignKeys) {
        await queryRunner.dropForeignKey('autonomous_cycles', fk);
      }
    }

    // Drop tables
    await queryRunner.dropTable('autonomous_cycles');
    await queryRunner.dropTable('autonomous_tasks');

    // Drop workspace columns
    await queryRunner.dropColumn('workspaces', 'autonomousModeActive');
    await queryRunner.dropColumn('workspaces', 'autonomousConfig');
  }
}

