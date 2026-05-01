import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Project } from './Project';
import { Agent } from './Agent';

@Entity('design_artifacts')
export class DesignArtifact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @ManyToOne(() => Agent)
  @JoinColumn({ name: 'createdById' })
  createdBy: Agent;

  @Column("varchar")
  artifactType: string; // 'wireframe', 'mockup', 'prototype', 'research_report'

  @Column("varchar")
  name: string;

  @Column("varchar", { nullable: true })
  description: string | null;

  // File Data
  @Column("varchar", { nullable: true })
  fileUrl: string | null;

  @Column("varchar", { nullable: true })
  thumbnailUrl: string | null;

  @Column("varchar", { nullable: true })
  fileSize: number | null;

  // Version Control
  @Column('varchar', { default: '1.0' })
  version: string;

  @ManyToOne(() => DesignArtifact, { nullable: true })
  @JoinColumn({ name: 'parentArtifactId' })
  parentArtifact: DesignArtifact | null;

  // Metadata
  @Column('jsonb', { nullable: true })
  metadata: any | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

