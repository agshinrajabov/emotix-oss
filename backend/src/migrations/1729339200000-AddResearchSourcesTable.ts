import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

export class AddResearchSourcesTable1729339200000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if table already exists (from schema:sync)
    const tableExists = await queryRunner.hasTable('research_sources');
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'research_sources',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'uuid_generate_v4()',
          },
          {
            name: 'taskId',
            type: 'uuid',
          },
          {
            name: 'agentId',
            type: 'uuid',
          },
          {
            name: 'projectId',
            type: 'uuid',
          },
          {
            name: 'url',
            type: 'text',
          },
          {
            name: 'title',
            type: 'text',
          },
          {
            name: 'snippet',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'fullContent',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'sourceType',
            type: 'varchar',
            length: '50',
            default: "'web_search'",
          },
          {
            name: 'relevanceScore',
            type: 'float',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'accessedAt',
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
    }

    // Foreign key for taskId (only if constraint doesn't exist)
    const fkTaskExists = await queryRunner.query(`
      SELECT 1 FROM pg_constraint WHERE conname = 'FK_a0224edef36db929363245f6914'
    `);
    if (!fkTaskExists || fkTaskExists.length === 0) {
      await queryRunner.createForeignKey(
        'research_sources',
        new TableForeignKey({
          columnNames: ['taskId'],
          referencedColumnNames: ['id'],
          referencedTableName: 'tasks',
          onDelete: 'CASCADE',
        })
      );
    }

    // Foreign key for agentId (only if constraint doesn't exist)
    const fkAgentExists = await queryRunner.query(`
      SELECT 1 FROM pg_constraint WHERE conname = 'FK_a06356faf09a23d311724a1abc4'
    `);
    if (!fkAgentExists || fkAgentExists.length === 0) {
      await queryRunner.createForeignKey(
        'research_sources',
        new TableForeignKey({
          columnNames: ['agentId'],
          referencedColumnNames: ['id'],
          referencedTableName: 'agents',
          onDelete: 'CASCADE',
        })
      );
    }

    // Foreign key for projectId (only if constraint doesn't exist)
    const fkProjectExists = await queryRunner.query(`
      SELECT 1 FROM pg_constraint WHERE conname = 'FK_514ce91cdd9d94993b83d6dcd15'
    `);
    if (!fkProjectExists || fkProjectExists.length === 0) {
      await queryRunner.createForeignKey(
        'research_sources',
        new TableForeignKey({
          columnNames: ['projectId'],
          referencedColumnNames: ['id'],
          referencedTableName: 'projects',
          onDelete: 'CASCADE',
        })
      );
    }

    // Create index for faster queries (only if they don't exist)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_research_sources_task" ON "research_sources" ("taskId");
      CREATE INDEX IF NOT EXISTS "IDX_research_sources_project" ON "research_sources" ("projectId");
      CREATE INDEX IF NOT EXISTS "IDX_research_sources_agent" ON "research_sources" ("agentId");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('research_sources');
  }
}

