import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Agent } from './Agent';
import { Workspace } from './Workspace';
import { Task } from './Task';

@Entity('approval_requests')
export class ApprovalRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  workspace: Workspace;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE' })
  requester: Agent;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE' })
  approver: Agent;

  @ManyToOne(() => Task, { nullable: true, onDelete: 'SET NULL' })
  task: Task | null;

  @Column({ type: 'text' })
  decision: string;

  @Column({ type: 'jsonb', nullable: true })
  context: any;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';

  @Column({ type: 'text', nullable: true })
  approverFeedback: string | null;

  @Column({ type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

