import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  Index,
} from 'typeorm';
import { User } from './User';
import { Agent } from './Agent';
import { Project } from './Project';

@Entity('workspaces')
@Index(['ownerId'])
export class Workspace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column("varchar")
  name: string;

  @Column("varchar", { nullable: true })
  description: string | null;

  @Column('uuid')
  ownerId: string;

  @ManyToOne(() => User, (user) => user.workspaces, { onDelete: 'CASCADE' })
  owner: User;

  @OneToMany(() => Agent, (agent) => agent.workspace)
  agents: Agent[];

  @OneToMany(() => Project, (project) => project.workspace)
  projects: Project[];

  @Column('varchar', { default: 'default-office' })
  backgroundTheme: string; // e.g., 'default-office', 'modern-office', 'cozy-office'

  @Column('boolean', { default: true })
  isActive: boolean;

  // 🤖 AUTONOMOUS MODE CONFIGURATION
  @Column('jsonb', { nullable: true })
  autonomousConfig?: {
    enabled: boolean;
    poAgentId?: string | null;      // Can be null for background mode
    backgroundMode?: boolean;       // Run without visible agent
    cycleInterval: number;          // Hours between cycles (default: 2 for human-like frequency)
    qualityThreshold: number;       // Min predicted quality to auto-run (default: 70)
    safetyLimits: {
      maxCostPerDay: number;        // USD (default: 10)
      maxTasksPerDay: number;       // (default: 20)
      maxConcurrentTasks: number;   // (default: 3)
    };
    notifications: {
      dailySummary: boolean;
      criticalOnly: boolean;
      emailAlerts: boolean;
    };
    learningEnabled: boolean;       // Learn from past cycles
    lastCycleAt?: Date;
    nextCycleAt?: Date;
  };

  @Column('boolean', { default: false })
  autonomousModeActive!: boolean;

  // 🧠 AUTONOMOUS PHASE & GOALS (AI self-management)
  @Column('varchar', { default: 'idle' })
  autonomousPhase!: 'idle' | 'analyzing' | 'active' | 'goal_reached' | 'paused';

  @Column('jsonb', { nullable: true })
  autonomousGoals?: {
    // AI-determined goals
    targetQualityScore: number;        // AI decides: "Need to reach 85%"
    currentQualityScore: number;       // Current score
    identifiedGaps: string[];          // ["Missing user interviews", "Weak competitor analysis"]
    targetGapsClosed: string[];        // Gaps AI wants to close
    estimatedCycles: number;           // AI estimates: "Need 5 cycles"
    cyclesCompleted: number;           // Current progress
    
    // Completion criteria (AI decides when to stop)
    minQualityReached: boolean;        // Quality goal met?
    allGapsClosed: boolean;            // All gaps addressed?
    qualityPlateau: boolean;           // No improvement in 3 cycles?
    
    // Timing
    startedAt?: Date;                  // When goals were set
    completedAt?: Date;                // When goals were achieved
    lastAnalysisAt?: Date;             // Last deep analysis
    nextAnalysisAt?: Date;             // Next scheduled re-analysis (7 days after completion)
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

