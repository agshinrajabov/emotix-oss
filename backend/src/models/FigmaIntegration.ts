import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Workspace } from './Workspace';
import { Project } from './Project';

@Entity('figma_integrations')
export class FigmaIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace)
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: 'projectId' })
  project: Project | null;

  @Column("varchar")
  figmaFileKey: string;

  @Column("varchar", { nullable: true })
  figmaFileName: string | null;

  @Column("varchar", { nullable: true })
  figmaAccessToken: string | null;

  // Sync Status
  @Column("varchar", { nullable: true })
  lastSyncAt: Date | null;

  @Column('varchar', { default: 'pending' })
  syncStatus: string; // 'pending', 'syncing', 'success', 'failed'

  @Column('jsonb', { nullable: true })
  syncError: any | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

