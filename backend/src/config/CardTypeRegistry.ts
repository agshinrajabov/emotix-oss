/**
 * Card Type Registry
 *
 * Singleton registry serving as the single source of truth for all deliverable
 * type definitions. Replaces scattered definitions across CARD_TYPE_TOOL_MAP,
 * CARD_TYPE_PROMPT_TEMPLATES, CARD_TYPE_REQUIRES_WEB_SEARCH, normalizeCardData(),
 * and the CardType union.
 *
 * Immutable after startup — no runtime modifications.
 */
import { CardTypeDefinition, PipelineResult } from '../types/deliverable.types';
import logger from './logger';

class CardTypeRegistry {
  private definitions = new Map<string, CardTypeDefinition>();
  private frozen = false;

  // ── Registration ─────────────────────────────────────────────────────

  register(definition: CardTypeDefinition): void {
    if (this.frozen) {
      throw new Error(`CardTypeRegistry is frozen — cannot register '${definition.typeId}' after startup`);
    }
    if (this.definitions.has(definition.typeId)) {
      throw new Error(`CardTypeRegistry: typeId '${definition.typeId}' already registered`);
    }
    if (!definition.typeId || !definition.displayName) {
      throw new Error(
        `CardTypeRegistry: incomplete definition for '${definition.typeId}' — requires typeId and displayName`
      );
    }
    this.definitions.set(definition.typeId, definition);
  }

  /** Freeze the registry after startup — no more registrations allowed */
  freeze(): void {
    this.frozen = true;
    logger.info(`📦 CardTypeRegistry frozen with ${this.definitions.size} card types`);
  }

  // ── Lookup ───────────────────────────────────────────────────────────

  get(typeId: string): CardTypeDefinition | undefined {
    return this.definitions.get(typeId);
  }

  getOrThrow(typeId: string): CardTypeDefinition {
    const def = this.definitions.get(typeId);
    if (!def) {
      throw new Error(`CardTypeRegistry: unknown typeId '${typeId}'`);
    }
    return def;
  }

  has(typeId: string): boolean {
    return this.definitions.has(typeId);
  }

  all(): CardTypeDefinition[] {
    return Array.from(this.definitions.values());
  }

  allTypeIds(): string[] {
    return Array.from(this.definitions.keys());
  }

  // ── Capability Queries ───────────────────────────────────────────────

  getTypesForCapabilities(capabilities: string[]): CardTypeDefinition[] {
    const capSet = new Set(capabilities);
    return this.all().filter(def =>
      def.requiredCapabilities.every(cap => capSet.has(cap))
    );
  }

  getRequiredToolsForTypes(typeIds: string[]): string[] {
    const tools = new Set<string>();
    for (const typeId of typeIds) {
      const def = this.definitions.get(typeId);
      if (def) {
        for (const tool of def.toolIds) {
          tools.add(tool);
        }
      }
    }
    return Array.from(tools);
  }

  // ── Validation Queries ───────────────────────────────────────────────

  /**
   * Returns the validation config for a card type.
   * Returns default validators if typeId is not registered (graceful fallback).
   */
  getValidationConfig(typeId: string): {
    schema: CardTypeDefinition['validationSchema'] | null;
    normalizers: CardTypeDefinition['normalizers'];
    qualityScorer: CardTypeDefinition['qualityScorer'];
    minQualityScore: number;
  } {
    const def = this.definitions.get(typeId);
    if (def) {
      return {
        schema: def.validationSchema,
        normalizers: def.normalizers,
        qualityScorer: def.qualityScorer,
        minQualityScore: def.minQualityScore,
      };
    }
    // Default: no custom validators
    return {
      schema: null,
      normalizers: [],
      qualityScorer: () => 1.0,
      minQualityScore: 0.3,
    };
  }

  // ── Prompt Queries ───────────────────────────────────────────────────

  getPromptTemplate(typeId: string): string {
    const def = this.definitions.get(typeId);
    return def?.promptTemplate ?? '';
  }

  getPromptTemplatesForTypes(typeIds: string[]): string {
    return typeIds
      .map(id => this.getPromptTemplate(id))
      .filter(Boolean)
      .join('\n\n');
  }

  /** Check if a card type requires web search */
  requiresWebSearch(typeId: string): boolean {
    const def = this.definitions.get(typeId);
    return def?.requiresWebSearch ?? false;
  }
}

// ── Singleton Export ──────────────────────────────────────────────────────

export const cardTypeRegistry = new CardTypeRegistry();
export default cardTypeRegistry;
