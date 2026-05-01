/**
 * Card Category System
 * Feature: 015-agent-research-depth
 *
 * Static mapping from cardType to display category.
 * Business cards: Expanded by default, prominent display
 * Technical cards: Collapsed by default, "Technical Details" label
 */

export type CardCategory = 'business' | 'technical';

/**
 * Maps each known cardType to its display category.
 * Unknown card types default to 'business' (expanded) via getCardCategory().
 */
export const CARD_CATEGORIES: Record<string, CardCategory> = {
  // Business cards (displayed prominently)
  competitor_landscape: 'business',
  comparison_matrix: 'business',
  swot_analysis: 'business',
  market_data: 'business',
  persona_profile: 'business',
  journey_map: 'business',
  wireframe: 'business',
  strategy_insight: 'business',
  data_chart: 'business',
  product_validation: 'business',
  validation_report: 'business',
  pm_synthesis: 'business',
  product_brief: 'business',

  // Technical cards (collapsed by default)
  flowchart: 'technical',
  erd_diagram: 'technical',
};

/**
 * Get the display category for a card type.
 * Unknown card types default to 'business' (expanded).
 */
export function getCardCategory(cardType: string): CardCategory {
  return CARD_CATEGORIES[cardType] ?? 'business';
}

/**
 * Check if ALL card types in a group are technical.
 * Used by AgentDeliverableGroup to determine initial expanded state.
 * Returns false for empty arrays (safe default = expanded).
 */
export function isAllTechnicalCards(cardTypes: string[]): boolean {
  return cardTypes.length > 0 && cardTypes.every((ct) => getCardCategory(ct) === 'technical');
}
