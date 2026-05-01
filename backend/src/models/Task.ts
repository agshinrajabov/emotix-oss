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
import { Project } from './Project';
import { Agent } from './Agent';
import { Deliverable } from './Deliverable';

// ✅ PROPER TYPE DEFINITION: Task status enum
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'blocked' | 'pending_approval' | 'cancelled' | 'failed';

@Entity('tasks')
@Index(['status'])
@Index(['parentTaskId'])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Project, (project) => project.tasks, { onDelete: 'CASCADE' })
  project: Project;

  @Column("varchar")
  title: string;

  @Column("varchar", { nullable: true })
  description: string | null;

  @Column('varchar', { default: 'pending' })
  status: TaskStatus; // Proper type instead of 'string'

  @Column('varchar', { default: 'medium' })
  priority: string; // 'low', 'medium', 'high', 'urgent'

  @ManyToOne(() => Agent, (agent) => agent.tasks, { nullable: true, onDelete: 'SET NULL' })
  assignedTo: Agent | null;

  @Column('jsonb', { nullable: true })
  result: any | null; // TaskResult — see types/services.ts for shape contract

  @Column("varchar", { nullable: true })
  deadline: Date | null;

  // 🎯 Task Planning & Sub-tasks
  @Column('uuid', { nullable: true })
  parentTaskId: string | null;

  @ManyToOne(() => Task, (task) => task.subtasks, { nullable: true, onDelete: 'SET NULL' })
  parentTask: Task | null;

  @OneToMany(() => Task, (task) => task.parentTask)
  subtasks: Task[];

  @Column('int', { default: 0 })
  progress: number; // 0-100% completion

  @Column('boolean', { default: true })
  autoPlanning: boolean; // Enable/disable automatic sub-task planning

  @Column('boolean', { default: false })
  isPlanGenerated: boolean; // Whether plan has been generated

  // 📊 Subtask Ordering
  @Column('int', { nullable: true })
  order: number | null; // Order of subtask within parent task (for sequential execution)

  // 🔧 Required Tool (for forced tool execution)
  @Column('varchar', { nullable: true })
  requiredTool: string | null; // Tool name that MUST be used for this task (e.g., 'web_search', 'analyze_competitors')

  // 🎯 Output Mode (for human-like agent responses)
  @Column('varchar', { nullable: true, default: 'auto' })
  outputMode: 'tool_required' | 'text_allowed' | 'auto' | null; // Controls whether task requires visual tool or can be text-only

  // 🚫 Blocked Reason (why task failed/blocked)
  @Column('text', { nullable: true })
  blockedReason: string | null; // Human-readable reason why task is blocked (if status === 'blocked')

  // 💰 Task Weight (for usage limits)
  @Column('decimal', { precision: 10, scale: 2, nullable: true, default: null })
  estimatedWeight: number | null; // Estimated before execution

  @Column('decimal', { precision: 10, scale: 2, nullable: true, default: null })
  actualWeight: number | null; // Actual after completion

  @Column('int', { nullable: true, default: null })
  actualTokensUsed: number | null; // Actual tokens consumed

  @Column('varchar', { nullable: true, default: null })
  actualModelUsed: string | null; // Which model was used

  @Column('jsonb', { nullable: true, default: null })
  actualToolsUsed: string[] | null; // Which tools were used

  // 📦 Deliverables
  @OneToMany(() => Deliverable, (deliverable) => deliverable.task)
  deliverables: Deliverable[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column("varchar", { nullable: true })
  completedAt: Date | null;

  // 🔄 Workflow Metadata
  @Column('jsonb', { nullable: true })
  metadata: {
    workflowExecutionId?: string;
    workflowNodeId?: string;
    workflowContext?: any;
    [key: string]: any;
  } | null;
}

