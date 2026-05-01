/**
 * Unified Deliverable Rendering Architecture - Core Types
 * 
 * This module defines all shared types and interfaces for the
 * professional deliverable rendering system.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';

// ============================================================================
// SCHEMA TYPES
// ============================================================================

/**
 * Supported field types in schemas
 */
export type SchemaFieldType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'enum';

/**
 * Field definition for deliverable schemas
 */
export interface SchemaField {
  /** Field name in the expected output */
  name: string;
  
  /** Data type of the field */
  type: SchemaFieldType;
  
  /** Whether this field is required */
  required: boolean;
  
  /** Default value if field is missing */
  defaultValue?: any;
  
  /** Alternative field names that AI might use (for mapping) */
  aliases?: string[];
  
  /** Transform function to normalize values */
  transform?: (value: any) => any;
  
  /** Valid values for enum types */
  enumValues?: string[];
  
  /** Description for documentation */
  description?: string;
}

/**
 * Complete schema definition for a deliverable type
 */
export interface DeliverableSchema {
  /** The deliverable type this schema applies to */
  type: DeliverableType;
  
  /** Version for tracking schema changes */
  version: string;
  
  /** Top-level fields */
  fields: SchemaField[];
  
  /** Schemas for nested objects/arrays (e.g., 'stages[]') */
  nestedSchemas?: Record<string, SchemaField[]>;
  
  /** Minimum lengths for array fields */
  minArrayLengths?: Record<string, number>;
  
  /** Fields to use for generating summary */
  summaryFields?: string[];
}

// ============================================================================
// TRANSFORMATION TYPES
// ============================================================================

/**
 * Result of data transformation
 */
export interface TransformResult {
  /** Transformed data matching schema */
  data: Record<string, any>;
  
  /** List of transformations applied */
  transformations: string[];
  
  /** Warnings about missing or invalid data */
  warnings: string[];
  
  /** Whether the data is valid according to schema */
  isValid: boolean;
  
  /** Completeness score (0-1) */
  completeness: number;
}

// ============================================================================
// RENDERING TYPES
// ============================================================================

/**
 * Available output formats
 */
export interface RenderFormats {
  svg?: string;
  html?: string;
  markdown?: string;
  json?: any;
  code?: {
    files: Array<{ name: string; content: string; language: string }>;
    entryPoint?: string;
  };
  slides?: {
    slides: any[];
    totalSlides: number;
  };
}

/**
 * Result of rendering a deliverable
 */
export interface RenderResult {
  /** Rendered output in various formats */
  formats: RenderFormats;
  
  /** Name of the renderer that produced this output */
  rendererUsed: string;
  
  /** Number of fallback renderers attempted before success */
  fallbackCount: number;
  
  /** Whether the rendering is considered complete/high-quality */
  isComplete: boolean;
  
  /** Rendering metadata */
  metadata?: {
    renderTime?: number;
    dataPoints?: number;
    visualElements?: number;
  };
}

/**
 * Interface that all renderers must implement
 */
export interface IRenderer {
  /** Unique name of this renderer */
  name: string;
  
  /** Priority (higher = tried first) */
  priority: number;
  
  /** Check if this renderer can handle the data */
  canRender(data: any): boolean;
  
  /** Perform the rendering */
  render(data: any): Promise<RenderResult>;
}

// ============================================================================
// QUALITY GATE TYPES
// ============================================================================

/**
 * Quality levels for deliverables
 */
export type QualityLevel = 'excellent' | 'good' | 'acceptable' | 'poor';

/**
 * Breakdown of a quality rule evaluation
 */
export interface ScoreBreakdown {
  /** Name of the rule */
  rule: string;
  
  /** Weight of this rule in final score */
  weight: number;
  
  /** Whether the rule passed */
  passed: boolean;
  
  /** Score for this rule (0-1) */
  score: number;
  
  /** Human-readable details */
  details: string;
}

/**
 * Complete quality score for a deliverable
 */
export interface QualityScore {
  /** Final score (0-100) */
  score: number;
  
  /** Quality level */
  level: QualityLevel;
  
  /** Breakdown by rule */
  breakdown: ScoreBreakdown[];
  
  /** Whether this deliverable should be regenerated */
  needsRegeneration: boolean;
  
  /** Suggestions for improvement */
  suggestions: string[];
}

/**
 * Interface for quality rules
 */
export interface QualityRule {
  /** Unique name */
  name: string;
  
  /** Weight in final score calculation */
  weight: number;
  
  /** Evaluate the rule against data and render result */
  evaluate(data: any, rendered: RenderResult): {
    passed: boolean;
    score: number;
    details: string;
  };
}

// ============================================================================
// PIPELINE TYPES
// ============================================================================

/**
 * Complete result of processing a deliverable through the pipeline
 */
export interface DeliverablePipelineResult {
  /** Transformed and validated data */
  data: Record<string, any>;
  
  /** Rendered output in all formats */
  formats: RenderFormats;
  
  /** Quality assessment */
  quality: QualityScore;
  
  /** Processing metadata */
  metadata: {
    /** Transformations applied during data normalization */
    transformations: string[];
    
    /** Which renderer produced the output */
    rendererUsed: string;
    
    /** Total processing time in ms */
    processingTimeMs: number;
    
    /** Schema version used */
    schemaVersion: string;
  };
}

// ============================================================================
// HELPER TYPES
// ============================================================================

/**
 * Emotion mapping for journey maps and similar
 */
export type EmotionLevel = 'very_negative' | 'negative' | 'neutral' | 'positive' | 'very_positive';

/**
 * Map numeric emotion score to EmotionLevel
 */
export function mapNumberToEmotion(score: number): EmotionLevel {
  if (score <= -1.5) return 'very_negative';
  if (score <= -0.5) return 'negative';
  if (score <= 0.5) return 'neutral';
  if (score <= 1.5) return 'positive';
  return 'very_positive';
}

/**
 * Map EmotionLevel to numeric score
 */
export function mapEmotionToNumber(emotion: EmotionLevel): number {
  const mapping: Record<EmotionLevel, number> = {
    'very_negative': -2,
    'negative': -1,
    'neutral': 0,
    'positive': 1,
    'very_positive': 2,
  };
  return mapping[emotion] ?? 0;
}

/**
 * Priority levels for goals/items
 */
export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

/**
 * Frequency levels for behaviors
 */
export type FrequencyLevel = 'occasionally' | 'monthly' | 'weekly' | 'daily';

/**
 * Severity levels for issues/frustrations
 */
export type SeverityLevel = 'minor' | 'major' | 'critical';
