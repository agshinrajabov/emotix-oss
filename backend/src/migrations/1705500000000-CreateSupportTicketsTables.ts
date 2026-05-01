import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSupportTicketsTables1705500000000 implements MigrationInterface {
  name = 'CreateSupportTicketsTables1705500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create support_tickets table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_tickets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "category" varchar(50) NOT NULL,
        "subject" varchar(255) NOT NULL,
        "message" text NOT NULL,
        "email" varchar(255) NOT NULL,
        "attachments" jsonb,
        "status" varchar(20) NOT NULL DEFAULT 'open',
        "response" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_support_tickets" PRIMARY KEY ("id"),
        CONSTRAINT "FK_support_tickets_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // Create support_ticket_replies table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "support_ticket_replies" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ticketId" uuid NOT NULL,
        "adminId" uuid,
        "message" text NOT NULL,
        "isInternal" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_support_ticket_replies" PRIMARY KEY ("id"),
        CONSTRAINT "FK_support_ticket_replies_ticket" FOREIGN KEY ("ticketId") REFERENCES "support_tickets"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_support_ticket_replies_admin" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    // Create indexes
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_support_tickets_userId" ON "support_tickets" ("userId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_support_tickets_status" ON "support_tickets" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_support_ticket_replies_ticketId" ON "support_ticket_replies" ("ticketId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_ticket_replies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "support_tickets"`);
  }
}
