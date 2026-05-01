import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { Agent } from './Agent';
import { Workspace } from './Workspace';
import { Project } from './Project';
import { Task } from './Task';

export type MemoryType = 'project_insight' | 'task_pattern' | 'decision' | 'feedback' | 'best_practice';
export type MemoryCategory = 'ux_research' | 'design' | 'usability' | 'user_feedback' | 'metrics' | 'general';

/**
 * AgentMemory Model
 * Stores agent learnings with semantic embeddings for intelligent recall
 */
@Entity('agent_memories')
@Index(['agent', 'workspace'])
@Index(['memoryType', 'category'])
@Index(['importance'])
export class AgentMemory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Relations
  @ManyToOne(() => Agent, { eager: true })
  @JoinColumn({ name: 'agentId' })
  agent!: Agent;

  @ManyToOne(() => Workspace, { eager: true })
  @JoinColumn({ name: 'workspaceId' })
  workspace!: Workspace;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: 'sourceProjectId' })
  sourceProject?: Project | null;

  @ManyToOne(() => Task, { nullable: true })
  @JoinColumn({ name: 'sourceTaskId' })
  sourceTask?: Task | null;

  // Memory Content
  @Column({ type: 'varchar', length: 50 })
  memoryType!: MemoryType;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'text', nullable: true })
  summary?: string | null; // Short summary for quick review

  // Vector Embedding (1536 dimensions for OpenAI text-embedding-3-small)
  @Column({ type: 'jsonb', nullable: true })
  embedding?: number[] | null;

  // Classification & Context
  @Column({ type: 'varchar', length: 50 })
  category!: MemoryCategory;

  @Column({ type: 'jsonb', default: [] })
  tags!: string[];

  // Related context
  @Column({ type: 'jsonb', nullable: true })
  relatedContext?: {
    projectName?: string;
    taskTitle?: string;
    userFeedback?: string;
    metrics?: Record<string, number>;
    decisions?: string[];
  } | null;

  // Memory Quality Metrics
  @Column({ type: 'float', default: 0.5 })
  importance!: number; // 0-1 (how important this memory is)

  @Column({ type: 'float', default: 0.8 })
  confidence!: number; // 0-1 (how confident we are in this learning)

  @Column({ type: 'int', default: 0 })
  accessCount!: number; // How many times this memory was recalled

  @Column({ type: 'timestamp', nullable: true })
  lastAccessedAt?: Date | null;

  // Learning source
  @Column({ type: 'varchar', length: 50, default: 'automatic' })
  learningSource!: 'automatic' | 'manual' | 'feedback' | 'approval';

  // Outcome (for learning from results)
  @Column({ type: 'jsonb', nullable: true })
  outcome?: {
    success?: boolean;
    metrics?: Record<string, number>;
    userSatisfaction?: number;
    notes?: string;
  } | null;

  // Timestamps
  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Soft delete for memory archiving
  @Column({ type: 'boolean', default: false })
  isArchived!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  archivedAt?: Date | null;

  /**
   * Calculate memory relevance based on recency, access count, and importance
   */
  calculateRelevance(): number {
    const recencyFactor = this.calculateRecencyFactor();
    const accessFactor = Math.min(this.accessCount / 10, 1); // Cap at 10 accesses
    const importanceFactor = this.importance;

    // Weighted average
    return (recencyFactor * 0.3 + accessFactor * 0.3 + importanceFactor * 0.4);
  }

  /**
   * Calculate recency factor (newer = higher score)
   */
  private calculateRecencyFactor(): number {
    const now = new Date().getTime();
    const created = this.createdAt.getTime();
    const daysSinceCreation = (now - created) / (1000 * 60 * 60 * 24);

    // Exponential decay: score = e^(-days/30)
    // After 30 days, relevance is ~37%, after 60 days ~13%
    return Math.exp(-daysSinceCreation / 30);
  }

  /**
   * Update access tracking
   */
  recordAccess(): void {
    this.accessCount += 1;
    this.lastAccessedAt = new Date();
  }

  /**
   * Archive this memory
   */
  archive(): void {
    this.isArchived = true;
    this.archivedAt = new Date();
  }
}

