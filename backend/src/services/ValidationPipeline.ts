/**
 * Validation Pipeline Service
 *
 * Replaces normalizeCardData() switch statement and inline quality checks
 * with a composable 4-stage pipeline. Each card type registers its own
 * validators via the CardTypeRegistry.
 *
 * Stages: Normalize → Schema Validate → Quality Score → Deduplicate
 */
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { PipelineResult, PipelineError, RetryContext } from '../types/deliverable.types';
import { logger } from '../config/logger';

// Metadata fields excluded from meaningful-field counting
const METADATA_FIELDS = new Set([
  'type', 'agentName', 'agentRole', 'generatedAt', 'editable', 'exportable',
  'toolsUsed', '__discard',
]);

export class ValidationPipeline {

  /**
   * Run the full validation pipeline on a card's data.
   * Returns a PipelineResult with the normalized data, quality score,
   * and any validation errors or discard reason.
   */
  static validate(
    cardType: string,
    cardData: Record<string, any>,
    agentId?: string,
    existingCards?: Map<string, { qualityScore: number; data: Record<string, any> }>,
  ): PipelineResult {
    const errors: PipelineError[] = [];
    let data = { ...cardData };

    // ── Stage 1: Normalize ─────────────────────────────────────────────
    const config = cardTypeRegistry.getValidationConfig(cardType);

    for (const normalizer of config.normalizers) {
      try {
        data = normalizer(data);
      } catch (err) {
        errors.push({
          stage: 'normalize',
          message: `Normalizer error: ${err instanceof Error ? err.message : String(err)}`,
          severity: 'warning',
        });
      }
    }

    // Check discard flag set by normalizers
    if (data.__discard) {
      return {
        accepted: false,
        cardData: null,
        qualityScore: 0,
        errors,
        discardReason: 'Normalizer flagged for discard',
      };
    }

    // ── Stage 2: Schema Validate ───────────────────────────────────────
    if (config.schema) {
      const result = config.schema.safeParse(data);
      if (!result.success) {
        for (const issue of result.error.issues) {
          // Required field failures (shallow path, not optional) are errors
          const isRequiredField = issue.path.length <= 2 && issue.code !== 'invalid_type';
          const isRequiredMissing = issue.code === 'invalid_type' && issue.received === 'undefined';
          const isTooSmall = issue.code === 'too_small';
          const isError = isRequiredMissing || isTooSmall || isRequiredField;
          errors.push({
            stage: 'schema',
            message: `${issue.path.join('.')}: ${issue.message}`,
            severity: isError ? 'error' : 'warning',
          });
        }
      }
    } else {
      // Default validation: check minimum meaningful fields
      const meaningfulKeys = Object.keys(data).filter(k => !METADATA_FIELDS.has(k));
      if (meaningfulKeys.length < 2) {
        // Exception: persona_profile with valid personas array always passes
        const isValidPersona = cardType === 'persona_profile' &&
          Array.isArray(data.personas) && data.personas.length > 0;

        if (!isValidPersona) {
          return {
            accepted: false,
            cardData: null,
            qualityScore: 0,
            errors: [{
              stage: 'schema',
              message: `Card has fewer than 2 meaningful fields (${meaningfulKeys.length})`,
              severity: 'error',
            }],
            discardReason: `Only ${meaningfulKeys.length} meaningful fields`,
          };
        }
      }
    }

    // ── Stage 3: Quality Score ──────────────────────────────────────────
    let qualityScore = 1.0;
    try {
      qualityScore = config.qualityScorer(data);
    } catch (err) {
      errors.push({
        stage: 'quality',
        message: `Quality scorer error: ${err instanceof Error ? err.message : String(err)}`,
        severity: 'warning',
      });
    }

    const hasSchemaErrors = errors.some(e => e.stage === 'schema' && e.severity === 'error');

    if (qualityScore < config.minQualityScore || hasSchemaErrors) {
      logger.warn('📊 Card below quality threshold — retry recommended', {
        cardType,
        qualityScore: qualityScore.toFixed(2),
        minRequired: config.minQualityScore,
        hasSchemaErrors,
      });
      errors.push({
        stage: 'quality',
        message: `Quality score ${qualityScore.toFixed(2)} below threshold ${config.minQualityScore}`,
        severity: 'error',
      });

      const retryContext: RetryContext = {
        cardType,
        originalData: data,
        missingFields: ValidationPipeline.buildMissingFieldsList(cardType, data),
      };

      return {
        accepted: false,
        cardData: null,
        qualityScore,
        errors,
        discardReason: 'Below quality threshold — retry recommended',
        retryContext,
      };
    }

    // ── Stage 4: Deduplicate ───────────────────────────────────────────
    if (existingCards && agentId) {
      const dedupKey = cardType === 'wireframe'
        ? `${agentId}:${cardType}:${data?.pageName || 'unknown'}`
        : `${agentId}:${cardType}`;
      const existing = existingCards.get(dedupKey);
      if (existing) {
        if (qualityScore <= existing.qualityScore) {
          logger.info('🧹 Dedup: discarding lower-quality duplicate', {
            cardType,
            newScore: qualityScore.toFixed(2),
            existingScore: existing.qualityScore.toFixed(2),
          });
          return {
            accepted: false,
            cardData: null,
            qualityScore,
            errors: [{
              stage: 'dedup',
              message: `Duplicate card type from same agent (existing score: ${existing.qualityScore.toFixed(2)})`,
              severity: 'warning',
            }],
            discardReason: 'Duplicate card type from same agent (lower quality)',
          };
        }
        // Higher quality: replace existing
        logger.info('🧹 Dedup: replacing lower-quality existing card', {
          cardType,
          newScore: qualityScore.toFixed(2),
          existingScore: existing.qualityScore.toFixed(2),
        });
      }
      existingCards.set(dedupKey, { qualityScore, data });
    }

    return {
      accepted: true,
      cardData: data,
      qualityScore,
      errors,
      discardReason: null,
    };
  }

  /**
   * Build a list of missing/empty critical fields for a card type.
   * Used to construct RetryContext for targeted re-prompting.
   */
  private static buildMissingFieldsList(
    cardType: string,
    data: Record<string, any>,
  ): Array<{ path: string; expectedFormat: string }> {
    const missing: Array<{ path: string; expectedFormat: string }> = [];

    if (cardType === 'persona_profile' && Array.isArray(data.personas)) {
      data.personas.forEach((p: any, i: number) => {
        if (!p.bio || (typeof p.bio === 'string' && p.bio.trim().split(/\s+/).length < 5)) {
          missing.push({ path: `personas[${i}].bio`, expectedFormat: '1-2 sentences, 15-50 words describing who this persona is' });
        }
        if (!Array.isArray(p.goals) || p.goals.length < 1) {
          missing.push({ path: `personas[${i}].goals`, expectedFormat: 'Array of 2-4 specific goals as strings' });
        }
        if (!Array.isArray(p.painPoints) || p.painPoints.length < 1) {
          missing.push({ path: `personas[${i}].painPoints`, expectedFormat: 'Array of 2-4 specific pain points as strings' });
        }
      });
    }

    if (cardType === 'competitor_landscape' && Array.isArray(data.competitors)) {
      data.competitors.forEach((c: any, i: number) => {
        if (!c.pricing || c.pricing === 'Pricing not available' || c.pricing.trim().length === 0) {
          missing.push({ path: `competitors[${i}].pricing`, expectedFormat: 'Pricing tier or range, e.g. "Free tier, Pro $29/mo"' });
        }
      });
    }

    if (cardType === 'product_validation') {
      if (Array.isArray(data.dimensions)) {
        data.dimensions.forEach((d: any, i: number) => {
          if (!d.rationale || d.rationale.trim().length === 0) {
            missing.push({ path: `dimensions[${i}].rationale`, expectedFormat: '1-2 sentences explaining the score' });
          }
        });
      }
      if (Array.isArray(data.risks)) {
        data.risks.forEach((r: any, i: number) => {
          if (!r.risk || r.risk.trim().length === 0) {
            missing.push({ path: `risks[${i}].risk`, expectedFormat: 'Short risk title, 3-10 words' });
          }
          if (!r.mitigation || r.mitigation.trim().length === 0) {
            missing.push({ path: `risks[${i}].mitigation`, expectedFormat: '1-2 sentences describing mitigation strategy' });
          }
        });
      }
      if (!data.bottomLine || data.bottomLine.trim().length === 0) {
        missing.push({ path: 'bottomLine', expectedFormat: '1-3 sentences summarizing the validation verdict' });
      }
    }

    if (cardType === 'market_data') {
      if (!Array.isArray(data.metrics) || data.metrics.length < 2) {
        missing.push({ path: 'metrics', expectedFormat: 'Array of 2+ metrics with label, value, and subtext' });
      }
    }

    return missing;
  }
}
