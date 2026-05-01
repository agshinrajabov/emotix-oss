import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

export class CreateTaskDeliveryPackages1737600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'task_delivery_packages',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'taskId',
            type: 'uuid',
          },
          {
            name: 'deliveredById',
            type: 'uuid',
          },
          {
            name: 'title',
            type: 'varchar',
            length: '500',
          },
          {
            name: 'executiveSummary',
            type: 'text',
          },
          {
            name: 'methodology',
            type: 'text',
          },
          {
            name: 'artifacts',
            type: 'jsonb',
          },
          {
            name: 'keyFindings',
            type: 'jsonb',
          },
          {
            name: 'insights',
            type: 'jsonb',
          },
          {
            name: 'recommendations',
            type: 'jsonb',
          },
          {
            name: 'nextSteps',
            type: 'jsonb',
          },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            default: "'draft'",
          },
          {
            name: 'reviewedById',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'reviewedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'reviewNotes',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'tags',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'viewCount',
            type: 'int',
            default: 0,
          },
          {
            name: 'downloadCount',
            type: 'int',
            default: 0,
          },
          {
            name: 'isFeatured',
            type: 'boolean',
            default: false,
          },
          // Public sharing columns
          {
            name: 'isPublic',
            type: 'boolean',
            default: false,
          },
          {
            name: 'shareToken',
            type: 'varchar',
            length: '64',
            isNullable: true,
            isUnique: true,
          },
          {
            name: 'sharedAt',
            type: 'timestamp',
            isNullable: true,
          },
          // Report type column
          {
            name: 'reportType',
            type: 'varchar',
            length: '50',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'deliveredAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'projectId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'workspaceId',
            type: 'uuid',
            isNullable: true,
          },
        ],
      }),
      true
    );

    // Foreign keys
    await queryRunner.createForeignKey(
      'task_delivery_packages',
      new TableForeignKey({
        columnNames: ['taskId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'tasks',
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'task_delivery_packages',
      new TableForeignKey({
        columnNames: ['deliveredById'],
        referencedColumnNames: ['id'],
        referencedTableName: 'agents',
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'task_delivery_packages',
      new TableForeignKey({
        columnNames: ['reviewedById'],
        referencedColumnNames: ['id'],
        referencedTableName: 'agents',
        onDelete: 'SET NULL',
      })
    );

    // Indexes for performance (use double quotes for case-sensitive column names)
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_task ON task_delivery_packages("taskId")`);
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_delivered_by ON task_delivery_packages("deliveredById")`);
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_status ON task_delivery_packages(status)`);
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_project ON task_delivery_packages("projectId")`);
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_workspace ON task_delivery_packages("workspaceId")`);
    await queryRunner.query(`CREATE INDEX idx_task_delivery_packages_created_at ON task_delivery_packages("createdAt" DESC)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('task_delivery_packages');
  }
}

