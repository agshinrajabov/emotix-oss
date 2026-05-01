/**
 * Quality Gate
 * 
 * Evaluates and scores deliverable quality to ensure high-quality output.
 * Provides suggestions for improvement and can trigger regeneration.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';
import { QualityScore, QualityLevel, QualityRule, ScoreBreakdown, RenderResult } from './types';
import { logger } from '../../config/logger';

/**
 * Quality Gate - Evaluates deliverable quality
 */
export class QualityGate {
  private rules: Map<DeliverableType, QualityRule[]> = new Map();
  private static instance: QualityGate;

  private constructor() {
    this.registerDefaultRules();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): QualityGate {
    if (!QualityGate.instance) {
      QualityGate.instance = new QualityGate();
    }
    return QualityGate.instance;
  }

  /**
   * Register default quality rules
   */
  private registerDefaultRules(): void {
    // Journey Map Rules
    this.rules.set('journey_map', [
      {
        name: 'Has minimum stages',
        weight: 25,
        evaluate: (data) => {
          const count = data?.stages?.length || 0;
          return {
            passed: count >= 3,
            score: Math.min(count / 3, 1),
            details: `Found ${count} stages (minimum: 3)`,
          };
        },
      },
      {
        name: 'Stages have touchpoints',
        weight: 20,
        evaluate: (data) => {
          const stages = data?.stages || [];
          const withTouchpoints = stages.filter((s: any) => s.touchpoints?.length > 0).length;
          const ratio = stages.length > 0 ? withTouchpoints / stages.length : 0;
          return {
            passed: ratio >= 0.5,
            score: ratio,
            details: `${withTouchpoints}/${stages.length} stages have touchpoints`,
          };
        },
      },
      {
        name: 'Has pain points identified',
        weight: 15,
        evaluate: (data) => {
          const stages = data?.stages || [];
          const withPainPoints = stages.filter((s: any) => s.painPoints?.length > 0).length;
          const ratio = stages.length > 0 ? withPainPoints / stages.length : 0;
          return {
            passed: ratio >= 0.3,
            score: ratio,
            details: `${withPainPoints}/${stages.length} stages have pain points`,
          };
        },
      },
      {
        name: 'Has emotion data',
        weight: 15,
        evaluate: (data) => {
          const stages = data?.stages || [];
          const withEmotions = stages.filter((s: any) =>
            s.emotions || s.emotionScore !== undefined
          ).length;
          const ratio = stages.length > 0 ? withEmotions / stages.length : 0;
          return {
            passed: ratio > 0,
            score: ratio,
            details: `${withEmotions}/${stages.length} stages have emotion data`,
          };
        },
      },
      {
        name: 'Visualization is complete',
        weight: 25,
        evaluate: (_data, rendered) => {
          const svg = rendered?.formats?.svg || '';
          const hasStages = svg.includes('stage') || svg.includes('Stage') || svg.includes('STAGE');
          const hasGrid = svg.includes('OBJECTIVES') || svg.includes('NEEDS') || svg.includes('FEELINGS');
          
          let score = 0;
          if (hasGrid) score = 1;
          else if (hasStages && svg.length > 2000) score = 0.7;
          else if (hasStages) score = 0.4;
          else if (svg.length > 500) score = 0.2;
          
          return {
            passed: score >= 0.7,
            score,
            details: hasGrid ? 'Full grid visualization' : hasStages ? 'Basic stage visualization' : 'Minimal visualization',
          };
        },
      },
    ]);

    // Interview Rules
    this.rules.set('user_interview', [
      {
        name: 'Has participants',
        weight: 20,
        evaluate: (data) => {
          const interviews = data?.interviews || (data?.participant ? [data] : []);
          return {
            passed: interviews.length >= 1,
            score: Math.min(interviews.length / 3, 1),
            details: `${interviews.length} participant(s) interviewed`,
          };
        },
      },
      {
        name: 'Has transcript content',
        weight: 25,
        evaluate: (data) => {
          const interviews = data?.interviews || (data?.transcript ? [data] : []);
          const withTranscripts = interviews.filter((i: any) => i.transcript?.length > 0).length;
          const ratio = interviews.length > 0 ? withTranscripts / interviews.length : 0;
          return {
            passed: ratio >= 0.8,
            score: ratio,
            details: `${withTranscripts}/${interviews.length} interviews have transcripts`,
          };
        },
      },
      {
        name: 'Has key insights',
        weight: 25,
        evaluate: (data) => {
          const insights = data?.aggregatedInsights || data?.keyInsights || [];
          const interviews = data?.interviews || [];
          const perInterviewInsights = interviews.reduce((sum: number, i: any) => sum + (i.keyInsights?.length || 0), 0);
          const total = insights.length + perInterviewInsights;
          return {
            passed: total >= 3,
            score: Math.min(total / 5, 1),
            details: `${total} insights extracted`,
          };
        },
      },
      {
        name: 'Has recommendations',
        weight: 15,
        evaluate: (data) => {
          const interviews = data?.interviews || (data?.recommendations ? [data] : []);
          const totalRecs = interviews.reduce((sum: number, i: any) => sum + (i.recommendations?.length || 0), 0);
          return {
            passed: totalRecs >= 2,
            score: Math.min(totalRecs / 3, 1),
            details: `${totalRecs} recommendations provided`,
          };
        },
      },
      {
        name: 'Has notable quotes',
        weight: 15,
        evaluate: (data) => {
          const interviews = data?.interviews || (data?.quotes ? [data] : []);
          const totalQuotes = interviews.reduce((sum: number, i: any) => sum + (i.quotes?.length || 0), 0);
          return {
            passed: totalQuotes >= 2,
            score: Math.min(totalQuotes / 3, 1),
            details: `${totalQuotes} notable quotes captured`,
          };
        },
      },
    ]);

    // Persona Rules
    this.rules.set('persona', [
      {
        name: 'Has basic info',
        weight: 20,
        evaluate: (data) => {
          const persona = data?.persona || data;
          const hasName = !!persona?.name;
          const hasOccupation = !!persona?.occupation;
          const hasAge = !!persona?.age;
          const score = (hasName ? 0.4 : 0) + (hasOccupation ? 0.4 : 0) + (hasAge ? 0.2 : 0);
          return {
            passed: score >= 0.8,
            score,
            details: `Name: ${hasName ? '✓' : '✗'}, Occupation: ${hasOccupation ? '✓' : '✗'}, Age: ${hasAge ? '✓' : '✗'}`,
          };
        },
      },
      {
        name: 'Has goals defined',
        weight: 25,
        evaluate: (data) => {
          const persona = data?.persona || data;
          const goals = persona?.goals || [];
          return {
            passed: goals.length >= 2,
            score: Math.min(goals.length / 3, 1),
            details: `${goals.length} goals defined (minimum: 2)`,
          };
        },
      },
      {
        name: 'Has frustrations defined',
        weight: 25,
        evaluate: (data) => {
          const persona = data?.persona || data;
          const frustrations = persona?.frustrations || [];
          return {
            passed: frustrations.length >= 2,
            score: Math.min(frustrations.length / 3, 1),
            details: `${frustrations.length} frustrations defined (minimum: 2)`,
          };
        },
      },
      {
        name: 'Has bio or background',
        weight: 15,
        evaluate: (data) => {
          const persona = data?.persona || data;
          const hasBio = !!persona?.bio && persona.bio.length > 20;
          const hasBackground = !!persona?.background && persona.background.length > 20;
          return {
            passed: hasBio || hasBackground,
            score: (hasBio || hasBackground) ? 1 : 0,
            details: hasBio ? 'Has bio' : hasBackground ? 'Has background' : 'Missing bio/background',
          };
        },
      },
      {
        name: 'Has behavioral info',
        weight: 15,
        evaluate: (data) => {
          const persona = data?.persona || data;
          const behaviors = persona?.behaviors || [];
          const tools = persona?.tools || [];
          const brands = persona?.brands || [];
          const total = behaviors.length + tools.length + brands.length;
          return {
            passed: total >= 2,
            score: Math.min(total / 4, 1),
            details: `${behaviors.length} behaviors, ${tools.length} tools, ${brands.length} brands`,
          };
        },
      },
    ]);

    logger.info('🎯 QualityGate initialized', {
      registeredTypes: Array.from(this.rules.keys()),
    });
  }

  /**
   * Score a deliverable
   */
  score(type: DeliverableType, data: any, rendered?: RenderResult): QualityScore {
    const rules = this.rules.get(type) || [];
    
    if (rules.length === 0) {
      // No rules defined, return acceptable score
      return {
        score: 60,
        level: 'acceptable',
        breakdown: [],
        needsRegeneration: false,
        suggestions: ['No quality rules defined for this type'],
      };
    }

    let totalScore = 0;
    let maxScore = 0;
    const breakdown: ScoreBreakdown[] = [];

    for (const rule of rules) {
      const result = rule.evaluate(data, rendered!);
      breakdown.push({
        rule: rule.name,
        weight: rule.weight,
        passed: result.passed,
        score: result.score,
        details: result.details,
      });
      totalScore += result.score * rule.weight;
      maxScore += rule.weight;
    }

    const finalScore = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
    const level = this.getLevel(finalScore);
    const suggestions = this.generateSuggestions(breakdown, type);

    logger.info('📊 Quality score calculated', {
      type,
      score: finalScore,
      level,
      passedRules: breakdown.filter(b => b.passed).length,
      totalRules: breakdown.length,
    });

    return {
      score: finalScore,
      level,
      breakdown,
      needsRegeneration: finalScore < 40,
      suggestions,
    };
  }

  /**
   * Get quality level from score
   */
  private getLevel(score: number): QualityLevel {
    if (score >= 80) return 'excellent';
    if (score >= 60) return 'good';
    if (score >= 40) return 'acceptable';
    return 'poor';
  }

  /**
   * Generate improvement suggestions based on failed rules
   */
  private generateSuggestions(breakdown: ScoreBreakdown[], type: DeliverableType): string[] {
    const suggestions: string[] = [];
    const failed = breakdown.filter(b => !b.passed && b.score < 0.5);

    for (const item of failed) {
      switch (type) {
        case 'journey_map':
          if (item.rule.includes('stages')) {
            suggestions.push('Add more journey stages (at least 3-5 for a complete map)');
          }
          if (item.rule.includes('touchpoints')) {
            suggestions.push('Include touchpoints for each stage to show customer interactions');
          }
          if (item.rule.includes('pain points')) {
            suggestions.push('Identify pain points in each stage to highlight opportunities');
          }
          if (item.rule.includes('emotion')) {
            suggestions.push('Add emotion scores to visualize the customer emotional journey');
          }
          break;
          
        case 'user_interview':
          if (item.rule.includes('participants')) {
            suggestions.push('Increase participant count for more representative findings');
          }
          if (item.rule.includes('insights')) {
            suggestions.push('Extract more actionable insights from interview responses');
          }
          if (item.rule.includes('recommendations')) {
            suggestions.push('Provide specific recommendations based on findings');
          }
          break;
          
        case 'persona':
          if (item.rule.includes('goals')) {
            suggestions.push('Define clear goals and motivations for the persona');
          }
          if (item.rule.includes('frustrations')) {
            suggestions.push('Identify frustrations and pain points to make persona actionable');
          }
          if (item.rule.includes('bio')) {
            suggestions.push('Add a bio or background story to make persona relatable');
          }
          break;
      }
    }

    return suggestions.slice(0, 3); // Max 3 suggestions
  }

  /**
   * Register custom rules for a type
   */
  registerRules(type: DeliverableType, rules: QualityRule[]): void {
    this.rules.set(type, rules);
  }
}

// Export singleton
export const qualityGate = QualityGate.getInstance();
