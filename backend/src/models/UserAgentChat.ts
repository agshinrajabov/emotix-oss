import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  Index,
} from 'typeorm';
import { User } from './User';
import { Agent } from './Agent';
import type { CardType, CardData } from '../types/chat.types';

@Entity('user_agent_chats')
@Index(['projectId'])
@Index(['timestamp'])
@Index(['deliverableGroupId'])
export class UserAgentChat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE', nullable: true })
  agent: Agent | null;

  @Column('varchar')
  senderType: 'user' | 'agent' | 'system';

  @Column('text')
  content: string;

  @Column('jsonb', { nullable: true })
  metadata: {
    agentMemoryContext?: any[];
    recentTasks?: any[];
    conversationContext?: string;
    shareToken?: string;
    isPublic?: boolean;
    viewCount?: number;
  } | null;

  /**
   * 💬 Chat-First UX: Card fields (006-chat-first-ux)
   */
  @Column({ type: 'varchar', length: 50, nullable: true })
  cardType: CardType | null;

  @Column({ type: 'jsonb', nullable: true })
  cardData: CardData | null;

  /** Explicit session/project scoping — null on legacy agent chat rows */
  @Column({ type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  mentions: {
    agents: Array<{ agentId: string; agentName: string }>;
    projects: Array<{ projectId: string; projectName: string }>;
  } | null;

  /**
   * 🎯 Multi-Deliverable: Groups multiple cards from the same agent analysis (012-agent-rich-output)
   */
  @Column({ type: 'uuid', nullable: true })
  deliverableGroupId: string | null;

  @Column({ type: 'int', nullable: true })
  deliverableSequence: number | null;

  @CreateDateColumn()
  timestamp: Date;
}

