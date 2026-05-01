import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddAnalysisToDeliverables1737500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add analysis column to deliverables table
    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'analysis',
        type: 'jsonb',
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('deliverables', 'analysis');
  }
}

