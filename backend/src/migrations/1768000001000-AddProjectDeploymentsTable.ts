import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProjectDeploymentsTable1768000001000 implements MigrationInterface {
    name = 'AddProjectDeploymentsTable1768000001000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "project_deployments" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "projectId" uuid NOT NULL,
                "subdomain" varchar(63) NOT NULL,
                "cloudflareProjectId" varchar(255),
                "cloudflareDeploymentId" varchar(255),
                "deploymentUrl" varchar(255) NOT NULL,
                "status" varchar(20) NOT NULL DEFAULT 'pending',
                "errorMessage" text,
                "buildLogs" jsonb,
                "siteConfig" jsonb,
                "lastDeployedAt" timestamp,
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now(),
                CONSTRAINT "PK_project_deployments" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_project_deployments_subdomain" UNIQUE ("subdomain")
            )
        `);
        
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_project_deployments_projectId" ON "project_deployments" ("projectId")
        `);
        
        await queryRunner.query(`
            ALTER TABLE "project_deployments" 
            ADD CONSTRAINT "FK_project_deployments_project" 
            FOREIGN KEY ("projectId") 
            REFERENCES "projects"("id") ON DELETE CASCADE
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "project_deployments"`);
    }
}
