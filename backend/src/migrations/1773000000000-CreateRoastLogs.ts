import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateRoastLogs1773000000000 implements MigrationInterface {
  name = 'CreateRoastLogs1773000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'roast_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'url', type: 'varchar', length: '2048' },
          { name: 'normalizedUrl', type: 'varchar', length: '512' },
          { name: 'urlHash', type: 'varchar', length: '32' },
          { name: 'ipHash', type: 'varchar', length: '64' },
          { name: 'overallScore', type: 'int' },
          { name: 'verdict', type: 'varchar', length: '200' },
          { name: 'categories', type: 'jsonb' },
          { name: 'topFixes', type: 'jsonb' },
          { name: 'lighthouse', type: 'jsonb', isNullable: true },
          { name: 'pageData', type: 'jsonb', isNullable: true },
          { name: 'screenshotPath', type: 'varchar', length: '512', isNullable: true },
          { name: 'cached', type: 'boolean', default: false },
          { name: 'createdAt', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true
    );

    await queryRunner.createIndex('roast_logs', new TableIndex({ name: 'IDX_roast_logs_createdAt', columnNames: ['createdAt'] }));
    await queryRunner.createIndex('roast_logs', new TableIndex({ name: 'IDX_roast_logs_normalizedUrl', columnNames: ['normalizedUrl'] }));
    await queryRunner.createIndex('roast_logs', new TableIndex({ name: 'IDX_roast_logs_urlHash', columnNames: ['urlHash'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('roast_logs');
  }
}
