import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddAutonomousPhaseAndGoals1737200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add autonomousPhase column
    await queryRunner.addColumn(
      'workspaces',
      new TableColumn({
        name: 'autonomousPhase',
        type: 'varchar',
        default: "'idle'",
      })
    );

    // Add autonomousGoals column
    await queryRunner.addColumn(
      'workspaces',
      new TableColumn({
        name: 'autonomousGoals',
        type: 'jsonb',
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('workspaces', 'autonomousGoals');
    await queryRunner.dropColumn('workspaces', 'autonomousPhase');
  }
}

