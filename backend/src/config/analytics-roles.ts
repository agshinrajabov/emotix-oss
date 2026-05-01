/**
 * Roles that are relevant to Google Analytics integration.
 * Used to determine which agents should receive GA data context
 * during chat sessions.
 */
export const ANALYTICS_RELEVANT_ROLES = new Set<string>([
  'marketing_specialist',
  'marketing_strategist',
  'growth_advisor',
  'growth_hacker',
  'content_strategist',
  'seo_specialist',
  'market_analyst',
  'research_analyst',
  'competitive_strategist',
  'product_manager',
  'product_owner',
  'product_strategist',
  'data_analyst',
]);

/**
 * Checks whether a given role is relevant to analytics context injection.
 *
 * @param role - The role string, e.g. "Marketing Strategist"
 * @returns true if the normalized role is in ANALYTICS_RELEVANT_ROLES
 */
export function isAnalyticsRelevantRole(role: string): boolean {
  const normalized = role.trim().toLowerCase().replace(/\s+/g, '_');
  return ANALYTICS_RELEVANT_ROLES.has(normalized);
}
