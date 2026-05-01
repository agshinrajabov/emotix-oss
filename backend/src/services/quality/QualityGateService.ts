/**
 * QualityGateService - Automated Quality Evaluation for Deliverables
 * 
 * Evaluates deliverables across multiple dimensions and provides
 * quality scores, feedback, and improvement suggestions.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { Deliverable, DeliverableType } from '../../models/Deliverable';
import { logger } from '../../config/logger';
import {
  QualityResult,
  QualityEvaluator,
  EvaluationContext,
  DimensionScore,
  getQualityLevel,
  DEFAULT_GATE_THRESHOLD,
} from './types';
import { completenessEvaluator } from './evaluators/CompletenessEvaluator';
import { clarityEvaluator } from './evaluators/ClarityEvaluator';
import { actionabilityEvaluator } from './evaluators/ActionabilityEvaluator';
import { professionalismEvaluator } from './evaluators/ProfessionalismEvaluator';

// =============================================================================
// SERVICE INTERFACE
// =============================================================================

interface IQualityGateService {
  evaluate(deliverable: Deliverable): Promise<QualityResult>;
  evaluateContent(type: DeliverableType, content: any, formats: Record<string, any>): Promise<QualityResult>;
  getQuickScore(deliverable: Deliverable): Promise<number>;
  passesGate(deliverable: Deliverable, threshold?: number): Promise<boolean>;
}

// =============================================================================
// QUALITY GATE SERVICE
// =============================================================================

class QualityGateServiceImpl implements IQualityGateService {
  private evaluators: QualityEvaluator[] = [];

  constructor() {
    this.registerDefaultEvaluators();
  }

  /**
   * Register default quality evaluators
   */
  private registerDefaultEvaluators(): void {
    this.evaluators = [
      completenessEvaluator,
      clarityEvaluator,
      actionabilityEvaluator,
      professionalismEvaluator,
    ];
    
    logger.info('🎯 QualityGateService initialized', {
      evaluatorCount: this.evaluators.length,
      evaluators: this.evaluators.map(e => e.name),
    });
  }

  /**
   * Register a custom evaluator
   */
  registerEvaluator(evaluator: QualityEvaluator): void {
    this.evaluators.push(evaluator);
    logger.info('📋 Quality evaluator registered', { name: evaluator.name });
  }

  /**
   * Evaluate a deliverable's quality
   */
  async evaluate(deliverable: Deliverable): Promise<QualityResult> {
    return this.evaluateContent(
      deliverable.type,
      deliverable.content?.data,
      deliverable.content?.formats || {}
    );
  }

  /**
   * Evaluate content directly (without a Deliverable entity)
   */
  async evaluateContent(
    type: DeliverableType,
    content: any,
    formats: Record<string, any>
  ): Promise<QualityResult> {
    const startTime = Date.now();
    
    const context: EvaluationContext = {
      deliverableType: type,
      content,
      formats,
    };

    // Get applicable evaluators for this type
    const applicableEvaluators = this.getApplicableEvaluators(type);
    
    // Run all evaluators in parallel
    const dimensionResults = await Promise.all(
      applicableEvaluators.map(evaluator => this.runEvaluator(evaluator, context))
    );

    // Calculate weighted score
    const dimensions: Record<string, DimensionScore> = {};
    let totalWeightedScore = 0;
    let totalWeight = 0;
    const allSuggestions: string[] = [];

    for (const result of dimensionResults) {
      if (result) {
        dimensions[result.name] = result;
        totalWeightedScore += result.score * result.weight;
        totalWeight += result.weight;
        allSuggestions.push(...result.suggestions);
      }
    }

    // Normalize score
    const score = totalWeight > 0 
      ? Math.round(totalWeightedScore / totalWeight) 
      : 50;

    const evaluationTime = Date.now() - startTime;

    const result: QualityResult = {
      score,
      level: getQualityLevel(score),
      dimensions,
      suggestions: [...new Set(allSuggestions)], // Dedupe
      passesGate: score >= DEFAULT_GATE_THRESHOLD,
      evaluatedAt: new Date(),
      evaluationTime,
    };

    logger.debug('🎯 Quality evaluation complete', {
      type,
      score,
      level: result.level,
      passesGate: result.passesGate,
      evaluationTime,
      dimensions: Object.keys(dimensions),
    });

    return result;
  }

  /**
   * Get a quick overall score (single number)
   */
  async getQuickScore(deliverable: Deliverable): Promise<number> {
    const result = await this.evaluate(deliverable);
    return result.score;
  }

  /**
   * Check if deliverable passes quality gate
   */
  async passesGate(deliverable: Deliverable, threshold = DEFAULT_GATE_THRESHOLD): Promise<boolean> {
    const score = await this.getQuickScore(deliverable);
    return score >= threshold;
  }

  /**
   * Get evaluators applicable to a deliverable type
   */
  private getApplicableEvaluators(type: DeliverableType): QualityEvaluator[] {
    return this.evaluators.filter(evaluator => {
      if (!evaluator.applicableTypes || evaluator.applicableTypes.length === 0) {
        return true; // Applies to all types
      }
      return evaluator.applicableTypes.includes(type);
    });
  }

  /**
   * Run a single evaluator with error handling
   */
  private async runEvaluator(
    evaluator: QualityEvaluator,
    context: EvaluationContext
  ): Promise<DimensionScore | null> {
    try {
      return await evaluator.evaluate(context);
    } catch (error) {
      logger.error('❌ Evaluator failed', {
        evaluator: evaluator.name,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }
}

// =============================================================================
// SINGLETON EXPORT
// =============================================================================

export const qualityGateService = new QualityGateServiceImpl();
export { QualityGateServiceImpl as QualityGateService };
