/**
 * ✅ AUTONOMOUS MODE TYPES
 * Types for 24/7 autonomous AI workforce
 */

export type AutonomousTaskStatus =
  | 'suggested'
  | 'quality_check'
  | 'approved'
  | 'rejected'
  | 'running'
  | 'completed'
  | 'failed';

export type AutonomousTaskType = 'improvement' | 'analysis' | 'exploration' | 'validation';

// 🧠 AI SELF-MANAGEMENT PHASES
export type AutonomousPhase = 'idle' | 'analyzing' | 'active' | 'goal_reached' | 'paused';

export interface AutonomousGoals {
  targetQualityScore: number;
  currentQualityScore: number;
  identifiedGaps: string[];
  targetGapsClosed: string[];
  estimatedCycles: number;
  cyclesCompleted: number;
  minQualityReached: boolean;
  allGapsClosed: boolean;
  qualityPlateau: boolean;
  startedAt?: Date;
  completedAt?: Date;
  lastAnalysisAt?: Date;
  nextAnalysisAt?: Date;
}

export interface AutonomousConfig {
  enabled: boolean;
  poAgentId: string;
  cycleInterval: number; // hours
  qualityThreshold: number; // 0-100
  safetyLimits: {
    maxCostPerDay: number; // USD
    maxTasksPerDay: number;
    maxConcurrentTasks: number;
  };
  notifications: {
    dailySummary: boolean;
    criticalOnly: boolean;
    emailAlerts: boolean;
  };
  learningEnabled: boolean;
  lastCycleAt?: Date;
  nextCycleAt?: Date;
}

export interface QualityPrediction {
  score: number;
  level: 'excellent' | 'good' | 'fair' | 'poor';
  reasoning: string;
  confidence: 'high' | 'medium' | 'low';
  estimatedCost: number;
  estimatedTime: string;
  factors: {
    pastPerformance: number;
    contextQuality: number;
    agentCapability: number;
  };
  shouldAutoRun: boolean;
}

export interface AutonomousTask {
  id: string;
  workspaceId: string;
  projectId?: string; // ✅ PROJECT-SPECIFIC
  poAgentId?: string;
  assignedToId?: string;
  executedTaskId?: string;
  title: string;
  description: string;
  type: AutonomousTaskType;
  status: AutonomousTaskStatus;
  priority: number;
  predictedQuality?: QualityPrediction;
  actualQuality?: {
    score: number;
    level: 'excellent' | 'good' | 'fair' | 'poor';
    feedback: string;
    reviewedAt: Date;
  };
  executionMetadata?: {
    startedAt?: Date;
    completedAt?: Date;
    duration?: number;
    actualCost?: number;
    retryCount?: number;
    errorMessage?: string;
  };
  reasoning: string;
  analysisData?: {
    projectHealth: number;
    gapsIdentified: string[];
    previousAttempts: number;
    learningFromPast: string;
  };
  autoApproved: boolean;
  autoRejectionReason?: string;
  // 🔄 AUTO-IMPROVEMENT FIELDS
  improvementAttempts: number;
  improvementHistory?: Array<{
    attemptNumber: number;
    improvedAt: Date;
    previousTitle: string;
    previousDescription: string;
    previousQuality: number;
    newQuality: number;
    improvementReasoning: string;
    changesApplied: string[];
  }>;
  originalVersion?: {
    title: string;
    description: string;
    reasoning: string;
    predictedQuality: number;
  };
  createdAt: Date;
  updatedAt: Date;
  assignedTo?: {
    id: string;
    name: string;
    role: string;
  };
  executedTask?: {
    id: string;
    title: string;
    status: string;
  };
  project?: {
    id: string;
    name: string;
    description?: string;
  };
}

export interface AutonomousCycle {
  id: string;
  workspaceId: string;
  poAgentId: string;
  cycleNumber: number;
  healthAnalysis: {
    overallScore: number;
    completedTasks: number;
    averageQuality: number;
    gapsIdentified: string[];
    strengths: string[];
    weaknesses: string[];
    recommendations: string[];
  };
  tasksGenerated: number;
  tasksAutoApproved: number;
  tasksAutoRejected: number;
  tasksExecuted: number;
  tasksCompleted: number;
  tasksFailed: number;
  totalCost: number;
  budgetRemaining: number;
  startedAt: Date;
  completedAt?: Date;
  duration?: number;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  learnings?: {
    successfulPatterns: string[];
    failedPatterns: string[];
    qualityImprovements: number;
    avgPredictionAccuracy: number;
  };
  createdAt: Date;
}

