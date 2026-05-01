import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddBlockedReasonColumn1762503333039 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'tasks',
      new TableColumn({
        name: 'blockedReason',
        type: 'text',
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('tasks', 'blockedReason');
  }
}
