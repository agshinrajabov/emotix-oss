import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddRequiredToolToAutonomousTasks1737400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn('autonomous_tasks', new TableColumn({
      name: 'requiredTool',
      type: 'varchar',
      isNullable: true,
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('autonomous_tasks', 'requiredTool');
  }
}



