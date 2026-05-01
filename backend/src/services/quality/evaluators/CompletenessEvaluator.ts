/**
 * Completeness Evaluator - Checks if deliverable has all required content
 * 
 * Evaluates:
 * - Required sections present
 * - Minimum content length
 * - Key data fields populated
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { QualityEvaluator, DimensionScore, EvaluationContext, DEFAULT_DIMENSION_WEIGHTS } from '../types';

/**
 * Required fields by deliverable type
 */
const REQUIRED_FIELDS: Partial<Record<DeliverableType, string[]>> = {
  user_interview: ['summary', 'insights', 'recommendations'],
  persona: ['name', 'description', 'goals', 'painPoints'],
  journey_map: ['stages', 'persona'],
  competitor_analysis: ['competitors', 'opportunities'],
  trend_analysis: ['trends', 'summary'],
  strategic_vision: ['vision', 'objectives', 'timeline'],
  professional_document: ['title', 'content'],
  wireframe: ['components'],
  research_report: ['findings', 'methodology'],
};

/**
 * Minimum content length by deliverable type
 */
const MIN_CONTENT_LENGTH: Partial<Record<DeliverableType, number>> = {
  user_interview: 500,
  professional_document: 300,
  research_report: 500,
  competitor_analysis: 400,
  trend_analysis: 300,
  strategic_vision: 400,
};

export class CompletenessEvaluator implements QualityEvaluator {
  readonly name = 'completeness';
  readonly weight = DEFAULT_DIMENSION_WEIGHTS.completeness;

  async evaluate(context: EvaluationContext): Promise<DimensionScore> {
    const { deliverableType, content, formats } = context;
    const suggestions: string[] = [];
    let score = 100;

    // 1. Check required fields
    const requiredFields = REQUIRED_FIELDS[deliverableType] || [];
    const data = content || {};
    
    for (const field of requiredFields) {
      if (!this.hasField(data, field)) {
        score -= 15;
        suggestions.push(`Missing required field: ${field}`);
      }
    }

    // 2. Check content length
    const minLength = MIN_CONTENT_LENGTH[deliverableType] || 100;
    const contentLength = this.getContentLength(formats);
    
    if (contentLength < minLength) {
      const penalty = Math.min(30, Math.floor((minLength - contentLength) / minLength * 30));
      score -= penalty;
      suggestions.push(`Content is shorter than recommended (${contentLength}/${minLength} chars)`);
    }

    // 3. Check formats available
    const expectedFormats = this.getExpectedFormats(deliverableType);
    for (const format of expectedFormats) {
      if (!formats[format]) {
        score -= 10;
        suggestions.push(`Missing ${format} format`);
      }
    }

    // 4. Check for empty arrays/objects
    const emptyFields = this.findEmptyFields(data);
    if (emptyFields.length > 0) {
      score -= emptyFields.length * 5;
      suggestions.push(`Some fields are empty: ${emptyFields.slice(0, 3).join(', ')}${emptyFields.length > 3 ? '...' : ''}`);
    }

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, score));

    const feedback = score >= 80 
      ? 'Content is comprehensive with all required sections'
      : score >= 60
        ? 'Content covers most required sections but some are missing'
        : 'Content is incomplete - several required sections are missing';

    return {
      name: this.name,
      score,
      weight: this.weight,
      feedback,
      suggestions,
    };
  }

  private hasField(data: any, field: string): boolean {
    if (!data || typeof data !== 'object') return false;
    
    // Handle nested fields with dot notation
    const parts = field.split('.');
    let current = data;
    
    for (const part of parts) {
      if (current[part] === undefined || current[part] === null) {
        return false;
      }
      current = current[part];
    }
    
    // Check if the value is meaningful
    if (Array.isArray(current)) return current.length > 0;
    if (typeof current === 'string') return current.trim().length > 0;
    if (typeof current === 'object') return Object.keys(current).length > 0;
    
    return true;
  }

  private getContentLength(formats: Record<string, any>): number {
    let totalLength = 0;
    
    if (formats.html && typeof formats.html === 'string') {
      // Strip HTML tags for length calculation
      totalLength += formats.html.replace(/<[^>]*>/g, '').length;
    } else if (formats.markdown && typeof formats.markdown === 'string') {
      totalLength += formats.markdown.length;
    } else if (formats.json) {
      totalLength += JSON.stringify(formats.json).length;
    }
    
    return totalLength;
  }

  private getExpectedFormats(type: DeliverableType): string[] {
    const visualTypes: DeliverableType[] = ['wireframe', 'ui_design', 'journey_map', 'user_flow', 'mind_map', 'flowchart'];
    
    if (visualTypes.includes(type)) {
      return ['svg', 'json'];
    }
    return ['html', 'json'];
  }

  private findEmptyFields(data: any, prefix = ''): string[] {
    if (!data || typeof data !== 'object') return [];
    
    const emptyFields: string[] = [];
    
    for (const [key, value] of Object.entries(data)) {
      const fieldPath = prefix ? `${prefix}.${key}` : key;
      
      if (value === null || value === undefined) {
        emptyFields.push(fieldPath);
      } else if (Array.isArray(value) && value.length === 0) {
        emptyFields.push(fieldPath);
      } else if (typeof value === 'string' && value.trim() === '') {
        emptyFields.push(fieldPath);
      }
    }
    
    return emptyFields;
  }
}

export const completenessEvaluator = new CompletenessEvaluator();
