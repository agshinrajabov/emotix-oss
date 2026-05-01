import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCascadeDeleteToUserAgentChats1770217300000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Drop the existing foreign key constraint on agent
        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            DROP CONSTRAINT IF EXISTS "FK_798bfc1c721a549b9232d991dfa"
        `);

        // Clean up orphaned records (chats referencing deleted agents)
        await queryRunner.query(`
            DELETE FROM "user_agent_chats"
            WHERE "agentId" NOT IN (SELECT "id" FROM "agents")
        `);

        // Clean up orphaned records (chats referencing deleted users)
        await queryRunner.query(`
            DELETE FROM "user_agent_chats"
            WHERE "userId" NOT IN (SELECT "id" FROM "users")
        `);

        // Re-create with ON DELETE CASCADE
        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            ADD CONSTRAINT "FK_798bfc1c721a549b9232d991dfa"
            FOREIGN KEY ("agentId") REFERENCES "agents"("id")
            ON DELETE CASCADE
        `);

        // Also update the user FK if it doesn't have cascade
        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            DROP CONSTRAINT IF EXISTS "FK_user_agent_chats_user"
        `);

        // Find the actual user FK name and update it
        const userFkResult = await queryRunner.query(`
            SELECT constraint_name
            FROM information_schema.table_constraints
            WHERE table_name = 'user_agent_chats'
            AND constraint_type = 'FOREIGN KEY'
            AND constraint_name LIKE '%user%'
        `);

        if (userFkResult.length > 0) {
            const userFkName = userFkResult[0].constraint_name;
            await queryRunner.query(`
                ALTER TABLE "user_agent_chats"
                DROP CONSTRAINT IF EXISTS "${userFkName}"
            `);
        }

        // Re-create user FK with cascade
        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            ADD CONSTRAINT "FK_user_agent_chats_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Revert to non-cascading constraints
        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            DROP CONSTRAINT IF EXISTS "FK_798bfc1c721a549b9232d991dfa"
        `);

        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            ADD CONSTRAINT "FK_798bfc1c721a549b9232d991dfa"
            FOREIGN KEY ("agentId") REFERENCES "agents"("id")
        `);

        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            DROP CONSTRAINT IF EXISTS "FK_user_agent_chats_userId"
        `);

        await queryRunner.query(`
            ALTER TABLE "user_agent_chats"
            ADD CONSTRAINT "FK_user_agent_chats_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
        `);
    }
}
