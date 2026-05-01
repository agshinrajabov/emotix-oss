/**
 * Clarity Evaluator - Checks if deliverable content is clear and well-structured
 * 
 * Evaluates:
 * - Readability (sentence length, complexity)
 * - Structure (headings, sections)
 * - Formatting consistency
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { QualityEvaluator, DimensionScore, EvaluationContext, DEFAULT_DIMENSION_WEIGHTS } from '../types';

export class ClarityEvaluator implements QualityEvaluator {
  readonly name = 'clarity';
  readonly weight = DEFAULT_DIMENSION_WEIGHTS.clarity;

  async evaluate(context: EvaluationContext): Promise<DimensionScore> {
    const { formats } = context;
    const suggestions: string[] = [];
    let score = 100;

    // Get text content for analysis
    const text = this.extractText(formats);
    
    if (!text || text.length < 50) {
      return {
        name: this.name,
        score: 50,
        weight: this.weight,
        feedback: 'Insufficient content to evaluate clarity',
        suggestions: ['Add more content for better clarity assessment'],
      };
    }

    // 1. Check average sentence length (ideal: 15-25 words)
    const sentences = this.getSentences(text);
    const avgSentenceLength = this.getAverageWordCount(sentences);
    
    if (avgSentenceLength > 30) {
      score -= 15;
      suggestions.push('Some sentences are too long - consider breaking them up');
    } else if (avgSentenceLength < 8) {
      score -= 10;
      suggestions.push('Sentences are very short - consider adding more detail');
    }

    // 2. Check for structure (headings, lists)
    const hasStructure = this.hasGoodStructure(formats);
    if (!hasStructure) {
      score -= 15;
      suggestions.push('Content lacks clear structure - add headings or sections');
    }

    // 3. Check for jargon/complexity
    const complexityScore = this.assessComplexity(text);
    if (complexityScore > 0.4) {
      score -= 10;
      suggestions.push('Content may be too technical - consider simplifying');
    }

    // 4. Check for repetition
    const repetitionScore = this.assessRepetition(text);
    if (repetitionScore > 0.3) {
      score -= 10;
      suggestions.push('Some content appears repetitive');
    }

    // 5. Check for paragraph breaks
    const paragraphCount = this.countParagraphs(text);
    const wordsPerParagraph = text.split(/\s+/).length / Math.max(1, paragraphCount);
    
    if (wordsPerParagraph > 150) {
      score -= 10;
      suggestions.push('Paragraphs are too long - break them up for readability');
    }

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, score));

    const feedback = score >= 80 
      ? 'Content is clear, well-structured, and easy to read'
      : score >= 60
        ? 'Content is reasonably clear but could use better structure'
        : 'Content clarity needs improvement - restructure for readability';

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
      // Strip HTML tags
      return formats.html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    
    if (formats.markdown && typeof formats.markdown === 'string') {
      return formats.markdown
        .replace(/#+/g, '')
        .replace(/\*\*/g, '')
        .replace(/\*/g, '')
        .replace(/`/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
    }
    
    if (formats.json) {
      return JSON.stringify(formats.json);
    }
    
    return '';
  }

  private getSentences(text: string): string[] {
    return text
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0);
  }

  private getAverageWordCount(sentences: string[]): number {
    if (sentences.length === 0) return 0;
    
    const totalWords = sentences.reduce((sum, sentence) => {
      return sum + sentence.split(/\s+/).filter(w => w.length > 0).length;
    }, 0);
    
    return totalWords / sentences.length;
  }

  private hasGoodStructure(formats: Record<string, any>): boolean {
    if (formats.html && typeof formats.html === 'string') {
      const hasHeadings = /<h[1-6][^>]*>/i.test(formats.html);
      const hasLists = /<[uo]l[^>]*>/i.test(formats.html);
      const hasSections = /<section|<article|class="section"/i.test(formats.html);
      return hasHeadings || hasLists || hasSections;
    }
    
    if (formats.markdown && typeof formats.markdown === 'string') {
      const hasHeadings = /^#{1,6}\s/m.test(formats.markdown);
      const hasLists = /^[\-\*]\s|^\d+\.\s/m.test(formats.markdown);
      return hasHeadings || hasLists;
    }
    
    return true; // Assume structured for JSON
  }

  private assessComplexity(text: string): number {
    const words = text.toLowerCase().split(/\s+/);
    const complexWords = words.filter(w => w.length > 12).length;
    return complexWords / Math.max(1, words.length);
  }

  private assessRepetition(text: string): number {
    const words = text.toLowerCase().split(/\s+/).filter(w => w.length > 4);
    const wordCounts = new Map<string, number>();
    
    for (const word of words) {
      wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
    }
    
    const repeatedWords = Array.from(wordCounts.values()).filter(c => c > 3).length;
    return repeatedWords / Math.max(1, wordCounts.size);
  }

  private countParagraphs(text: string): number {
    return text.split(/\n\n+/).filter(p => p.trim().length > 0).length;
  }
}

export const clarityEvaluator = new ClarityEvaluator();
