import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateInvitationsTable1770500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type
    await queryRunner.query(`
      CREATE TYPE "invitation_status_enum" AS ENUM (
        'pending', 'accepted', 'verified', 'expired', 'revoked'
      );
    `);

    // Create invitations table
    await queryRunner.createTable(
      new Table({
        name: 'invitations',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'email',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'company_name',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'personal_note',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'initial_credits',
            type: 'decimal',
            precision: 12,
            scale: 2,
            isNullable: false,
          },
          {
            name: 'token',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'expires_at',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'invitation_status_enum',
            default: "'pending'",
          },
          {
            name: 'verification_code',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'verification_code_expires_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'verification_attempts',
            type: 'int',
            default: 0,
          },
          {
            name: 'invite_resend_count',
            type: 'int',
            default: 0,
          },
          {
            name: 'last_invite_resend_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'code_resend_count',
            type: 'int',
            default: 0,
          },
          {
            name: 'last_code_resend_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'invited_by_id',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'accepted_by_id',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'accepted_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'verified_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'revoked_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true
    );

    // Foreign keys
    await queryRunner.createForeignKey(
      'invitations',
      new TableForeignKey({
        columnNames: ['invited_by_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'invitations',
      new TableForeignKey({
        columnNames: ['accepted_by_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      })
    );

    // Indexes
    await queryRunner.createIndex(
      'invitations',
      new TableIndex({
        name: 'IDX_invitations_email',
        columnNames: ['email'],
      })
    );

    await queryRunner.createIndex(
      'invitations',
      new TableIndex({
        name: 'IDX_invitations_token',
        columnNames: ['token'],
        isUnique: true,
      })
    );

    await queryRunner.createIndex(
      'invitations',
      new TableIndex({
        name: 'IDX_invitations_status',
        columnNames: ['status'],
      })
    );

    await queryRunner.createIndex(
      'invitations',
      new TableIndex({
        name: 'IDX_invitations_invited_by_id',
        columnNames: ['invited_by_id'],
      })
    );

    await queryRunner.createIndex(
      'invitations',
      new TableIndex({
        name: 'IDX_invitations_expires_at',
        columnNames: ['expires_at'],
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('invitations');
    await queryRunner.query(`DROP TYPE "invitation_status_enum";`);
  }
}
