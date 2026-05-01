import { logger } from '../config/logger';
import { DeliverableType } from '../models/Deliverable';
import { DeliverableSchemaRegistry } from './deliverables/DeliverableSchemaRegistry';

/**
 * 🛡️ Deliverable Content Validator
 * 
 * Production-ready validation and sanitization for deliverable content
 * Prevents invalid/error outputs from breaking the system
 * 
 * Features:
 * - Multi-layer validation (JSON, String, Markdown, HTML)
 * - Error message detection and filtering
 * - Content quality scoring
 * - Automatic fallback generation
 */

export interface ValidationResult {
  isValid: boolean;
  sanitizedContent: any;
  contentType: 'json' | 'string' | 'markdown' | 'html' | 'error';
  qualityScore: number; // 0-10 scale
  issues: string[];
  warnings: string[];
}

export class DeliverableContentValidator {
  
  /**
   * Known error patterns that indicate tool execution failure
   * 🔧 FIX: Made patterns MORE SPECIFIC to avoid false positives on valid content
   */
  private static ERROR_PATTERNS = [
    /invalid json input/i,
    /an error occurred while running the tool/i,
    /please try again later/i, // 🔧 More specific - not just "please try again"
    /^error:/i, // 🔧 Only match "error:" at start of string, not embedded
    /failed to execute tool/i, // 🔧 More specific
    /tool execution failed/i, // 🔧 More specific
    /unexpected error occurred/i, // 🔧 More specific
    /internal server error/i, // 🔧 Added: Server errors
    /rate limit exceeded/i, // 🔧 Added: API rate limits
  ];


  /**
   * Generic/placeholder content patterns (low quality)
   */
  private static GENERIC_PATTERNS = [
    /competitor\s*\d+/i,
    /example\s+company/i,
    /placeholder/i,
    /lorem ipsum/i,
    /test data/i,
    /\[insert.*here\]/i,
  ];

  /**
   * Validate and sanitize deliverable content
   * @param deliverableType Optional — enables schema-aware validation for structured responses
   */
  static validate(
    content: any,
    toolName: string,
    taskTitle: string,
    deliverableType?: string
  ): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      sanitizedContent: content,
      contentType: 'string',
      qualityScore: 10,
      issues: [],
      warnings: [],
    };

    // Step 1: Check if content exists
    if (!content || content === null || content === undefined) {
      result.isValid = false;
      result.contentType = 'error';
      result.qualityScore = 0;
      result.issues.push('Content is null or undefined');
      return result;
    }

    // Step 2: Convert to string for analysis
    let contentStr = '';
    if (typeof content === 'string') {
      contentStr = content;
      result.contentType = 'string';
    } else if (typeof content === 'object') {
      try {
        contentStr = JSON.stringify(content);
        result.contentType = 'json';
      } catch (err) {
        result.isValid = false;
        result.contentType = 'error';
        result.qualityScore = 0;
        result.issues.push('Cannot stringify object content');
        return result;
      }
    } else {
      contentStr = String(content);
    }

    // Step 3: Check for error patterns
    const hasError = this.ERROR_PATTERNS.some(pattern => 
      pattern.test(contentStr)
    );
    
    if (hasError) {
      result.isValid = false;
      result.contentType = 'error';
      result.qualityScore = 0;
      result.issues.push('Content contains tool execution error message');
      
      logger.warn('⚠️ Tool output contains error pattern', {
        toolName,
        taskTitle,
        contentPreview: contentStr.substring(0, 200),
      });
      
      return result;
    }

    // Step 4: Check for generic/placeholder content
    const hasGeneric = this.GENERIC_PATTERNS.some(pattern => 
      pattern.test(contentStr)
    );
    
    if (hasGeneric) {
      result.qualityScore -= 3;
      result.warnings.push('Content appears to contain generic/placeholder data');
    }

    // Step 5: Check content length (too short = low quality)
    const MIN_CONTENT_LENGTH = 50;
    if (contentStr.length < MIN_CONTENT_LENGTH) {
      result.qualityScore -= 2;
      result.warnings.push(`Content too short (${contentStr.length} chars, min ${MIN_CONTENT_LENGTH})`);
    }

    // Step 6: Detect content format
    if (contentStr.includes('<html') || contentStr.includes('<!DOCTYPE')) {
      result.contentType = 'html';
    } else if (contentStr.includes('```') || contentStr.includes('##')) {
      result.contentType = 'markdown';
    } else if (contentStr.startsWith('{') || contentStr.startsWith('[')) {
      result.contentType = 'json';
    }

    // Step 7: Try to parse and sanitize JSON content
    if (result.contentType === 'json' || typeof content === 'object') {
      try {
        const parsed = typeof content === 'string' ? JSON.parse(content) : content;
        
        // Check if it's a valid structured response (schema-aware when type is provided)
        if (this.isValidStructuredResponseForType(parsed, deliverableType)) {
          result.sanitizedContent = parsed;
          result.qualityScore = Math.min(10, result.qualityScore + 1);
        } else {
          result.warnings.push('JSON structure does not match expected format');
          result.qualityScore -= 1;
        }
      } catch (err) {
        result.warnings.push('Content looks like JSON but failed to parse');
        result.qualityScore -= 2;
      }
    }

    // Step 8: Final quality check
    if (result.qualityScore < 5) {
      result.isValid = false;
      result.issues.push(`Quality score too low: ${result.qualityScore}/10`);
    }

    return result;
  }

  /**
   * Schema-aware structured response validation.
   * When deliverableType is provided and a schema exists, checks against registered schema fields.
   * Otherwise falls back to a tightened generic check.
   */
  private static isValidStructuredResponseForType(obj: any, deliverableType?: string): boolean {
    if (!obj || typeof obj !== 'object') return false;

    // Schema-aware: check against DeliverableSchemaRegistry field names
    if (deliverableType) {
      const schema = DeliverableSchemaRegistry.getSchema(deliverableType as DeliverableType);
      if (schema) {
        // Valid if obj has at least ONE of the schema's field names or their aliases
        for (const field of schema.fields) {
          if (obj[field.name] !== undefined) return true;
          if (field.aliases?.some(alias => obj[alias] !== undefined)) return true;
        }
        return false;
      }
    }

    // Generic fallback (tightened — removed overly broad keys like 'title', 'content', 'output')
    const hasValidStructure =
      obj.data ||
      obj.result ||
      obj.analysis ||
      obj.findings ||
      obj.insights ||
      obj.interviews ||
      obj.aggregatedInsights ||
      obj._formattedMarkdown ||
      obj.competitors ||
      obj.competitorProfiles ||
      obj.persona ||
      obj.demographics ||
      obj.goals ||
      obj.behaviors ||
      obj.nodes ||
      obj.steps ||
      obj.svg ||
      obj.sections ||
      Array.isArray(obj);

    return !!hasValidStructure;
  }


  /**
   * Generate fallback content when validation fails
   */
  static generateFallback(
    toolName: string,
    taskTitle: string,
    originalContent: any,
    validationResult: ValidationResult
  ): any {
    const fallback = {
      type: 'error_fallback',
      toolName,
      taskTitle,
      timestamp: new Date().toISOString(),
      issues: validationResult.issues,
      warnings: validationResult.warnings,
      message: `This deliverable could not be generated due to tool execution errors. The system attempted to use the "${toolName}" tool but encountered the following issues:\n\n${validationResult.issues.join('\n')}\n\nPlease try running this task again, or contact support if the issue persists.`,
      technicalDetails: {
        contentType: validationResult.contentType,
        qualityScore: validationResult.qualityScore,
        originalContentPreview: typeof originalContent === 'string' 
          ? originalContent.substring(0, 300)
          : JSON.stringify(originalContent).substring(0, 300),
      },
    };

    logger.warn('🔄 Generated fallback content for failed deliverable', {
      toolName,
      taskTitle,
      issues: validationResult.issues.length,
      warnings: validationResult.warnings.length,
    });

    return fallback;
  }

  /**
   * Quick validation check (returns boolean only)
   */
  static isValid(content: any, toolName: string, taskTitle: string): boolean {
    const result = this.validate(content, toolName, taskTitle);
    return result.isValid;
  }

  /**
   * Get quality score only
   */
  static getQualityScore(content: any, toolName: string, taskTitle: string): number {
    const result = this.validate(content, toolName, taskTitle);
    return result.qualityScore;
  }

  /**
   * Validate content against a registered deliverable schema.
   * Returns an enhanced ValidationResult with schema-specific issues.
   * Soft enforcement: adjusts quality score but does not reject.
   */
  static validateAgainstSchema(
    type: DeliverableType,
    data: any,
  ): { schemaValid: boolean; schemaErrors: string[]; scoreAdjustment: number } {
    if (!DeliverableSchemaRegistry.hasSchema(type)) {
      return { schemaValid: true, schemaErrors: [], scoreAdjustment: 0 };
    }

    // Skip schema validation for string data (e.g. markdown from competitor analysis)
    // Schema fields can only be checked on structured objects
    if (typeof data === 'string') {
      return { schemaValid: true, schemaErrors: [], scoreAdjustment: 0 };
    }

    const result = DeliverableSchemaRegistry.validate(type, data);

    if (result.valid) {
      return { schemaValid: true, schemaErrors: [], scoreAdjustment: 0 };
    }

    // Calculate score adjustment: -2 per missing required field, -1 per array length violation
    let scoreAdjustment = 0;
    for (const error of result.errors) {
      if (error.startsWith('Missing required field')) {
        scoreAdjustment -= 2;
      } else if (error.startsWith('Array')) {
        scoreAdjustment -= 1;
      }
    }

    logger.warn('Schema validation issues for deliverable', {
      type,
      errors: result.errors,
      scoreAdjustment,
    });

    return {
      schemaValid: false,
      schemaErrors: result.errors,
      scoreAdjustment,
    };
  }
}

