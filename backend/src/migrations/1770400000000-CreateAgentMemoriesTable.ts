import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from "typeorm";

export class CreateAgentMemoriesTable1770400000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(new Table({
            name: "agent_memories",
            columns: [
                {
                    name: "id",
                    type: "uuid",
                    isPrimary: true,
                    isGenerated: true,
                    generationStrategy: "uuid",
                    default: "uuid_generate_v4()"
                },
                {
                    name: "agentId",
                    type: "uuid"
                },
                {
                    name: "workspaceId",
                    type: "uuid"
                },
                {
                    name: "sourceProjectId",
                    type: "uuid",
                    isNullable: true
                },
                {
                    name: "sourceTaskId",
                    type: "uuid",
                    isNullable: true
                },
                {
                    name: "memoryType",
                    type: "varchar",
                    length: "50"
                },
                {
                    name: "title",
                    type: "varchar",
                    length: "255"
                },
                {
                    name: "content",
                    type: "text"
                },
                {
                    name: "summary",
                    type: "text",
                    isNullable: true
                },
                {
                    name: "embedding",
                    type: "jsonb",
                    isNullable: true
                },
                {
                    name: "category",
                    type: "varchar",
                    length: "50"
                },
                {
                    name: "tags",
                    type: "jsonb",
                    default: "'[]'"
                },
                {
                    name: "relatedContext",
                    type: "jsonb",
                    isNullable: true
                },
                {
                    name: "importance",
                    type: "float",
                    default: 0.5
                },
                {
                    name: "confidence",
                    type: "float",
                    default: 0.8
                },
                {
                    name: "accessCount",
                    type: "int",
                    default: 0
                },
                {
                    name: "lastAccessedAt",
                    type: "timestamp",
                    isNullable: true
                },
                {
                    name: "learningSource",
                    type: "varchar",
                    length: "50",
                    default: "'automatic'"
                },
                {
                    name: "outcome",
                    type: "jsonb",
                    isNullable: true
                },
                {
                    name: "createdAt",
                    type: "timestamp",
                    default: "now()"
                },
                {
                    name: "updatedAt",
                    type: "timestamp",
                    default: "now()"
                },
                {
                    name: "isArchived",
                    type: "boolean",
                    default: false
                },
                {
                    name: "archivedAt",
                    type: "timestamp",
                    isNullable: true
                }
            ]
        }), true);

        // Foreign keys (skip if already exist from prior synchronize)
        const table = await queryRunner.getTable("agent_memories");
        const existingFKs = table?.foreignKeys.map(fk => fk.columnNames.join(",")) ?? [];

        if (!existingFKs.includes("agentId")) {
            await queryRunner.createForeignKey("agent_memories", new TableForeignKey({
                columnNames: ["agentId"],
                referencedTableName: "agents",
                referencedColumnNames: ["id"],
                onDelete: "CASCADE"
            }));
        }

        if (!existingFKs.includes("workspaceId")) {
            await queryRunner.createForeignKey("agent_memories", new TableForeignKey({
                columnNames: ["workspaceId"],
                referencedTableName: "workspaces",
                referencedColumnNames: ["id"],
                onDelete: "CASCADE"
            }));
        }

        if (!existingFKs.includes("sourceProjectId")) {
            await queryRunner.createForeignKey("agent_memories", new TableForeignKey({
                columnNames: ["sourceProjectId"],
                referencedTableName: "projects",
                referencedColumnNames: ["id"],
                onDelete: "SET NULL"
            }));
        }

        if (!existingFKs.includes("sourceTaskId")) {
            await queryRunner.createForeignKey("agent_memories", new TableForeignKey({
                columnNames: ["sourceTaskId"],
                referencedTableName: "tasks",
                referencedColumnNames: ["id"],
                onDelete: "SET NULL"
            }));
        }

        // Indexes (skip if already exist)
        const existingIndices = table?.indices.map(idx => idx.name) ?? [];

        if (!existingIndices.includes("IDX_agent_memories_agent_workspace")) {
            await queryRunner.createIndex("agent_memories", new TableIndex({
                name: "IDX_agent_memories_agent_workspace",
                columnNames: ["agentId", "workspaceId"]
            }));
        }

        if (!existingIndices.includes("IDX_agent_memories_type_category")) {
            await queryRunner.createIndex("agent_memories", new TableIndex({
                name: "IDX_agent_memories_type_category",
                columnNames: ["memoryType", "category"]
            }));
        }

        if (!existingIndices.includes("IDX_agent_memories_importance")) {
            await queryRunner.createIndex("agent_memories", new TableIndex({
                name: "IDX_agent_memories_importance",
                columnNames: ["importance"]
            }));
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable("agent_memories");
    }
}
