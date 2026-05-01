import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Credit Package Configuration
 */
export interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  priceUsd: number;
  bonusPercent: number;
  popular?: boolean;
  active: boolean;
  stripePriceId?: string;
}

/**
 * Subscription Credit Allocations
 */
export interface SubscriptionCredits {
  free: number;
  pro: number;
  team: number;
  enterprise: number;
}

/**
 * Subscription Discounts on Credit Purchases
 */
export interface SubscriptionDiscounts {
  free: number;      // 0 = can't buy
  pro: number;       // e.g., 10 = 10% discount
  team: number;
  enterprise: number;
}

/**
 * AI Autopilot Credit Settings
 */
export interface AutopilotCreditSettings {
  minBalanceToRun: number;
  creditsPerCycle: number;
  maxCyclesPerDay: number;
  pauseOnLowBalance: boolean;
  warningThreshold: number;
}

/**
 * Task-Type Specific Quality Thresholds
 * Allows different quality requirements for different task types
 */
export interface TaskTypeQualityThresholds {
  default: number;           // Default threshold (70)
  interview: number;         // Research tasks need higher quality
  survey: number;
  competitorAnalysis: number;
  journeyMap: number;
  persona: number;
  heuristicEvaluation: number;
  wireframe: number;         // Design tasks can be more flexible
  uiDesign: number;
  informationArchitecture: number;
  mindMap: number;
  flowchart: number;
  analysis: number;          // General analysis
  exploration: number;       // Exploratory tasks can be lower
  validation: number;        // Validation needs high quality
}

/**
 * Autonomous Task Retry Configuration
 */
export interface AutonomousRetryConfig {
  enabled: boolean;
  maxRetries: number;               // Maximum retry attempts (default: 3)
  baseDelayMs: number;              // Base delay between retries (default: 5000)
  maxDelayMs: number;               // Maximum delay (default: 60000)
  backoffMultiplier: number;        // Exponential backoff multiplier (default: 2)
  retryableErrors: string[];        // Error types that trigger retry
}

/**
 * Task Credit Cost Estimates
 */
export interface TaskCreditCosts {
  interview: number;
  survey: number;
  competitorAnalysis: number;
  journeyMap: number;
  persona: number;
  heuristicEvaluation: number;
  wireframe: number;
  informationArchitecture: number;
  mindMap: number;
  flowchart: number;
  chatMessage: number;
  aiDirectorCycle: number;
  webSearch: number;
  marketValidation: number;
  comprehensiveReport: number;
}

/**
 * Credit Rollover Configuration
 */
export interface RolloverConfig {
  enabled: boolean;
  maxRolloverPercent: number;
  rolloverExpireDays: number; // 0 = never expire
}

/**
 * Plan Limits Configuration
 */
export interface PlanLimits {
  maxAgents: number;
  maxProjects: number;
  maxTasksPerMonth: number;
  maxChatMessagesPerMonth: number;
  maxTokensPerMonth: number;
  maxWorkspaces: number;
  maxTaskWeightPerMonth: number;
}

export interface AllPlanLimits {
  free: PlanLimits;
  pro: PlanLimits;
  team: PlanLimits;
  enterprise: PlanLimits;
}

/**
 * Plan Pricing Configuration
 */
export interface PlanPricing {
  monthlyPrice: number;
  yearlyPrice: number;
  description: string;
  features: string[];
}

export interface AllPlanPricing {
  free: PlanPricing;
  pro: PlanPricing;
  team: PlanPricing;
  enterprise: PlanPricing;
}

/**
 * CreditConfig Entity
 * Global credit system configuration (singleton)
 * Editable from SuperAdmin
 */
@Entity('credit_config')
export class CreditConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Base pricing
  @Column('decimal', { precision: 10, scale: 6, default: 0.07 })
  baseCostPerCredit: number; // Your actual AI cost per credit

  @Column('decimal', { precision: 5, scale: 2, default: 1.5 })
  marginMultiplier: number; // Profit margin (1.5 = 50% margin)

  // Subscription allocations
  @Column('jsonb', { 
    default: { free: 100, pro: 500, team: 2000, enterprise: 10000 } // 🔧 Free tier increased to 100 for better testing
  })
  subscriptionCredits: SubscriptionCredits;

  // Credit packages for purchase
  @Column('jsonb', { 
    default: [
      { id: 'starter', name: 'Starter', credits: 50, priceUsd: 5, bonusPercent: 0, active: true },
      { id: 'standard', name: 'Standard', credits: 100, priceUsd: 10, bonusPercent: 0, popular: true, active: true },
      { id: 'pro', name: 'Pro', credits: 275, priceUsd: 25, bonusPercent: 10, active: true },
      { id: 'business', name: 'Business', credits: 550, priceUsd: 50, bonusPercent: 10, active: true },
      { id: 'enterprise', name: 'Enterprise', credits: 1100, priceUsd: 100, bonusPercent: 10, active: true },
    ]
  })
  creditPackages: CreditPackage[];

  // Subscription discounts on purchases
  @Column('jsonb', {
    default: { free: 0, pro: 10, team: 20, enterprise: 30 }
  })
  subscriptionDiscounts: SubscriptionDiscounts;

  // AI Autopilot settings
  @Column('jsonb', {
    default: {
      minBalanceToRun: 5,
      creditsPerCycle: 2,
      maxCyclesPerDay: 12,
      pauseOnLowBalance: true,
      warningThreshold: 20,
    }
  })
  autopilotCredits: AutopilotCreditSettings;

  // Task credit costs (estimates)
  @Column('jsonb', {
    default: {
      interview: 10,
      survey: 6,
      competitorAnalysis: 8,
      journeyMap: 5,
      persona: 4,
      heuristicEvaluation: 7,
      wireframe: 6,
      informationArchitecture: 5,
      mindMap: 3,
      flowchart: 4,
      chatMessage: 0.2,
      aiDirectorCycle: 2,
      webSearch: 1,
      marketValidation: 5,
      comprehensiveReport: 3,
    }
  })
  taskCreditCosts: TaskCreditCosts;

  // Rollover settings
  @Column('jsonb', {
    default: {
      enabled: true,
      maxRolloverPercent: 50,
      rolloverExpireDays: 0,
    }
  })
  rolloverConfig: RolloverConfig;

  // Plan limits (agents, projects, tasks, chat messages)
  @Column('jsonb', {
    default: {
      free: { maxAgents: 5, maxProjects: 5, maxTasksPerMonth: 50, maxChatMessagesPerMonth: 100, maxTokensPerMonth: 100000, maxWorkspaces: 1, maxTaskWeightPerMonth: 100 },
      pro: { maxAgents: 15, maxProjects: 999, maxTasksPerMonth: 300, maxChatMessagesPerMonth: 1000, maxTokensPerMonth: 5000000, maxWorkspaces: 5, maxTaskWeightPerMonth: 900 },
      team: { maxAgents: 999, maxProjects: 999, maxTasksPerMonth: 1500, maxChatMessagesPerMonth: 5000, maxTokensPerMonth: 15000000, maxWorkspaces: -1, maxTaskWeightPerMonth: 6000 },
      enterprise: { maxAgents: 9999, maxProjects: 9999, maxTasksPerMonth: 99999, maxChatMessagesPerMonth: 99999, maxTokensPerMonth: -1, maxWorkspaces: -1, maxTaskWeightPerMonth: -1 },
    }
  })
  planLimits: AllPlanLimits;

  // Plan pricing (monthly/yearly prices and features)
  @Column('jsonb', {
    default: {
      free: {
        monthlyPrice: 0,
        yearlyPrice: 0,
        description: 'Perfect for trying out Emotix',
        features: ['5 AI agents', '5 projects', 'Basic research tools', 'Community support'],
      },
      pro: {
        monthlyPrice: 29,
        yearlyPrice: 290,
        description: 'For professionals and creators',
        features: ['15 AI agents', 'Unlimited projects', 'All research tools', 'AI Autopilot', 'Priority email support', 'Export to PDF', '10% off credit purchases'],
      },
      team: {
        monthlyPrice: 99,
        yearlyPrice: 990,
        description: 'For growing teams',
        features: ['Unlimited AI agents', 'Unlimited projects', 'All research tools', 'AI Autopilot (priority)', 'Priority support + Slack', 'SSO & Advanced security', '20% off credit purchases'],
      },
      enterprise: {
        monthlyPrice: 0,
        yearlyPrice: 0,
        description: 'Custom pricing for large organizations',
        features: ['Everything in Team', 'Custom integrations', 'Dedicated support', 'SLA guarantees', '30% off credit purchases'],
      },
    }
  })
  planPricing: AllPlanPricing;

  // Task-type specific quality thresholds for autonomous operations
  @Column('jsonb', {
    default: {
      default: 70,
      interview: 75,          // Research needs higher quality
      survey: 70,
      competitorAnalysis: 75,
      journeyMap: 70,
      persona: 70,
      heuristicEvaluation: 80, // Evaluation needs high quality
      wireframe: 65,          // Design can be more flexible
      uiDesign: 70,
      informationArchitecture: 75,
      mindMap: 60,            // Ideation can be lower
      flowchart: 65,
      analysis: 70,
      exploration: 55,        // Exploratory tasks can be lower
      validation: 80,         // Validation needs high quality
    }
  })
  taskTypeQualityThresholds: TaskTypeQualityThresholds;

  // Autonomous task retry configuration
  @Column('jsonb', {
    default: {
      enabled: true,
      maxRetries: 3,
      baseDelayMs: 5000,      // 5 seconds
      maxDelayMs: 60000,      // 1 minute max
      backoffMultiplier: 2,   // Double delay each retry
      retryableErrors: [
        'timeout',
        'rate_limit',
        'temporary_failure',
        'network_error',
        'ai_service_unavailable',
      ],
    }
  })
  autonomousRetryConfig: AutonomousRetryConfig;

  // Feature flags
  @Column('boolean', { default: true })
  creditSystemEnabled: boolean;

  @Column('boolean', { default: true })
  allowCreditPurchases: boolean;

  @Column('boolean', { default: true })
  showCreditEstimates: boolean;

  @Column('boolean', { default: true })
  enforceCreditsForTasks: boolean;

  // Welcome bonus credits for new users (one-time)
  @Column('int', { default: 15 })
  welcomeBonus: number;

  // Last updated by
  @Column('varchar', { length: 255, nullable: true })
  lastUpdatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

