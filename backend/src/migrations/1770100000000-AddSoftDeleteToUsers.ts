import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddSoftDeleteToUsers1770100000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add deletedAt column for soft delete
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'deleted_at',
        type: 'timestamp',
        isNullable: true,
        default: null,
      })
    );

    // Add index for performance on deleted_at queries
    await queryRunner.query(`
      CREATE INDEX "IDX_users_deleted_at" ON "users" ("deleted_at");
    `);

    // Migration completed - soft delete support added
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_users_deleted_at";
    `);

    // Remove column
    await queryRunner.dropColumn('users', 'deleted_at');

    // Migration reverted - soft delete support removed
  }
}
