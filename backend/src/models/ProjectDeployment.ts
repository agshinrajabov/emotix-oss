/**
 * ProjectDeployment Entity
 * 
 * Tracks static site deployments to Cloudflare Pages.
 * Each project can have one active deployment at a time.
 */

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Project } from './Project';
import { LandingPageAnalytics } from './LandingPageAnalytics';

export type DeploymentStatus = 'pending' | 'building' | 'live' | 'failed' | 'deleted';

@Entity('project_deployments')
export class ProjectDeployment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  @Index()
  projectId!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project!: Project;

  @Column({ type: 'varchar', length: 63 })
  @Index({ unique: true })
  subdomain!: string; // e.g., "airline-gabbe"

  @Column({ type: 'varchar', length: 255, nullable: true })
  cloudflareProjectId!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  cloudflareDeploymentId!: string | null;

  @Column({ type: 'varchar', length: 255 })
  deploymentUrl!: string; // e.g., "airline-gabbe.emotix.app"

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  status!: DeploymentStatus;

  @Column({ type: 'text', nullable: true })
  errorMessage!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  buildLogs!: Array<{ timestamp: string; message: string }> | null;

  @Column({ type: 'jsonb', nullable: true })
  siteConfig!: {
    title?: string;
    description?: string;
    pages?: number;
    framework?: string;
    analytics?: boolean;
  } | null;

  @Column({ type: 'timestamp', nullable: true })
  lastDeployedAt!: Date | null;

  // Analytics columns (005-retention-engine)
  @Column('boolean', { default: false })
  analyticsEnabled!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  trackingScriptVersion!: string | null;

  @Column({ type: 'int', default: 0 })
  totalLifetimeVisitors!: number;

  @Column({ type: 'int', default: 0 })
  totalLifetimeSignups!: number;

  @OneToMany(() => LandingPageAnalytics, (analytics) => analytics.deployment)
  analytics!: LandingPageAnalytics[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
