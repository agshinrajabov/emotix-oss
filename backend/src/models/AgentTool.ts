import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
} from 'typeorm';
import { Agent } from './Agent';
import { Workspace } from './Workspace';

/**
 * AgentTool Model
 * 
 * Allows users to customize which tools each agent has access to.
 * Overrides default role-based tool assignment.
 * 
 * USER CONTROL: User decides which tools each agent can use!
 */

@Entity('agent_tools')
export class AgentTool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE' })
  agent: Agent;

  @ManyToOne(() => Workspace)
  workspace: Workspace;

  @Column('varchar')
  toolName: string; // e.g., 'conduct_ai_interview', 'create_journey_map'

  @Column('boolean', { default: true })
  isEnabled: boolean;

  @Column('jsonb', { nullable: true })
  customConfig: any; // Custom tool configuration (optional)

  @Column('text', { nullable: true })
  notes: string; // User notes about why this tool is assigned

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

