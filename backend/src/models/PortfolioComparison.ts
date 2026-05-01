import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Workspace } from './Workspace';
import { User } from './User';

@Entity('portfolio_comparisons')
@Index(['workspaceId', 'createdAt'])
export class PortfolioComparison {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  workspaceId: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column('jsonb')
  projectIds: string[];

  @Column('jsonb')
  reportIds: string[];

  @Column({ type: 'text', nullable: true })
  recommendation: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  shareToken: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
