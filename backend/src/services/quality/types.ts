/**
 * Quality Gate Types - Interfaces for the Quality Evaluation System
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';

// =============================================================================
// QUALITY RESULT
// =============================================================================

/**
 * Quality level based on score
 */
export type QualityLevel = 'excellent' | 'good' | 'fair' | 'needs_improvement';

/**
 * Score for a single quality dimension
 */
export interface DimensionScore {
  name: string;
  score: number;           // 0-100
  weight: number;          // 0-1 (sum of all weights = 1)
  feedback: string;        // Explanation of score
  suggestions: string[];   // Improvement suggestions
}

/**
 * Complete quality evaluation result
 */
export interface QualityResult {
  /** Overall score (0-100) */
  score: number;
  
  /** Quality level based on score */
  level: QualityLevel;
  
  /** Individual dimension scores */
  dimensions: Record<string, DimensionScore>;
  
  /** Aggregated improvement suggestions */
  suggestions: string[];
  
  /** Whether deliverable passes the quality gate */
  passesGate: boolean;
  
  /** Evaluation timestamp */
  evaluatedAt: Date;
  
  /** Time taken to evaluate (ms) */
  evaluationTime: number;
}

// =============================================================================
// EVALUATOR INTERFACE
// =============================================================================

/**
 * Context for quality evaluation
 */
export interface EvaluationContext {
  deliverableType: DeliverableType;
  content: any;
  formats: Record<string, any>;
  metadata?: Record<string, any>;
}

/**
 * Interface for quality dimension evaluators
 */
export interface QualityEvaluator {
  /** Unique name of this evaluator */
  readonly name: string;
  
  /** Weight of this dimension (0-1) */
  readonly weight: number;
  
  /** Deliverable types this evaluator applies to (empty = all) */
  readonly applicableTypes?: DeliverableType[];
  
  /**
   * Evaluate the content and return a dimension score
   */
  evaluate(context: EvaluationContext): Promise<DimensionScore>;
}

// =============================================================================
// QUALITY THRESHOLDS
// =============================================================================

/**
 * Quality thresholds for classification
 */
export const QUALITY_THRESHOLDS = {
  excellent: 90,
  good: 75,
  fair: 60,
  needs_improvement: 0,
} as const;

/**
 * Default gate threshold (minimum score to pass)
 */
export const DEFAULT_GATE_THRESHOLD = 60;

/**
 * Get quality level from score
 */
export function getQualityLevel(score: number): QualityLevel {
  if (score >= QUALITY_THRESHOLDS.excellent) return 'excellent';
  if (score >= QUALITY_THRESHOLDS.good) return 'good';
  if (score >= QUALITY_THRESHOLDS.fair) return 'fair';
  return 'needs_improvement';
}

// =============================================================================
// DIMENSION WEIGHTS
// =============================================================================

/**
 * Default weights for quality dimensions
 */
export const DEFAULT_DIMENSION_WEIGHTS = {
  completeness: 0.30,   // 30% - All required content present
  clarity: 0.25,        // 25% - Clear, well-structured
  actionability: 0.25,  // 25% - Actionable insights
  professionalism: 0.20, // 20% - Professional tone & format
} as const;
