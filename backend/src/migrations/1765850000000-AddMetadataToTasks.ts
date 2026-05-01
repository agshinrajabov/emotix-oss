import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddMetadataToTasks1765850000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn("tasks", new TableColumn({
            name: "metadata",
            type: "jsonb",
            isNullable: true,
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("tasks", "metadata");
    }

}
