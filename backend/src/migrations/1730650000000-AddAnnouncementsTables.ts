import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAnnouncementsTables1730650000000 implements MigrationInterface {
  name = 'AddAnnouncementsTables1730650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create announcements table
    await queryRunner.query(`
      CREATE TABLE "announcements" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "version" character varying(50) NOT NULL,
        "title" character varying(255) NOT NULL,
        "description" text NOT NULL,
        "type" character varying NOT NULL DEFAULT 'feature',
        "imageUrl" character varying(500),
        "isHighlight" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "order" integer NOT NULL DEFAULT 0,
        "publishedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_announcements" PRIMARY KEY ("id")
      )
    `);

    // Create user_announcements table
    await queryRunner.query(`
      CREATE TABLE "user_announcements" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "announcementId" uuid NOT NULL,
        "readAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_announcements" PRIMARY KEY ("id")
      )
    `);

    // Create unique index
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_user_announcement_unique" 
      ON "user_announcements" ("userId", "announcementId")
    `);

    // Add foreign keys
    await queryRunner.query(`
      ALTER TABLE "user_announcements" 
      ADD CONSTRAINT "FK_user_announcements_userId" 
      FOREIGN KEY ("userId") REFERENCES "users"("id") 
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "user_announcements" 
      ADD CONSTRAINT "FK_user_announcements_announcementId" 
      FOREIGN KEY ("announcementId") REFERENCES "announcements"("id") 
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    // Add check constraint for type enum
    await queryRunner.query(`
      ALTER TABLE "announcements"
      ADD CONSTRAINT "CHK_announcement_type" 
      CHECK ("type" IN ('feature', 'improvement', 'bugfix', 'announcement'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_announcements" DROP CONSTRAINT "FK_user_announcements_announcementId"`);
    await queryRunner.query(`ALTER TABLE "user_announcements" DROP CONSTRAINT "FK_user_announcements_userId"`);
    await queryRunner.query(`DROP INDEX "IDX_user_announcement_unique"`);
    await queryRunner.query(`DROP TABLE "user_announcements"`);
    await queryRunner.query(`ALTER TABLE "announcements" DROP CONSTRAINT "CHK_announcement_type"`);
    await queryRunner.query(`DROP TABLE "announcements"`);
  }
}

