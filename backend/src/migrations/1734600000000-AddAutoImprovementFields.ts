import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * 🔄 AUTO-IMPROVEMENT SYSTEM MIGRATION
 * Adds fields to track task improvement attempts and history
 */
export class AddAutoImprovementFields1734600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add improvement tracking columns
    await queryRunner.addColumn(
      'autonomous_tasks',
      new TableColumn({
        name: 'improvementAttempts',
        type: 'int',
        default: 0,
      })
    );

    await queryRunner.addColumn(
      'autonomous_tasks',
      new TableColumn({
        name: 'improvementHistory',
        type: 'jsonb',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'autonomous_tasks',
      new TableColumn({
        name: 'originalVersion',
        type: 'jsonb',
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('autonomous_tasks', 'originalVersion');
    await queryRunner.dropColumn('autonomous_tasks', 'improvementHistory');
    await queryRunner.dropColumn('autonomous_tasks', 'improvementAttempts');
  }
}

