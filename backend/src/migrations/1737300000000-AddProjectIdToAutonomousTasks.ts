import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

export class AddProjectIdToAutonomousTasks1737300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add projectId column
    await queryRunner.addColumn(
      'autonomous_tasks',
      new TableColumn({
        name: 'projectId',
        type: 'uuid',
        isNullable: true,
      })
    );

    // Add foreign key constraint
    await queryRunner.createForeignKey(
      'autonomous_tasks',
      new TableForeignKey({
        columnNames: ['projectId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'projects',
        onDelete: 'SET NULL',
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign key first
    const table = await queryRunner.getTable('autonomous_tasks');
    const foreignKey = table?.foreignKeys.find((fk) => fk.columnNames.indexOf('projectId') !== -1);
    if (foreignKey) {
      await queryRunner.dropForeignKey('autonomous_tasks', foreignKey);
    }

    // Drop column
    await queryRunner.dropColumn('autonomous_tasks', 'projectId');
  }
}

