import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Agent } from './Agent';
import { Workspace } from './Workspace';

@Entity('agent_connections')
export class AgentConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  workspace: Workspace;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE' })
  fromAgent: Agent;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE' })
  toAgent: Agent;

  @Column({
    type: 'varchar',
    length: 50,
  })
  connectionType: 'reports_to' | 'approval' | 'collaboration';

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'smart',
    nullable: true,
  })
  approvalMode: 'smart' | 'force' | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

