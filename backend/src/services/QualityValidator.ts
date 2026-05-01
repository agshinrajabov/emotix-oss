import { Task } from '../models/Task';
import { logger } from '../config/logger';

/**
 * Quality Score Ranges:
 * 0.0-0.6: Poor (requires upgrade to better model)
 * 0.7-0.8: Acceptable (monitor)
 * 0.9-1.0: Excellent (meets quality standards)
 */
export interface QualityAssessment {
  score: number; // 0-1
  level: 'poor' | 'acceptable' | 'excellent';
  metrics: {
    completeness: number; // Is the answer complete?
    relevance: number; // Is it relevant to the task?
    actionability: number; // Can we act on this?
    professionalism: number; // Is it professional?
  };
  needsUpgrade: boolean; // Should we retry with GPT-4o?
  reasoning: string;
}

export class QualityValidator {
  /**
   * Validate AI output quality
   * Returns assessment with upgrade recommendation if quality is low
   */
  static validate(output: string, task: Task, modelUsed: string): QualityAssessment {
    const metrics = {
      completeness: this.assessCompleteness(output, task),
      relevance: this.assessRelevance(output, task),
      actionability: this.assessActionability(output),
      professionalism: this.assessProfessionalism(output),
    };

    const score = this.calculateOverallScore(metrics);
    const level = this.determineLevel(score);
    const needsUpgrade = this.shouldUpgrade(score, modelUsed, task);
    const reasoning = this.buildReasoning(metrics, score, level, needsUpgrade);

    logger.info('Quality validation completed', {
      taskId: task.id,
      modelUsed,
      score,
      level,
      needsUpgrade,
      metrics,
    });

    return {
      score,
      level,
      metrics,
      needsUpgrade,
      reasoning,
    };
  }

  /**
   * Assess completeness: Does the output fully address the task?
   */
  private static assessCompleteness(output: string, task: Task): number {
    let score = 0.5; // Base score

    // Length check (longer output usually more complete)
    if (output.length > 500) score += 0.1;
    if (output.length > 1000) score += 0.05;

    // Check for structured content (lists, sections, markdown)
    if (output.includes('##') || output.includes('###')) score += 0.05; // Markdown headers
    if (output.includes('- ') || output.includes('* ') || output.includes('1.')) score += 0.05; // Lists

    // ✅ CRITICAL: Check if questions in task description are answered
    if (task.description) {
      const questions = this.extractQuestionsFromTask(task.description);
      if (questions.length > 0) {
        const answeredCount = questions.filter(q => {
          // Check if question topic is addressed in output
          const questionKeywords = this.extractKeywords(q);
          const outputLower = output.toLowerCase();
          const keywordsFound = questionKeywords.filter(kw => outputLower.includes(kw.toLowerCase()));
          return keywordsFound.length >= Math.max(1, Math.floor(questionKeywords.length * 0.5));
        }).length;
        
        const answerRate = answeredCount / questions.length;
        score += answerRate * 0.25; // Up to 25% bonus for answering questions
        
        logger.info('📋 Question answering check', {
          taskId: task.id,
          totalQuestions: questions.length,
          answeredCount,
          answerRate,
          questions: questions.slice(0, 3), // Log first 3 questions
        });
        
        // ⚠️ PENALTY: If multiple questions exist but very few answered, penalize heavily
        if (questions.length >= 2 && answerRate < 0.5) {
          score -= 0.3; // Big penalty for not answering key questions
          logger.warn('⚠️ Quality penalty: Multiple questions not answered', {
            taskId: task.id,
            questions,
            answerRate,
          });
        }
      }
    }

    // Check for UX-specific deliverables
    const taskTitle = task.title.toLowerCase();
    const taskDesc = (task.description || '').toLowerCase();
    const taskText = taskTitle + ' ' + taskDesc;
    
    if (taskText.includes('research')) {
      if (output.includes('findings') || output.includes('insights')) score += 0.05;
      if (output.includes('recommendation')) score += 0.05;
    }

    // ✅ DESIGN TASK COMPLETENESS: Check for expected deliverables
    if (taskText.match(/design|figure out|create.*experience|ux for|ui for|onboarding/i)) {
      let hasWireframes = output.toLowerCase().includes('wireframe') || output.includes('<svg');
      let hasJourneyMap = output.toLowerCase().includes('journey map') || output.toLowerCase().includes('customer journey');
      let hasRecommendation = output.toLowerCase().includes('recommend') || output.toLowerCase().includes('conclusion');
      
      if (hasWireframes) score += 0.1;
      if (hasJourneyMap) score += 0.05;
      if (hasRecommendation) score += 0.05;
      
      // ⚠️ CRITICAL: For design tasks, penalize heavily if ONLY journey map (no wireframes)
      if (hasJourneyMap && !hasWireframes && taskText.match(/design|wireframe|ui|screen/i)) {
        score -= 0.25; // Major penalty for missing primary deliverable
        logger.warn('⚠️ Quality penalty: Design task missing wireframes', {
          taskId: task.id,
          taskTitle: task.title,
          hasJourneyMap,
          hasWireframes,
        });
      }
    }

    // Cap at 1.0
    return Math.min(score, 1.0);
  }

  /**
   * Extract questions from task description
   */
  private static extractQuestionsFromTask(description: string): string[] {
    // Match sentences ending with '?'
    const questions = description.match(/[^.!?]*\?/g) || [];
    return questions.map(q => q.trim()).filter(q => q.length > 10);
  }

  /**
   * Assess relevance: Is the output relevant to the task?
   */
  private static assessRelevance(output: string, task: Task): number {
    let score = 0.5; // Base score

    const taskKeywords = this.extractKeywords(task.title + ' ' + (task.description || ''));
    const outputLower = output.toLowerCase();

    // Count how many task keywords appear in output
    let matchCount = 0;
    for (const keyword of taskKeywords) {
      if (outputLower.includes(keyword.toLowerCase())) {
        matchCount++;
      }
    }

    // Score based on keyword matches
    const matchRatio = taskKeywords.length > 0 ? matchCount / taskKeywords.length : 0.5;
    score += matchRatio * 0.5;

    // Bonus for specific UX terminology
    const uxTerms = ['user', 'ux', 'experience', 'interface', 'usability', 'design', 'research'];
    if (uxTerms.some((term) => outputLower.includes(term))) {
      score += 0.1;
    }

    return Math.min(score, 1.0);
  }

  /**
   * Assess actionability: Can the team act on this output?
   */
  private static assessActionability(output: string): number {
    let score = 0.5; // Base score

    const outputLower = output.toLowerCase();

    // Check for action-oriented language
    const actionWords = [
      'recommend',
      'suggest',
      'should',
      'must',
      'next step',
      'action',
      'implement',
      'create',
      'design',
      'test',
    ];
    const actionCount = actionWords.filter((word) => outputLower.includes(word)).length;
    score += Math.min(actionCount * 0.1, 0.3);

    // Check for concrete deliverables
    if (outputLower.includes('deliverable') || outputLower.includes('output')) score += 0.1;

    // Check for specific examples or details
    if (output.includes('example') || output.includes('e.g.') || output.includes('such as'))
      score += 0.1;

    return Math.min(score, 1.0);
  }

  /**
   * Assess professionalism: Is it well-structured and professional?
   */
  private static assessProfessionalism(output: string): number {
    let score = 0.7; // Base score (assume professional unless proven otherwise)

    // Check for proper structure
    if (output.includes('##') || output.includes('###')) score += 0.1; // Headers
    if (output.includes('\n\n')) score += 0.05; // Paragraphs

    // Penalize for obvious errors
    if (output.includes('ERROR') || output.includes('undefined') || output.includes('null')) {
      score -= 0.3;
    }

    // Penalize for incomplete sentences
    if (output.endsWith('...') || output.endsWith('..')) score -= 0.1;

    // Penalize for very short output (likely incomplete)
    if (output.length < 100) score -= 0.3;

    // Check for professional tone (not too casual)
    const casualWords = ['lol', 'btw', 'gonna', 'wanna', 'dunno'];
    if (casualWords.some((word) => output.toLowerCase().includes(word))) {
      score -= 0.2;
    }

    return Math.max(Math.min(score, 1.0), 0);
  }

  /**
   * Calculate overall quality score (weighted average)
   */
  private static calculateOverallScore(metrics: QualityAssessment['metrics']): number {
    const weights = {
      completeness: 0.35, // Most important
      relevance: 0.30,
      actionability: 0.20,
      professionalism: 0.15,
    };

    const score =
      metrics.completeness * weights.completeness +
      metrics.relevance * weights.relevance +
      metrics.actionability * weights.actionability +
      metrics.professionalism * weights.professionalism;

    return Math.round(score * 100) / 100; // Round to 2 decimals
  }

  /**
   * Determine quality level from score
   */
  private static determineLevel(score: number): 'poor' | 'acceptable' | 'excellent' {
    if (score < 0.7) return 'poor';
    if (score < 0.9) return 'acceptable';
    return 'excellent';
  }

  /**
   * Decide if we should upgrade to better model
   */
  private static shouldUpgrade(score: number, modelUsed: string, task: Task): boolean {
    // Never upgrade if already using best model
    if (modelUsed === 'gpt-4o') return false;

    // Upgrade if quality is poor (< 0.7)
    if (score < 0.7) return true;

    // Upgrade if quality is acceptable but task is high priority
    if (score < 0.85 && (task.priority === 'urgent' || task.priority === 'high')) {
      return true;
    }

    // No upgrade needed
    return false;
  }

  /**
   * Build reasoning for quality assessment
   */
  private static buildReasoning(
    metrics: QualityAssessment['metrics'],
    score: number,
    level: string,
    needsUpgrade: boolean
  ): string {
    const reasons: string[] = [];

    reasons.push(`Overall quality: ${level} (${score.toFixed(2)})`);

    // Identify weak areas
    if (metrics.completeness < 0.7) {
      reasons.push('Output appears incomplete');
    }
    if (metrics.relevance < 0.7) {
      reasons.push('Relevance to task could be improved');
    }
    if (metrics.actionability < 0.7) {
      reasons.push('Lacks clear actionable recommendations');
    }
    if (metrics.professionalism < 0.7) {
      reasons.push('Professional quality could be enhanced');
    }

    // Identify strong areas
    if (metrics.completeness >= 0.9) {
      reasons.push('Comprehensive coverage');
    }
    if (metrics.relevance >= 0.9) {
      reasons.push('Highly relevant to task');
    }

    if (needsUpgrade) {
      reasons.push('⚠️ Recommend retry with GPT-4o for better quality');
    } else {
      reasons.push('✅ Quality meets standards');
    }

    return reasons.join('. ');
  }

  /**
   * Extract keywords from text
   */
  private static extractKeywords(text: string): string[] {
    // Remove common stop words and extract meaningful words
    const stopWords = new Set([
      'the',
      'a',
      'an',
      'and',
      'or',
      'but',
      'in',
      'on',
      'at',
      'to',
      'for',
      'of',
      'with',
      'by',
      'from',
      'as',
      'is',
      'was',
      'are',
      'were',
      'been',
      'be',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'will',
      'would',
      'should',
      'could',
      'may',
      'might',
      'can',
    ]);

    const words = text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !stopWords.has(w));

    // Return unique keywords
    return Array.from(new Set(words));
  }

  /**
   * Quick quality check (returns true if acceptable)
   */
  static isAcceptableQuality(output: string, task: Task, modelUsed: string): boolean {
    const assessment = this.validate(output, task, modelUsed);
    return assessment.score >= 0.7;
  }
}

