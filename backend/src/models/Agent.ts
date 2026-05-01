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
import { Workspace } from './Workspace';
import { AgentMessage } from './AgentMessage';
import { Task } from './Task';

export interface AvatarConfig {
  baseType: string;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  outfit: string;
  accessories: string[];
}

export interface Position {
  x: number;
  y: number;
  rotation: number;
}

export interface PersonalityTraits {
  communicationStyle: 'formal' | 'casual' | 'friendly';
  decisionMaking: 'data-driven' | 'intuitive' | 'collaborative';
  workStyle: 'fast' | 'thorough' | 'creative';
}

@Entity('agents')
@Index(['isActive'])
export class Agent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, (workspace) => workspace.agents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column('uuid')
  @Index()
  workspaceId: string;

  @Column("varchar")
  name: string;

  @Column("varchar")
  role: string; // 'ux_researcher', 'ux_designer', 'head_of_ux', etc.

  @Column("varchar")
  seniorityLevel: string; // 'junior', 'mid', 'senior', 'lead'

  // ✅ NEW: Simplified appearance (color + optional profile picture)
  @Column('varchar', { default: '#6172F3', nullable: true })
  color: string; // Agent card background color
  
  @Column('text', { nullable: true })
  profilePicture: string | null; // Base64 or URL

  // ⚠️ DEPRECATED: Keep for backward compatibility
  @Column('jsonb', { nullable: true })
  avatarConfig: AvatarConfig | null;

  // DYNAMIC POSITIONING - User places agent anywhere!
  @Column('jsonb')
  position: Position;

  @Column('jsonb')
  personalityTraits: PersonalityTraits;

  // Agent Configuration
  @Column('varchar', { default: 'openai' })
  llmProvider: string;

  @Column('varchar', { default: 'gpt-4o-mini' })
  llmModel: string;

  @Column('text')
  systemPrompt: string;

  @Column('decimal', { default: 0.7 })
  temperature: number;

  @Column('jsonb', { default: [] })
  skills: string[]; // ['user_research', 'wireframing', 'prototyping']

  // Hierarchy - Dynamic reporting structure
  @ManyToOne(() => Agent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reportsToId' })
  reportsTo: Agent | null;

  @Column('boolean', { default: false })
  canApproveDecisions: boolean;

  @Column('varchar', { default: 'idle' })
  status: string; // 'idle', 'working', 'thinking', 'communicating'

  @OneToMany(() => AgentMessage, (message) => message.sender)
  sentMessages: AgentMessage[];

  @OneToMany(() => AgentMessage, (message) => message.receiver)
  receivedMessages: AgentMessage[];

  @OneToMany(() => Task, (task) => task.assignedTo)
  tasks: Task[];

  @Column('boolean', { default: true })
  isActive: boolean;

  // 🎯 Smart Background Mode: Virtual agents that work behind the scenes
  @Column('boolean', { default: true })
  isVisible: boolean; // false = hidden from workspace view (background agent)

  @Column('boolean', { default: false })
  isAutoCreated: boolean; // true = created by AI Autopilot, not user

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

