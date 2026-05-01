import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  Index,
} from 'typeorm';
import { Agent } from './Agent';

@Entity('agent_messages')
@Index(['sender'])
@Index(['receiver'])
@Index(['timestamp'])
export class AgentMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Agent, (agent) => agent.sentMessages)
  sender: Agent;

  @ManyToOne(() => Agent, (agent) => agent.receivedMessages)
  receiver: Agent;

  @Column('text')
  content: string;

  @Column('varchar', { default: 'message' })
  type: string; // 'message', 'approval_request', 'approval_response', 'notification'

  @Column('jsonb', { nullable: true })
  metadata: any | null; // For additional context (e.g., decision details, approval info)

  @Column('boolean', { default: false })
  isRead: boolean;

  @CreateDateColumn()
  timestamp: Date;
}

