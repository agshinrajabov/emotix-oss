import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserProfileFields1730300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check and add columns only if they don't exist
    const columns = [
      { name: 'phone', type: 'character varying' },
      { name: 'location', type: 'character varying' },
      { name: 'timezone', type: 'character varying' },
      { name: 'bio', type: 'text' },
    ];
    
    for (const col of columns) {
      const exists = await queryRunner.query(`
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = '${col.name}'
      `);
      if (!exists || exists.length === 0) {
        await queryRunner.query(`
          ALTER TABLE "users" 
          ADD COLUMN "${col.name}" ${col.type}
        `);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" 
      DROP COLUMN "phone",
      DROP COLUMN "location",
      DROP COLUMN "timezone",
      DROP COLUMN "bio";
    `);
  }
}

