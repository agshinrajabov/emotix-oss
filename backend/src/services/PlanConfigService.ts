import { AppDataSource } from '../config/database';
import { Subscription } from '../models/Subscription';
import { logger } from '../config/logger';

/**
 * ✅ Plan-Based Research Limits
 * NO MORE HARDCODED LIMITS!
 * Everything is dynamic based on user's subscription plan
 */

export interface ResearchLimits {
  // Survey limits
  maxSurveyResponses: number;           // Total responses per survey
  maxSurveyQuestionsPerSurvey: number;  // Questions per survey
  maxSurveyPersonas: number;            // Max personas

  // Interview limits
  maxInterviewsPerTask: number;         // Max interviews in single task
  maxInterviewQuestionsPerInterview: number; // Questions per interview

  // Competitor analysis
  maxCompetitorsPerAnalysis: number;    // Max competitors to analyze

  // Web search limits
  maxWebSearchResultsPerQuery: number;  // Max search results per query
  maxWebSearchDuplicateThreshold: number; // How many times same domain allowed

  // Meeting/collaboration limits
  maxMeetingDiscussionRounds: number;   // Max rounds in AI team meetings

  // Agent action limits
  maxAgentActionRetries: number;        // Max retries for agent actions

  // General
  maxContentLength: number;             // Max content for AI processing (tokens)
  maxTimeoutMinutes: number;            // Max timeout for tools (prevents infinite runs)
  
  // Recommendations (soft limits for optimal quality)
  recommended: {
    surveyResponses: { min: number; max: number; optimal: number };
    interviewQuestions: { min: number; max: number; optimal: number };
    personas: { min: number; max: number; optimal: number };
  };
}

/**
 * Plan tier configuration
 * Stored in database but cached in memory for performance
 */
const PLAN_CONFIGS: Record<string, ResearchLimits> = {
  free: {
    maxSurveyResponses: 15,
    maxSurveyQuestionsPerSurvey: 5,
    maxSurveyPersonas: 3,
    maxInterviewsPerTask: 3,
    maxInterviewQuestionsPerInterview: 5,
    maxCompetitorsPerAnalysis: 5,
    maxWebSearchResultsPerQuery: 5,
    maxWebSearchDuplicateThreshold: 2,
    maxMeetingDiscussionRounds: 3,
    maxAgentActionRetries: 2,
    maxContentLength: 40000,
    maxTimeoutMinutes: 10,
    recommended: {
      surveyResponses: { min: 5, max: 12, optimal: 8 },
      interviewQuestions: { min: 3, max: 5, optimal: 5 },
      personas: { min: 2, max: 3, optimal: 3 },
    },
  },
  pro: {
    maxSurveyResponses: 60,
    maxSurveyQuestionsPerSurvey: 15,
    maxSurveyPersonas: 6,
    maxInterviewsPerTask: 15,
    maxInterviewQuestionsPerInterview: 12,
    maxCompetitorsPerAnalysis: 8,
    maxWebSearchResultsPerQuery: 10,
    maxWebSearchDuplicateThreshold: 3,
    maxMeetingDiscussionRounds: 5,
    maxAgentActionRetries: 4,
    maxContentLength: 100000,
    maxTimeoutMinutes: 20,
    recommended: {
      surveyResponses: { min: 10, max: 40, optimal: 24 },
      interviewQuestions: { min: 5, max: 10, optimal: 8 },
      personas: { min: 3, max: 5, optimal: 4 },
    },
  },
  team: {
    maxSurveyResponses: 200,
    maxSurveyQuestionsPerSurvey: 30,
    maxSurveyPersonas: 10,
    maxInterviewsPerTask: 40,
    maxInterviewQuestionsPerInterview: 20,
    maxCompetitorsPerAnalysis: 15,
    maxWebSearchResultsPerQuery: 20,
    maxWebSearchDuplicateThreshold: 5,
    maxMeetingDiscussionRounds: 8,
    maxAgentActionRetries: 6,
    maxContentLength: 200000,
    maxTimeoutMinutes: 40,
    recommended: {
      surveyResponses: { min: 20, max: 120, optimal: 60 },
      interviewQuestions: { min: 8, max: 15, optimal: 10 },
      personas: { min: 4, max: 8, optimal: 6 },
    },
  },
  enterprise: {
    maxSurveyResponses: -1, // Unlimited
    maxSurveyQuestionsPerSurvey: -1,
    maxSurveyPersonas: -1,
    maxInterviewsPerTask: -1,
    maxInterviewQuestionsPerInterview: -1,
    maxCompetitorsPerAnalysis: -1,
    maxWebSearchResultsPerQuery: 50,
    maxWebSearchDuplicateThreshold: 10,
    maxMeetingDiscussionRounds: 15,
    maxAgentActionRetries: 10,
    maxContentLength: 500000,
    maxTimeoutMinutes: 60,
    recommended: {
      surveyResponses: { min: 50, max: 500, optimal: 150 },
      interviewQuestions: { min: 10, max: 30, optimal: 15 },
      personas: { min: 5, max: 15, optimal: 8 },
    },
  },
};

export interface LimitCheckResult {
  allowed: boolean;
  reason?: string;
  currentPlan?: string;
  requestedAmount?: number;
  maxAllowed?: number;
  upgradeRequired?: string;
  upgradeLimit?: number;
  recommendation?: string;
}

export interface TimeoutEstimate {
  estimatedSeconds: number;
  cappedSeconds: number;
  maxAllowed: number;
  breakdown: Record<string, number>;
}

export class PlanConfigService {
  /**
   * Get plan limits for a user
   * Checks database for subscription, falls back to 'free'
   */
  static async getLimitsForUser(userId: string, workspaceId?: string): Promise<ResearchLimits> {
    try {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      
      const where: any = { user: { id: userId } };
      if (workspaceId) {
        where.workspace = { id: workspaceId };
      }

      const subscription = await subscriptionRepo.findOne({
        where,
        order: { createdAt: 'DESC' },
      });

      const planTier = subscription?.planTier || 'free';
      
      logger.info('📊 Retrieved plan limits', {
        userId,
        workspaceId,
        planTier,
      });

      return PLAN_CONFIGS[planTier] || PLAN_CONFIGS.free;
    } catch (error) {
      logger.error('Failed to get plan limits, using free tier', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return PLAN_CONFIGS.free;
    }
  }

  /**
   * Get plan tier for user (quick lookup)
   */
  static async getPlanTier(userId: string, workspaceId?: string): Promise<string> {
    try {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      
      const where: any = { user: { id: userId } };
      if (workspaceId) {
        where.workspace = { id: workspaceId };
      }

      const subscription = await subscriptionRepo.findOne({
        where,
        order: { createdAt: 'DESC' },
      });

      return subscription?.planTier || 'free';
    } catch (error) {
      logger.error('Failed to get plan tier, using free', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return 'free';
    }
  }

  /**
   * Check if requested amount is within plan limits
   */
  static async checkLimit(
    userId: string,
    limitType: keyof Omit<ResearchLimits, 'recommended' | 'maxContentLength' | 'maxTimeoutMinutes'>,
    requestedAmount: number,
    workspaceId?: string
  ): Promise<LimitCheckResult> {
    const limits = await this.getLimitsForUser(userId, workspaceId);
    const planTier = await this.getPlanTier(userId, workspaceId);
    const maxAllowed = limits[limitType] as number;

    // -1 means unlimited (enterprise)
    if (maxAllowed === -1) {
      return {
        allowed: true,
        currentPlan: planTier,
      };
    }

    if (requestedAmount > maxAllowed) {
      const nextPlan = this.getNextPlan(planTier);
      const nextPlanLimits = PLAN_CONFIGS[nextPlan];
      const upgradeLimit = nextPlanLimits[limitType] as number;

      return {
        allowed: false,
        reason: 'PLAN_LIMIT_EXCEEDED',
        currentPlan: planTier,
        requestedAmount,
        maxAllowed,
        upgradeRequired: nextPlan,
        upgradeLimit: upgradeLimit === -1 ? Infinity : upgradeLimit,
        recommendation: this.getLimitRecommendation(limitType, requestedAmount, limits),
      };
    }

    return {
      allowed: true,
      currentPlan: planTier,
      requestedAmount,
      maxAllowed,
    };
  }

  /**
   * Calculate dynamic timeout based on workload + plan limits
   */
  static async calculateDynamicTimeout(
    userId: string,
    toolName: string,
    estimatedSeconds: number,
    workspaceId?: string
  ): Promise<TimeoutEstimate> {
    const limits = await this.getLimitsForUser(userId, workspaceId);
    const maxTimeoutSeconds = limits.maxTimeoutMinutes * 60;
    const BASE_SAFETY_MARGIN = 30; // 30 seconds base
    const PERCENTAGE_MARGIN = 1.2; // 20% extra time

    // Add safety margin to estimated time
    const estimatedWithMargin = Math.ceil(estimatedSeconds * PERCENTAGE_MARGIN) + BASE_SAFETY_MARGIN;

    // Cap at plan's max timeout
    const cappedSeconds = Math.min(estimatedWithMargin, maxTimeoutSeconds);

    logger.info('⏱️ Dynamic timeout calculated', {
      userId,
      toolName,
      estimatedSeconds,
      estimatedWithMargin,
      cappedSeconds,
      maxAllowed: maxTimeoutSeconds,
      planMaxMinutes: limits.maxTimeoutMinutes,
    });

    return {
      estimatedSeconds,
      cappedSeconds,
      maxAllowed: maxTimeoutSeconds,
      breakdown: {
        base: estimatedSeconds,
        margin: Math.ceil(estimatedSeconds * (PERCENTAGE_MARGIN - 1)),
        safety: BASE_SAFETY_MARGIN,
        capped: cappedSeconds,
      },
    };
  }

  /**
   * Get recommended configuration for optimal quality
   */
  static async getRecommendedConfig(
    userId: string,
    configType: 'survey' | 'interview',
    workspaceId?: string
  ): Promise<any> {
    const limits = await this.getLimitsForUser(userId, workspaceId);
    const planTier = await this.getPlanTier(userId, workspaceId);

    if (configType === 'survey') {
      return {
        planTier,
        responses: limits.recommended.surveyResponses,
        personas: limits.recommended.personas,
        maxAllowed: {
          responses: limits.maxSurveyResponses,
          questions: limits.maxSurveyQuestionsPerSurvey,
          personas: limits.maxSurveyPersonas,
        },
        guidance: this.getSurveyGuidance(planTier),
      };
    }

    if (configType === 'interview') {
      return {
        planTier,
        questions: limits.recommended.interviewQuestions,
        maxAllowed: {
          interviews: limits.maxInterviewsPerTask,
          questions: limits.maxInterviewQuestionsPerInterview,
        },
        guidance: this.getInterviewGuidance(planTier),
      };
    }

    return null;
  }

  /**
   * Helper: Get next plan tier
   */
  private static getNextPlan(currentPlan: string): string {
    const tiers: Record<string, string> = {
      free: 'pro',
      pro: 'team',
      team: 'enterprise',
      enterprise: 'enterprise',
    };
    return tiers[currentPlan] || 'pro';
  }

  /**
   * Helper: Get limit recommendation text
   */
  private static getLimitRecommendation(
    limitType: string,
    requested: number,
    limits: ResearchLimits
  ): string {
    if (limitType === 'maxSurveyResponses') {
      const optimal = limits.recommended.surveyResponses.optimal;
      if (requested > optimal * 2) {
        return `Consider reducing to ${optimal} responses for optimal quality/cost balance`;
      }
    }

    if (limitType === 'maxInterviewQuestionsPerInterview') {
      const optimal = limits.recommended.interviewQuestions.optimal;
      return `Recommended: ${optimal} questions for in-depth insights without fatigue`;
    }

    return 'Consider upgrading your plan for higher limits';
  }

  /**
   * Helper: Survey guidance by plan
   */
  private static getSurveyGuidance(planTier: string): string {
    const guidance: Record<string, string> = {
      free: 'Quick validation surveys. Upgrade for larger sample sizes.',
      pro: 'Professional surveys with good statistical confidence.',
      team: 'Large-scale research with high confidence levels.',
      enterprise: 'Unlimited capacity for any research need.',
    };
    return guidance[planTier] || guidance.free;
  }

  /**
   * Helper: Interview guidance by plan
   */
  private static getInterviewGuidance(planTier: string): string {
    const guidance: Record<string, string> = {
      free: 'Basic user interviews. Upgrade for more in-depth research.',
      pro: 'Comprehensive interview studies with multiple personas.',
      team: 'Large-scale qualitative research campaigns.',
      enterprise: 'Unlimited interviews for deep user understanding.',
    };
    return guidance[planTier] || guidance.free;
  }

  /**
   * Estimate cost for tool execution (for display to user)
   */
  static async estimateCost(
    toolName: string,
    toolArgs: any,
    _userId: string,
    _workspaceId?: string
  ): Promise<{
    estimatedCostUsd: number;
    estimatedTime: string;
    breakdown: Record<string, any>;
  }> {
    // Cost estimation based on OpenAI/DeepSeek pricing
    const COST_PER_1K_INPUT_TOKENS = 0.00015; // GPT-4o-mini
    const COST_PER_1K_OUTPUT_TOKENS = 0.0006;
    const AVG_TOKENS_PER_RESPONSE = 500;

    let estimatedTokens = 0;
    let estimatedSeconds = 0;

    if (toolName === 'create_ai_survey') {
      const personas = toolArgs.personas?.length || 1;
      const responseCount = toolArgs.responseCount || 8;
      const totalResponses = personas * responseCount;
      
      estimatedTokens = totalResponses * AVG_TOKENS_PER_RESPONSE;
      estimatedSeconds = totalResponses * 22; // 22 sec per response
    }

    if (toolName === 'conduct_ai_interview') {
      const questionCount = toolArgs.questionCount || 5;
      estimatedTokens = questionCount * AVG_TOKENS_PER_RESPONSE;
      estimatedSeconds = questionCount * 20; // 20 sec per Q&A
    }

    const estimatedCostUsd = (estimatedTokens / 1000) * (COST_PER_1K_INPUT_TOKENS + COST_PER_1K_OUTPUT_TOKENS);
    const minutes = Math.floor(estimatedSeconds / 60);
    const seconds = estimatedSeconds % 60;
    const estimatedTime = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;

    return {
      estimatedCostUsd: parseFloat(estimatedCostUsd.toFixed(4)),
      estimatedTime,
      breakdown: {
        tokens: estimatedTokens,
        seconds: estimatedSeconds,
        apiCalls: toolArgs.personas?.length || 1,
      },
    };
  }
}

