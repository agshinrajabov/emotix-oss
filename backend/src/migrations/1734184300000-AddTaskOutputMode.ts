import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add outputMode field to tasks table
 * 
 * This field enables "human-like" agent responses:
 * - tool_required: Must use a visual tool (current behavior)
 * - text_allowed: Can produce text-only response (new!)
 * - auto: AI decides based on task content (recommended)
 */
export class AddTaskOutputMode1734184300000 implements MigrationInterface {
    name = 'AddTaskOutputMode1734184300000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if old snake_case column exists and rename, or add new camelCase column
        const hasSnakeCase = await queryRunner.query(`
            SELECT column_name FROM information_schema.columns 
            WHERE table_name='tasks' AND column_name='output_mode'
        `);
        
        if (hasSnakeCase && hasSnakeCase.length > 0) {
            // Rename old snake_case column to camelCase
            await queryRunner.query(`
                ALTER TABLE "tasks" 
                RENAME COLUMN "output_mode" TO "outputMode"
            `);
            console.log('✅ Renamed output_mode to outputMode');
        } else {
            // Add new camelCase column
            await queryRunner.query(`
                ALTER TABLE "tasks" 
                ADD COLUMN IF NOT EXISTS "outputMode" VARCHAR(20) DEFAULT 'auto'
            `);
            console.log('✅ Added outputMode column to tasks table');
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "tasks" 
            DROP COLUMN IF EXISTS "outputMode"
        `);
        
        console.log('⬇️ Removed outputMode column from tasks table');
    }
}
