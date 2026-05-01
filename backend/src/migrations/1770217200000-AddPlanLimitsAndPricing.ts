import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPlanLimitsAndPricing1770217200000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add planLimits column with default values
        await queryRunner.query(`
            ALTER TABLE "credit_config"
            ADD COLUMN IF NOT EXISTS "planLimits" jsonb NOT NULL DEFAULT '{
                "free": { "maxAgents": 5, "maxProjects": 5, "maxTasksPerMonth": 50, "maxChatMessagesPerMonth": 100 },
                "pro": { "maxAgents": 15, "maxProjects": 999, "maxTasksPerMonth": 300, "maxChatMessagesPerMonth": 1000 },
                "team": { "maxAgents": 999, "maxProjects": 999, "maxTasksPerMonth": 1500, "maxChatMessagesPerMonth": 5000 },
                "enterprise": { "maxAgents": 9999, "maxProjects": 9999, "maxTasksPerMonth": 99999, "maxChatMessagesPerMonth": 99999 }
            }'::jsonb
        `);

        // Add planPricing column with default values
        await queryRunner.query(`
            ALTER TABLE "credit_config"
            ADD COLUMN IF NOT EXISTS "planPricing" jsonb NOT NULL DEFAULT '{
                "free": {
                    "monthlyPrice": 0,
                    "yearlyPrice": 0,
                    "description": "Perfect for trying out Emotix",
                    "features": ["5 AI agents", "5 projects", "Basic research tools", "Community support"]
                },
                "pro": {
                    "monthlyPrice": 29,
                    "yearlyPrice": 290,
                    "description": "For professionals and creators",
                    "features": ["15 AI agents", "Unlimited projects", "All research tools", "AI Autopilot", "Priority email support", "Export to PDF", "10% off credit purchases"]
                },
                "team": {
                    "monthlyPrice": 99,
                    "yearlyPrice": 990,
                    "description": "For growing teams",
                    "features": ["Unlimited AI agents", "Unlimited projects", "All research tools", "AI Autopilot (priority)", "Priority support + Slack", "SSO & Advanced security", "20% off credit purchases"]
                },
                "enterprise": {
                    "monthlyPrice": 0,
                    "yearlyPrice": 0,
                    "description": "Custom pricing for large organizations",
                    "features": ["Everything in Team", "Custom integrations", "Dedicated support", "SLA guarantees", "30% off credit purchases"]
                }
            }'::jsonb
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "credit_config" DROP COLUMN IF EXISTS "planLimits"`);
        await queryRunner.query(`ALTER TABLE "credit_config" DROP COLUMN IF EXISTS "planPricing"`);
    }

}
