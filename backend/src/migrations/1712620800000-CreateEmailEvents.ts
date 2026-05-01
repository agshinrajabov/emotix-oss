import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEmailEvents1712620800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS email_events (
        id SERIAL PRIMARY KEY,
        event_type VARCHAR(50) NOT NULL,
        email_id VARCHAR(255),
        recipient VARCHAR(255),
        subject VARCHAR(500),
        clicked_link TEXT,
        event_data JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_email_events_type ON email_events (event_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_email_events_recipient ON email_events (recipient)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_email_events_created ON email_events (created_at)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS email_events');
  }
}
