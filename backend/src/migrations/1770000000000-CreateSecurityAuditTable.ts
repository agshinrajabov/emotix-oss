import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class CreateSecurityAuditTable1770000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(new Table({
            name: "security_audits",
            columns: [
                {
                    name: "id",
                    type: "uuid",
                    isPrimary: true,
                    isGenerated: true,
                    generationStrategy: "uuid"
                },
                {
                    name: "event",
                    type: "varchar",
                },
                {
                    name: "reason",
                    type: "varchar",
                    isNullable: true
                },
                {
                    name: "ip",
                    type: "varchar",
                    isNullable: true
                },
                {
                    name: "email",
                    type: "varchar",
                    isNullable: true
                },
                {
                    name: "details",
                    type: "jsonb",
                    isNullable: true
                },
                {
                    name: "userAgent",
                    type: "varchar",
                    isNullable: true
                },
                {
                    name: "createdAt",
                    type: "timestamp",
                    default: "now()"
                }
            ]
        }), true);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable("security_audits");
    }
}
