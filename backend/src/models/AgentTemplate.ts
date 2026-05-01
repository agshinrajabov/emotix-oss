import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * AgentTemplate - Template registry for agent roles
 * 
 * These templates define the available agent types that AI can suggest
 * when creating a Digital Office. Templates are NOT hardcoded - they're
 * stored in the database and can be managed via admin panel.
 */
@Entity('agent_templates')
export class AgentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar', { length: 100 })
  role: string; // e.g., "UX Researcher", "Product Designer", "Business Analyst"

  @Column('varchar', { length: 50 })
  category: string; // e.g., "research", "design", "development", "analytics", "strategy"

  @Column('text')
  description: string; // What this agent does

  @Column('text', { array: true, default: '{}' })
  defaultTools: string[]; // e.g., ["conduct_ai_interview", "create_ai_survey"]

  @Column('text')
  defaultPersona: string; // System prompt for this agent type

  @Column('varchar', { length: 50, default: 'user' })
  icon: string; // Lucide icon name

  @Column('varchar', { length: 7, default: '#6172F3' })
  color: string; // Default color for this agent type

  @Column('text', { array: true, default: '{}' })
  suggestedSkills: string[]; // Skills this agent typically has

  @Column('varchar', { length: 20, default: 'mid' })
  defaultSeniority: string; // 'junior', 'mid', 'senior', 'lead'

  @Column('boolean', { default: true })
  isActive: boolean; // Can be disabled without deleting

  @Column('int', { default: 0 })
  usageCount: number; // Track how often this template is used

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
