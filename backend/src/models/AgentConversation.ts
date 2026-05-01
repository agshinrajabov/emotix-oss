import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Tracks conversation threads between agents
 * This helps group related messages together
 */
@Entity('agent_conversations')
export class AgentConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column("varchar")
  workspaceId: string;

  @Column('simple-array')
  participantIds: string[]; // Array of agent IDs

  @Column("varchar")
  topic: string; // e.g., 'Task #123 Discussion', 'Design Review'

  @Column('varchar', { default: 'active' })
  status: string; // 'active', 'resolved', 'archived'

  @Column('jsonb', { nullable: true })
  metadata: any | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

