/**
 * Capability Matcher Service
 *
 * Matches deliverables to agents based on declared capabilities instead of
 * hardcoded role-name dictionaries. Handles both legacy string[] and new
 * {id, score}[] formats in Agent.skills JSONB.
 *
 * Scoring: capability match (60%) + workload balance (40%).
 */
import { Agent } from '../models/Agent';
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { AgentCapabilityProfile, SkillEntry } from '../types/deliverable.types';
import { logger } from '../config/logger';

// ── Role → Capability defaults (used when agents have no skills JSONB) ───

const ROLE_CAPABILITY_DEFAULTS: Record<string, string[]> = {
  product_manager: ['competitive_analysis', 'market_research', 'strategic_analysis', 'monetization'],
  ux_researcher: ['user_research', 'persona_creation', 'journey_mapping'],
  ux_designer: ['user_research', 'journey_mapping', 'wireframing', 'ui_design'],
  product_designer: ['wireframing', 'ui_design', 'user_research'],
  marketing_specialist: ['market_research', 'web_research', 'competitive_analysis', 'strategic_analysis'],
  business_analyst: ['strategic_analysis', 'competitive_analysis', 'business_modeling', 'data_analysis'],
  software_developer: ['system_architecture', 'technical_design', 'data_modeling'],
  data_analyst: ['data_analysis', 'visualization', 'market_research'],
  content_strategist: ['strategic_analysis', 'web_research'],
  competitive_strategist: ['competitive_analysis', 'market_research', 'strategic_analysis', 'data_analysis'],
};

export class CapabilityMatcher {

  /**
   * Parse Agent.skills JSONB into a capability profile.
   * Handles both string[] (legacy) and {id, score}[] (new) formats.
   */
  static buildProfile(agent: Agent): AgentCapabilityProfile {
    const capabilities = new Map<string, number>();
    const skills: SkillEntry[] = agent.skills ?? [];

    if (skills.length > 0) {
      for (const skill of skills) {
        if (typeof skill === 'string') {
          // Legacy format: treat as score 1.0
          capabilities.set(skill, 1.0);
        } else if (skill && typeof skill === 'object' && 'id' in skill) {
          capabilities.set(skill.id, skill.score ?? 1.0);
        }
      }
    }

    // If no skills defined, derive from role name
    if (capabilities.size === 0) {
      const normalizedRole = agent.role.trim().toLowerCase().replace(/\s+/g, '_');
      const defaults = ROLE_CAPABILITY_DEFAULTS[normalizedRole];
      if (defaults) {
        for (const cap of defaults) {
          capabilities.set(cap, 0.7); // Default score for role-derived capabilities
        }
      }
    }

    return {
      agentId: agent.id,
      capabilities,
      maxDeliverables: 4,
    };
  }

  /**
   * Score an agent for a specific card type based on capability overlap.
   * Returns 0.0-1.0 where 1.0 = perfect match.
   */
  static scoreAgent(profile: AgentCapabilityProfile, cardType: string): number {
    const def = cardTypeRegistry.get(cardType);
    if (!def) return 0;
    if (def.requiredCapabilities.length === 0) return 0.5; // Any agent can produce

    let totalScore = 0;
    let matchCount = 0;

    for (const reqCap of def.requiredCapabilities) {
      const agentScore = profile.capabilities.get(reqCap);
      if (agentScore !== undefined) {
        totalScore += agentScore;
        matchCount++;
      }
    }

    if (matchCount === 0) return 0;

    // Capability match: average score of matched capabilities
    const matchQuality = totalScore / def.requiredCapabilities.length;
    // Completeness: fraction of required capabilities that are matched
    const completeness = matchCount / def.requiredCapabilities.length;

    // Weighted: 60% match quality, 40% completeness
    return matchQuality * 0.6 + completeness * 0.4;
  }

  /**
   * Find the best agent for a card type from a list of agents.
   * Returns agents ranked by score (highest first).
   */
  static findBestAgent(
    agents: Agent[],
    cardType: string,
    currentAssignments: Map<string, number> = new Map(),
    totalDeliverables: number = 1,
  ): { agent: Agent; score: number; isGapWarning: boolean }[] {
    const results: { agent: Agent; score: number; isGapWarning: boolean }[] = [];

    for (const agent of agents) {
      const profile = CapabilityMatcher.buildProfile(agent);
      let score = CapabilityMatcher.scoreAgent(profile, cardType);

      // Workload balancing: penalize agents with too many assignments
      const currentCount = currentAssignments.get(agent.id) ?? 0;
      const maxLoad = totalDeliverables * 0.6; // No agent gets > 60%
      if (currentCount >= maxLoad && agents.length > 1) {
        score *= 0.3; // Heavy penalty for overloaded agents
      } else if (currentCount >= profile.maxDeliverables) {
        score *= 0.5; // Moderate penalty when at capacity
      }

      results.push({
        agent,
        score,
        isGapWarning: score < 0.3,
      });
    }

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  /**
   * Assign card types to agents optimally using capability scoring.
   * Returns a map of agentId → assigned card types.
   */
  static assignDeliverables(
    agents: Agent[],
    cardTypes: string[],
  ): Map<string, string[]> {
    const assignments = new Map<string, string[]>();
    const assignmentCounts = new Map<string, number>();

    // Initialize
    for (const agent of agents) {
      assignments.set(agent.id, []);
      assignmentCounts.set(agent.id, 0);
    }

    // Assign each card type to the best available agent
    for (const cardType of cardTypes) {
      const ranked = CapabilityMatcher.findBestAgent(
        agents,
        cardType,
        assignmentCounts,
        cardTypes.length,
      );

      if (ranked.length === 0) continue;

      const best = ranked[0];
      assignments.get(best.agent.id)!.push(cardType);
      assignmentCounts.set(best.agent.id, (assignmentCounts.get(best.agent.id) ?? 0) + 1);

      if (best.isGapWarning) {
        logger.warn('⚠️ Capability gap: assigning card type to agent with weak match', {
          cardType,
          agentName: best.agent.name,
          agentRole: best.agent.role,
          score: best.score.toFixed(2),
        });
      }
    }

    return assignments;
  }

  /**
   * Find the best default role for a card type based on capability overlap.
   * Uses ROLE_CAPABILITY_DEFAULTS to score each role against the card type's
   * required capabilities from the registry.
   */
  static getBestRoleForCardType(cardType: string): string | null {
    const def = cardTypeRegistry.get(cardType);
    if (!def || def.requiredCapabilities.length === 0) return null;

    const requiredCaps = new Set(def.requiredCapabilities);
    let bestRole: string | null = null;
    let bestScore = 0;

    for (const [role, capabilities] of Object.entries(ROLE_CAPABILITY_DEFAULTS)) {
      const overlap = capabilities.filter(c => requiredCaps.has(c)).length;
      const score = overlap / def.requiredCapabilities.length;
      if (score > bestScore) {
        bestScore = score;
        bestRole = role;
      }
    }

    return bestRole;
  }
}
