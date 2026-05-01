import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgentColorAndProfilePicture1730000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if color column exists
    const colorExists = await queryRunner.query(`
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'agents' AND column_name = 'color'
    `);
    if (!colorExists || colorExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "agents" 
        ADD COLUMN "color" VARCHAR(7) DEFAULT '#6172F3'
      `);
    }

    // Check if profile_picture column exists
    const profilePictureExists = await queryRunner.query(`
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'agents' AND column_name = 'profile_picture'
    `);
    if (!profilePictureExists || profilePictureExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "agents" 
        ADD COLUMN "profile_picture" TEXT
      `);
    }

    // Make avatarConfig nullable for backward compatibility (only if NOT NULL)
    const avatarConfigInfo = await queryRunner.query(`
      SELECT is_nullable FROM information_schema.columns 
      WHERE table_name = 'agents' AND column_name = 'avatar_config'
    `);
    if (avatarConfigInfo && avatarConfigInfo[0] && avatarConfigInfo[0].is_nullable === 'NO') {
      await queryRunner.query(`
        ALTER TABLE "agents" 
        ALTER COLUMN "avatar_config" DROP NOT NULL
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove color column
    await queryRunner.query(`
      ALTER TABLE "agents" 
      DROP COLUMN "color"
    `);

    // Remove profilePicture column
    await queryRunner.query(`
      ALTER TABLE "agents" 
      DROP COLUMN "profile_picture"
    `);

    // Restore avatarConfig NOT NULL constraint
    await queryRunner.query(`
      ALTER TABLE "agents" 
      ALTER COLUMN "avatar_config" SET NOT NULL
    `);
  }
}

