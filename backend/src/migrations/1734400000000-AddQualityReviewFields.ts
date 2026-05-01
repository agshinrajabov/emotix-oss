import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddQualityReviewFields1734400000000 implements MigrationInterface {
  name = 'AddQualityReviewFields1734400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add quality review fields to deliverables table
    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'qualityScore',
        type: 'int',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'qualityLevel',
        type: 'varchar',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'reviewFeedback',
        type: 'jsonb',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'reviewedAt',
        type: 'timestamp',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'reviewedBy',
        type: 'uuid',
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      'deliverables',
      new TableColumn({
        name: 'autoReviewed',
        type: 'boolean',
        default: false,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove quality review fields
    await queryRunner.dropColumn('deliverables', 'autoReviewed');
    await queryRunner.dropColumn('deliverables', 'reviewedBy');
    await queryRunner.dropColumn('deliverables', 'reviewedAt');
    await queryRunner.dropColumn('deliverables', 'reviewFeedback');
    await queryRunner.dropColumn('deliverables', 'qualityLevel');
    await queryRunner.dropColumn('deliverables', 'qualityScore');
  }
}

