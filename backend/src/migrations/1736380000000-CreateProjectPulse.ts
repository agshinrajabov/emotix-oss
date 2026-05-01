import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class CreateProjectPulse1736380000000 implements MigrationInterface {
    name = 'CreateProjectPulse1736380000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create enum types
        await queryRunner.query(`
            CREATE TYPE "public"."project_pulse_health_trend_enum" AS ENUM('improving', 'stable', 'declining')
        `);

        // Create the table
        await queryRunner.createTable(
            new Table({
                name: 'project_pulses',
                columns: [
                    {
                        name: 'id',
                        type: 'uuid',
                        isPrimary: true,
                        generationStrategy: 'uuid',
                        default: 'uuid_generate_v4()',
                    },
                    {
                        name: 'projectId',
                        type: 'uuid',
                    },
                    {
                        name: 'weekNumber',
                        type: 'int',
                    },
                    {
                        name: 'year',
                        type: 'int',
                    },
                    {
                        name: 'healthScore',
                        type: 'int',
                        default: 50,
                    },
                    {
                        name: 'healthTrend',
                        type: 'project_pulse_health_trend_enum',
                        default: "'stable'",
                    },
                    {
                        name: 'insights',
                        type: 'jsonb',
                        default: "'[]'",
                    },
                    {
                        name: 'suggestedTasks',
                        type: 'jsonb',
                        default: "'[]'",
                    },
                    {
                        name: 'metrics',
                        type: 'jsonb',
                        isNullable: true,
                    },
                    {
                        name: 'generationMeta',
                        type: 'jsonb',
                        isNullable: true,
                    },
                    {
                        name: 'emailSentAt',
                        type: 'timestamp',
                        isNullable: true,
                    },
                    {
                        name: 'emailOpenedAt',
                        type: 'timestamp',
                        isNullable: true,
                    },
                    {
                        name: 'viewedAt',
                        type: 'timestamp',
                        isNullable: true,
                    },
                    {
                        name: 'tasksApproved',
                        type: 'int',
                        default: 0,
                    },
                    {
                        name: 'tasksDismissed',
                        type: 'int',
                        default: 0,
                    },
                    {
                        name: 'createdAt',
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

        // Add foreign key
        await queryRunner.query(`
            ALTER TABLE "project_pulses" 
            ADD CONSTRAINT "FK_project_pulses_project" 
            FOREIGN KEY ("projectId") 
            REFERENCES "projects"("id") 
            ON DELETE CASCADE
        `);

        // Add unique index for project + year + week
        await queryRunner.createIndex(
            'project_pulses',
            new TableIndex({
                name: 'IDX_project_pulses_project_year_week',
                columnNames: ['projectId', 'year', 'weekNumber'],
                isUnique: true,
            })
        );

        // Add index for quick lookup by project
        await queryRunner.createIndex(
            'project_pulses',
            new TableIndex({
                name: 'IDX_project_pulses_project',
                columnNames: ['projectId'],
            })
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop indexes
        await queryRunner.dropIndex('project_pulses', 'IDX_project_pulses_project');
        await queryRunner.dropIndex('project_pulses', 'IDX_project_pulses_project_year_week');
        
        // Drop table
        await queryRunner.dropTable('project_pulses');
        
        // Drop enum
        await queryRunner.query(`DROP TYPE "public"."project_pulse_health_trend_enum"`);
    }
}
