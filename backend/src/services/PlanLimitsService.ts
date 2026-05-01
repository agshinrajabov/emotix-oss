import { CreditService } from './CreditService';
import { PlanLimits } from '../models/CreditConfig';

/**
 * PlanLimitsService
 *
 * Single source of truth for all plan-limit queries.
 * Reads from CreditConfig (the DB-backed singleton edited via SuperAdmin).
 *
 * Every consumer that previously kept its own copy of limits
 * (billing.ts limitsMap, usage.ts DEFAULT_PLAN_LIMITS, usageLimits.ts usage_limits table)
 * should call this service instead.
 */

const FALLBACK_LIMITS: Record<string, PlanLimits> = {
  free: { maxAgents: 5, maxProjects: 5, maxTasksPerMonth: 50, maxChatMessagesPerMonth: 100, maxTokensPerMonth: 100000, maxWorkspaces: 1, maxTaskWeightPerMonth: 100 },
  pro: { maxAgents: 15, maxProjects: 999, maxTasksPerMonth: 300, maxChatMessagesPerMonth: 1000, maxTokensPerMonth: 5000000, maxWorkspaces: 5, maxTaskWeightPerMonth: 900 },
  team: { maxAgents: 999, maxProjects: 999, maxTasksPerMonth: 1500, maxChatMessagesPerMonth: 5000, maxTokensPerMonth: 15000000, maxWorkspaces: -1, maxTaskWeightPerMonth: 6000 },
  enterprise: { maxAgents: 9999, maxProjects: 9999, maxTasksPerMonth: 99999, maxChatMessagesPerMonth: 99999, maxTokensPerMonth: -1, maxWorkspaces: -1, maxTaskWeightPerMonth: -1 },
};

export class PlanLimitsService {
  /**
   * Get the full PlanLimits object for a given tier.
   * Reads from CreditConfig (DB) with in-code fallback.
   */
  static async getLimits(planTier: string): Promise<PlanLimits> {
    const config = await CreditService.getConfig();
    const allLimits = config.planLimits;
    const tierLimits = allLimits?.[planTier as keyof typeof allLimits];

    if (tierLimits) {
      // Backfill any missing new fields with fallback values
      const fb = FALLBACK_LIMITS[planTier] || FALLBACK_LIMITS.free;
      return {
        maxAgents: tierLimits.maxAgents ?? fb.maxAgents,
        maxProjects: tierLimits.maxProjects ?? fb.maxProjects,
        maxTasksPerMonth: tierLimits.maxTasksPerMonth ?? fb.maxTasksPerMonth,
        maxChatMessagesPerMonth: tierLimits.maxChatMessagesPerMonth ?? fb.maxChatMessagesPerMonth,
        maxTokensPerMonth: tierLimits.maxTokensPerMonth ?? fb.maxTokensPerMonth,
        maxWorkspaces: tierLimits.maxWorkspaces ?? fb.maxWorkspaces,
        maxTaskWeightPerMonth: tierLimits.maxTaskWeightPerMonth ?? fb.maxTaskWeightPerMonth,
      };
    }

    return FALLBACK_LIMITS[planTier] || FALLBACK_LIMITS.free;
  }
}
