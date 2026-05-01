/**
 * Actionability Evaluator - Checks if deliverable provides actionable insights
 * 
 * Evaluates:
 * - Presence of recommendations
 * - Next steps defined
 * - Specific, concrete suggestions
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { QualityEvaluator, DimensionScore, EvaluationContext, DEFAULT_DIMENSION_WEIGHTS } from '../types';

/**
 * Actionability keywords and phrases
 */
const ACTIONABILITY_INDICATORS = {
  recommendations: ['recommend', 'suggest', 'should', 'consider', 'advise', 'propose'],
  nextSteps: ['next step', 'action item', 'to-do', 'follow up', 'proceed with', 'implement'],
  specificity: ['specifically', 'in particular', 'for example', 'such as', 'e.g.', 'i.e.'],
  impact: ['impact', 'benefit', 'improve', 'increase', 'reduce', 'optimize', 'enhance'],
  urgency: ['priority', 'urgent', 'important', 'critical', 'immediately', 'soon'],
};

/**
 * Types that should have high actionability
 */
const HIGH_ACTIONABILITY_TYPES: DeliverableType[] = [
  'research_report',
  'competitor_analysis',
  'trend_analysis',
  'strategic_vision',
  'professional_document',
  'user_interview',
  'heuristic_evaluation',
];

export class ActionabilityEvaluator implements QualityEvaluator {
  readonly name = 'actionability';
  readonly weight = DEFAULT_DIMENSION_WEIGHTS.actionability;

  async evaluate(context: EvaluationContext): Promise<DimensionScore> {
    const { deliverableType, content, formats } = context;
    const suggestions: string[] = [];
    let score = 100;

    const text = this.extractText(formats);
    const data = content || {};
    
    // 1. Check for recommendations section/field
    const hasRecommendations = this.hasRecommendations(data, text);
    if (!hasRecommendations) {
      score -= 20;
      suggestions.push('Add a recommendations section with actionable advice');
    }

    // 2. Check for next steps
    const hasNextSteps = this.hasNextSteps(data, text);
    if (!hasNextSteps) {
      score -= 15;
      suggestions.push('Include next steps or action items');
    }

    // 3. Check for specific, concrete language
    const specificityScore = this.assessSpecificity(text);
    if (specificityScore < 0.3) {
      score -= 15;
      suggestions.push('Make recommendations more specific and concrete');
    }

    // 4. Check for impact statements
    const hasImpact = this.hasImpactStatements(text);
    if (!hasImpact) {
      score -= 10;
      suggestions.push('Explain the impact or benefit of recommendations');
    }

    // 5. Check for prioritization
    const hasPrioritization = this.hasPrioritization(data, text);
    if (!hasPrioritization && HIGH_ACTIONABILITY_TYPES.includes(deliverableType)) {
      score -= 10;
      suggestions.push('Consider prioritizing recommendations');
    }

    // 6. For visual deliverables, reduce expectations
    const isVisual = ['wireframe', 'ui_design', 'journey_map', 'user_flow', 'mind_map', 'flowchart'].includes(deliverableType);
    if (isVisual) {
      // Visual deliverables are inherently less text-actionable
      score = Math.min(100, score + 30);
    }

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, score));

    const feedback = score >= 80 
      ? 'Deliverable provides clear, actionable insights and recommendations'
      : score >= 60
        ? 'Some actionable content present but could be more specific'
        : 'Deliverable lacks actionable recommendations - add next steps';

    return {
      name: this.name,
      score,
      weight: this.weight,
      feedback,
      suggestions,
    };
  }

  private extractText(formats: Record<string, any>): string {
    if (formats.html && typeof formats.html === 'string') {
      return formats.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    }
    if (formats.markdown && typeof formats.markdown === 'string') {
      return formats.markdown.toLowerCase();
    }
    if (formats.json) {
      return JSON.stringify(formats.json).toLowerCase();
    }
    return '';
  }

  private hasRecommendations(data: any, text: string): boolean {
    // Check data fields
    if (data.recommendations && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
      return true;
    }
    
    // Check text for recommendation keywords
    return ACTIONABILITY_INDICATORS.recommendations.some(keyword => 
      text.includes(keyword)
    );
  }

  private hasNextSteps(data: any, text: string): boolean {
    // Check data fields
    if (data.nextSteps && Array.isArray(data.nextSteps) && data.nextSteps.length > 0) {
      return true;
    }
    if (data.actionItems && Array.isArray(data.actionItems) && data.actionItems.length > 0) {
      return true;
    }
    
    // Check text for next step keywords
    return ACTIONABILITY_INDICATORS.nextSteps.some(keyword => 
      text.includes(keyword)
    );
  }

  private assessSpecificity(text: string): number {
    if (!text || text.length < 100) return 0.5;
    
    let specificityScore = 0;
    
    for (const keyword of ACTIONABILITY_INDICATORS.specificity) {
      if (text.includes(keyword)) {
        specificityScore += 0.15;
      }
    }
    
    // Check for numbers (specific metrics)
    const hasNumbers = /\d+%|\d+\s*(users|customers|percent|increase|decrease)/i.test(text);
    if (hasNumbers) {
      specificityScore += 0.2;
    }
    
    return Math.min(1, specificityScore);
  }

  private hasImpactStatements(text: string): boolean {
    return ACTIONABILITY_INDICATORS.impact.some(keyword => 
      text.includes(keyword)
    );
  }

  private hasPrioritization(data: any, text: string): boolean {
    // Check data fields
    if (data.priorities || data.priority) {
      return true;
    }
    
    // Check text
    return ACTIONABILITY_INDICATORS.urgency.some(keyword => 
      text.includes(keyword)
    );
  }
}

export const actionabilityEvaluator = new ActionabilityEvaluator();
