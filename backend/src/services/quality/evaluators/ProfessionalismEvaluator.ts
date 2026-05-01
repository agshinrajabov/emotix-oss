/**
 * Professionalism Evaluator - Checks formatting, tone, and presentation
 * 
 * Evaluates:
 * - Professional language and tone
 * - Consistent formatting
 * - Grammar and spelling indicators
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { QualityEvaluator, DimensionScore, EvaluationContext, DEFAULT_DIMENSION_WEIGHTS } from '../types';

/**
 * Unprofessional language patterns to detect
 */
const UNPROFESSIONAL_PATTERNS = [
  /\b(lol|omg|wtf|gonna|wanna|kinda|sorta)\b/gi,
  /!!+/g,                    // Multiple exclamation marks
  /\?\?+/g,                  // Multiple question marks
  /\.\.\.+/g,                // Excessive ellipses
  /\b(stuff|things|whatever)\b/gi, // Vague language
];

/**
 * Professional language patterns (positive indicators)
 */
const PROFESSIONAL_PATTERNS = [
  /\b(recommend|suggest|propose|advise)\b/gi,
  /\b(analysis|evaluation|assessment)\b/gi,
  /\b(therefore|consequently|furthermore)\b/gi,
  /\b(objective|methodology|findings)\b/gi,
];

export class ProfessionalismEvaluator implements QualityEvaluator {
  readonly name = 'professionalism';
  readonly weight = DEFAULT_DIMENSION_WEIGHTS.professionalism;

  async evaluate(context: EvaluationContext): Promise<DimensionScore> {
    const { formats } = context;
    const suggestions: string[] = [];
    let score = 100;

    const text = this.extractText(formats);
    const html = formats.html || '';
    
    if (!text || text.length < 50) {
      return {
        name: this.name,
        score: 70,
        weight: this.weight,
        feedback: 'Insufficient content to fully evaluate professionalism',
        suggestions: [],
      };
    }

    // 1. Check for unprofessional language
    const unprofessionalMatches = this.findUnprofessionalLanguage(text);
    if (unprofessionalMatches.length > 0) {
      score -= Math.min(30, unprofessionalMatches.length * 10);
      suggestions.push(`Avoid informal language: "${unprofessionalMatches.slice(0, 3).join('", "')}"`);
    }

    // 2. Check for professional language (bonus)
    const professionalScore = this.assessProfessionalLanguage(text);
    if (professionalScore > 0.3) {
      score = Math.min(100, score + 5);
    }

    // 3. Check formatting consistency
    const formattingScore = this.assessFormatting(html);
    if (formattingScore < 0.5) {
      score -= 15;
      suggestions.push('Improve formatting consistency');
    }

    // 4. Check for proper capitalization
    const capsIssues = this.checkCapitalization(text);
    if (capsIssues > 0.1) {
      score -= 10;
      suggestions.push('Review capitalization for professional appearance');
    }

    // 5. Check for balanced content
    const isBalanced = this.isContentBalanced(text);
    if (!isBalanced) {
      score -= 10;
      suggestions.push('Balance content sections for professional presentation');
    }

    // 6. Check for proper grammar indicators
    const grammarScore = this.assessBasicGrammar(text);
    if (grammarScore < 0.7) {
      score -= 15;
      suggestions.push('Review for potential grammar issues');
    }

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, score));

    const feedback = score >= 80 
      ? 'Content is professionally written and well-formatted'
      : score >= 60
        ? 'Content is reasonably professional but could be refined'
        : 'Content needs improvement in professional tone and formatting';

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
      return formats.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    if (formats.markdown && typeof formats.markdown === 'string') {
      return formats.markdown;
    }
    if (formats.json) {
      return JSON.stringify(formats.json);
    }
    return '';
  }

  private findUnprofessionalLanguage(text: string): string[] {
    const matches: string[] = [];
    
    for (const pattern of UNPROFESSIONAL_PATTERNS) {
      const found = text.match(pattern);
      if (found) {
        matches.push(...found.slice(0, 2)); // Limit matches per pattern
      }
    }
    
    return [...new Set(matches)];
  }

  private assessProfessionalLanguage(text: string): number {
    let score = 0;
    const textLower = text.toLowerCase();
    
    for (const pattern of PROFESSIONAL_PATTERNS) {
      if (pattern.test(textLower)) {
        score += 0.1;
      }
    }
    
    return Math.min(1, score);
  }

  private assessFormatting(html: string): number {
    if (!html || html.length < 100) return 0.5;
    
    let score = 0;
    
    // Check for proper HTML structure
    if (/<div[^>]*class=/i.test(html)) score += 0.2;
    if (/<h[1-6][^>]*>/i.test(html)) score += 0.2;
    if (/<(ul|ol)[^>]*>/i.test(html)) score += 0.2;
    if (/<style/i.test(html)) score += 0.2;
    if (/<section|<article/i.test(html)) score += 0.2;
    
    return score;
  }

  private checkCapitalization(text: string): number {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    let issues = 0;
    
    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      if (trimmed.length > 0 && /^[a-z]/.test(trimmed)) {
        issues++;
      }
    }
    
    return issues / Math.max(1, sentences.length);
  }

  private isContentBalanced(text: string): boolean {
    // Check if content has reasonable distribution
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0);
    
    if (paragraphs.length < 2) return true;
    
    const lengths = paragraphs.map(p => p.length);
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    
    // Check if any paragraph is more than 5x the average
    const hasImbalance = lengths.some(l => l > avg * 5);
    
    return !hasImbalance;
  }

  private assessBasicGrammar(text: string): number {
    let score = 1;
    
    // Check for common grammar issues
    const doubleSpaces = (text.match(/\s{3,}/g) || []).length;
    const missingSpaceAfterPunctuation = (text.match(/[.!?,][A-Za-z]/g) || []).length;
    const doubleWords = (text.match(/\b(\w+)\s+\1\b/gi) || []).length;
    
    score -= doubleSpaces * 0.02;
    score -= missingSpaceAfterPunctuation * 0.03;
    score -= doubleWords * 0.05;
    
    return Math.max(0, score);
  }
}

export const professionalismEvaluator = new ProfessionalismEvaluator();
