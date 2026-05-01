import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, JoinColumn } from 'typeorm';
import { Workspace } from './Workspace';
import { Agent } from './Agent';

/**
 * ✅ AUTONOMOUS CYCLE MODEL
 * Tracks each 24/7 analysis & execution cycle
 * PO Agent analyzes project every N hours
 */

@Entity('autonomous_cycles')
export class AutonomousCycle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Workspace)
  @JoinColumn({ name: 'workspaceId' })
  workspace!: Workspace;

  @Column('uuid')
  workspaceId!: string;

  @ManyToOne(() => Agent)
  @JoinColumn({ name: 'poAgentId' })
  poAgent!: Agent;

  @Column('uuid')
  poAgentId!: string;

  @Column('int')
  cycleNumber!: number; // 1, 2, 3, ...

  // 📊 PROJECT HEALTH ANALYSIS
  @Column('jsonb')
  healthAnalysis!: {
    overallScore: number;          // 0-100
    completedTasks: number;
    averageQuality: number;
    gapsIdentified: string[];
    strengths: string[];
    weaknesses: string[];
    recommendations: string[];
  };

  // 🎯 TASKS GENERATED THIS CYCLE
  @Column('int', { default: 0 })
  tasksGenerated!: number;

  @Column('int', { default: 0 })
  tasksAutoApproved!: number;

  @Column('int', { default: 0 })
  tasksAutoRejected!: number;

  @Column('int', { default: 0 })
  tasksExecuted!: number;

  @Column('int', { default: 0 })
  tasksCompleted!: number;

  @Column('int', { default: 0 })
  tasksFailed!: number;

  // 💰 COST TRACKING
  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  totalCost!: number; // USD

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  budgetRemaining!: number;

  // ⏱️ TIMING
  @Column('timestamp')
  startedAt!: Date;

  @Column('timestamp', { nullable: true })
  completedAt?: Date;

  @Column('int', { nullable: true })
  duration?: number; // seconds

  @Column('varchar', { default: 'running' })
  status!: 'running' | 'completed' | 'failed' | 'stopped';

  // 🧠 LEARNING DATA
  @Column('jsonb', { nullable: true })
  learnings?: {
    successfulPatterns: string[];
    failedPatterns: string[];
    qualityImprovements: number;
    avgPredictionAccuracy: number;
  };

  // 📋 WORKFLOW TEMPLATE GENERATION
  @Column('boolean', { default: false })
  templateGenerated!: boolean;

  @Column('uuid', { nullable: true })
  generatedTemplateId?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

