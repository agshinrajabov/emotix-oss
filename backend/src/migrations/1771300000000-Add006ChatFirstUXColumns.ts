import { MigrationInterface, QueryRunner } from 'typeorm';

export class Add006ChatFirstUXColumns1771300000000 implements MigrationInterface {
  name = 'Add006ChatFirstUXColumns1771300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Project: add chatMode and chatWelcomeMessage
    await queryRunner.query(`
      ALTER TABLE "projects"
        ADD COLUMN IF NOT EXISTS "chatMode" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "chatWelcomeMessage" VARCHAR(500)
    `);

    // UserAgentChat: add card columns, projectId, mentions
    await queryRunner.query(`
      ALTER TABLE "user_agent_chats"
        ADD COLUMN IF NOT EXISTS "cardType" VARCHAR(50),
        ADD COLUMN IF NOT EXISTS "cardData" JSONB,
        ADD COLUMN IF NOT EXISTS "projectId" UUID,
        ADD COLUMN IF NOT EXISTS "mentions" JSONB
    `);

    // Index for efficient session message queries
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_user_agent_chat_project"
        ON "user_agent_chats"("projectId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_user_agent_chat_project"`);

    await queryRunner.query(`
      ALTER TABLE "user_agent_chats"
        DROP COLUMN IF EXISTS "mentions",
        DROP COLUMN IF EXISTS "projectId",
        DROP COLUMN IF EXISTS "cardData",
        DROP COLUMN IF EXISTS "cardType"
    `);

    await queryRunner.query(`
      ALTER TABLE "projects"
        DROP COLUMN IF EXISTS "chatWelcomeMessage",
        DROP COLUMN IF EXISTS "chatMode"
    `);
  }
}
