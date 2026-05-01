import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

/**
 * Global Settings Model
 * Stores platform-wide configuration (AI model strategy, quality thresholds, etc.)
 * Managed by SuperAdmin only
 */
@Entity('global_settings')
export class GlobalSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // AI Model Strategy
  @Column({
    type: 'varchar',
    length: 50,
    default: 'openai_only',
  })
  aiModelStrategy: 'gemini_first' | 'cost_optimized' | 'hybrid' | 'openai_only' | 'deepseek_only' | 'deepseek_preferred';

  // Quality threshold for deliverables (0-10 scale)
  @Column({
    type: 'decimal',
    precision: 3,
    scale: 1,
    default: 7.0,
  })
  qualityThreshold: number;

  // Hybrid configuration
  @Column({
    type: 'jsonb',
    default: {
      deepseekForSimpleTasks: true,
      openaiForWebSearch: true, // Always true (DeepSeek doesn't support web_search)
      openaiForApprovals: true,
      qualityRetryEnabled: true,
    },
  })
  hybridConfig: {
    deepseekForSimpleTasks: boolean;
    openaiForWebSearch: boolean;
    openaiForApprovals: boolean;
    qualityRetryEnabled: boolean;
  };

  // DeepSeek API configuration (optional, can be null if not using DeepSeek)
  @Column({ type: 'varchar', length: 255, nullable: true })
  deepseekApiKey: string | null;

  @Column({ type: 'varchar', length: 255, default: 'https://api.deepseek.com/v1' })
  deepseekApiEndpoint: string;

  // Feature flags
  @Column({ type: 'boolean', default: true })
  enableCostTracking: boolean;

  @Column({ type: 'boolean', default: true })
  enableQualityMonitoring: boolean;

  // Platform feature toggles (024-superadmin-overhaul)
  @Column({ type: 'jsonb', nullable: true })
  featureToggles: {
    guestSessionsEnabled: boolean;
    blogEnabled: boolean;
    startupProgramEnabled: boolean;
    autonomousModeEnabled: boolean;
  } | null;

  // Max agents dispatched per message (026-dynamic-agent-pipeline)
  @Column({ type: 'int', default: 5 })
  maxAgentsPerMessage: number;

  // Credit pricing per action type (024-superadmin-overhaul)
  @Column({ type: 'jsonb', nullable: true })
  creditPricing: {
    perMessage: number;
    perDeliverable: number;
    perWebSearch: number;
    perSession: number;
    welcomeBonus: number;
  } | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

