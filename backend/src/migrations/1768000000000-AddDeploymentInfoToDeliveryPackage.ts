import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddDeploymentInfoToDeliveryPackage1768000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumns("task_delivery_packages", [
            new TableColumn({
                name: "deploymentUrl",
                type: "varchar",
                length: "500",
                isNullable: true,
            }),
            new TableColumn({
                name: "deploymentStatus",
                type: "varchar",
                length: "20",
                isNullable: true,
            }),
            new TableColumn({
                name: "deploymentSubdomain",
                type: "varchar",
                length: "100",
                isNullable: true,
            }),
        ]);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumns("task_delivery_packages", ["deploymentUrl", "deploymentStatus", "deploymentSubdomain"]);
    }
}
