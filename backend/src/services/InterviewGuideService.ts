/**
 * InterviewGuideService
 *
 * Generates AI-powered interview scripts based on validation
 * personas and competitor gaps.
 */

import { AppDataSource } from '../config/database';
import { InterviewGuide, InterviewQuestion, InterviewQuestionCategory, InterviewGuideType, InterviewGuideStatus } from '../models/InterviewGuide';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { logger } from '../config/logger';

export class InterviewGuideService {
  private guideRepo = AppDataSource.getRepository(InterviewGuide);
  private deliverableRepo = AppDataSource.getRepository(Deliverable);

  /**
   * Generate an interview guide from project validation data.
   */
  async generateGuide(
    projectId: string,
    options?: { personaDeliverableId?: string; interviewType?: string },
  ): Promise<InterviewGuide> {
    const startTime = Date.now();

    // Load relevant deliverables
    const deliverables = await this.deliverableRepo
      .createQueryBuilder('d')
      .innerJoin(Task, 't', 't.id = d.taskId')
      .where('t.projectId = :projectId', { projectId })
      .andWhere('t.status = :status', { status: 'completed' })
      .andWhere('d.type IN (:...types)', {
        types: ['persona', 'competitor_analysis', 'web_research', 'research_synthesis'],
      })
      .getMany();

    // Extract persona data
    let personaContext = '';
    let personaTarget = '';
    if (options?.personaDeliverableId) {
      const persona = deliverables.find(d => d.id === options.personaDeliverableId);
      if (persona?.content?.data) {
        personaContext = JSON.stringify(persona.content.data);
        personaTarget = persona.title || 'Target User';
      }
    } else {
      const personas = deliverables.filter(d => d.type === 'persona');
      if (personas.length > 0) {
        personaContext = JSON.stringify(personas.map(p => ({ title: p.title, data: p.content?.data })));
        personaTarget = personas.map(p => p.title).join(', ');
      }
    }

    // Extract competitor gaps
    const competitorDeliverables = deliverables.filter(d => d.type === 'competitor_analysis');
    const competitorContext = competitorDeliverables.length > 0
      ? JSON.stringify(competitorDeliverables[0]?.content?.data)
      : '';

    // Extract market context
    const research = deliverables.find(d => d.type === 'research_synthesis' || d.type === 'web_research');
    const marketContext = research?.content?.data ? JSON.stringify(research.content.data) : '';

    // Load project for context
    const project = await AppDataSource.getRepository(Project).findOne({ where: { id: projectId } });

    // Build AI prompt
    const interviewType = options?.interviewType || 'user_interview';
    const prompt = this.buildPrompt(
      project?.name || 'Project',
      project?.description || '',
      personaContext,
      competitorContext,
      marketContext,
      interviewType,
    );

    // Generate questions via AI
    const questions = await this.generateQuestionsViaAI(prompt);

    // Calculate total duration
    const totalMinutes = questions.reduce((sum, q) => sum + (q.estimatedMinutes || 2), 0);

    // Persist
    const guide = this.guideRepo.create({
      projectId,
      personaDeliverableId: options?.personaDeliverableId || null,
      title: `Interview Guide: ${personaTarget || project?.name || 'Target Users'}`,
      description: `AI-generated ${interviewType.replace('_', ' ')} script with ${questions.length} questions`,
      personaTarget: personaTarget || null,
      questions,
      estimatedDurationMinutes: totalMinutes,
      interviewType: interviewType as InterviewGuideType,
      status: 'ready' as InterviewGuideStatus,
      generationMeta: {
        modelUsed: 'gemini',
        durationMs: Date.now() - startTime,
        creditsUsed: 3,
        contextUsed: [
          ...(personaContext ? ['persona'] : []),
          ...(competitorContext ? ['competitor_analysis'] : []),
          ...(marketContext ? ['market_research'] : []),
        ],
      },
    });

    await this.guideRepo.save(guide);
    logger.info('Interview guide generated', { guideId: guide.id, projectId, questionCount: questions.length });
    return guide;
  }

  async getGuide(guideId: string): Promise<InterviewGuide | null> {
    return this.guideRepo.findOne({ where: { id: guideId } });
  }

  async listGuides(projectId: string, filters?: { status?: string }): Promise<InterviewGuide[]> {
    const qb = this.guideRepo
      .createQueryBuilder('g')
      .where('g.projectId = :projectId', { projectId });

    if (filters?.status) {
      qb.andWhere('g.status = :status', { status: filters.status });
    }

    return qb.orderBy('g.createdAt', 'DESC').getMany();
  }

  private buildPrompt(
    projectName: string,
    projectDescription: string,
    personaContext: string,
    competitorContext: string,
    marketContext: string,
    interviewType: string,
  ): string {
    return `Generate a structured ${interviewType.replace('_', ' ')} guide for "${projectName}".

Project: ${projectDescription}

${personaContext ? `Persona Data:\n${personaContext}\n` : ''}
${competitorContext ? `Competitor Analysis:\n${competitorContext}\n` : ''}
${marketContext ? `Market Research:\n${marketContext}\n` : ''}

Generate 10-15 interview questions. For each question, provide:
- category: one of "problem_validation", "solution_fit", "competitor_awareness", "willingness_to_pay", "current_behavior"
- question: the main question
- followUpPrompts: 2-3 follow-up probes
- estimatedMinutes: time estimate (1-5)
- isRequired: true for essential questions, false for optional
- order: sequence number

Return a JSON array of question objects. Focus on open-ended questions that reveal genuine user needs.
Ensure all string values in function call arguments are properly JSON-escaped.`;
  }

  private async generateQuestionsViaAI(prompt: string): Promise<InterviewQuestion[]> {
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: `You generate structured interview guides as JSON arrays. Return only valid JSON.\n\n${prompt}` }] }],
        generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
      });

      let text = '';
      try { text = result.response.text(); } catch { text = '[]'; }
      const parsed = JSON.parse(text);
      const questions: InterviewQuestion[] = (Array.isArray(parsed) ? parsed : parsed.questions || []).map(
        (q: any, idx: number) => ({
          id: `q-${idx + 1}`,
          category: (q.category || 'problem_validation') as InterviewQuestionCategory,
          question: q.question || q.questionText || '',
          followUpPrompts: Array.isArray(q.followUpPrompts) ? q.followUpPrompts : [],
          estimatedMinutes: q.estimatedMinutes || 2,
          isRequired: q.isRequired !== false,
          order: q.order || q.orderIndex || idx + 1,
        }),
      );

      return questions.length > 0 ? questions : this.getFallbackQuestions();
    } catch (error) {
      logger.error('AI interview guide generation failed, using fallback', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return this.getFallbackQuestions();
    }
  }

  private getFallbackQuestions(): InterviewQuestion[] {
    return [
      { id: 'q-1', category: 'current_behavior' as const, question: 'Walk me through how you currently handle this problem.', followUpPrompts: ['How often does this come up?', 'What tools do you use today?'], estimatedMinutes: 3, isRequired: true, order: 1 },
      { id: 'q-2', category: 'problem_validation' as const, question: 'What is the biggest frustration you face with existing solutions?', followUpPrompts: ['Can you give me a specific example?', 'How does this impact your work?'], estimatedMinutes: 3, isRequired: true, order: 2 },
      { id: 'q-3', category: 'solution_fit' as const, question: 'If a solution could solve this problem, what would it look like?', followUpPrompts: ['What features would be most important?', 'What could you live without?'], estimatedMinutes: 3, isRequired: true, order: 3 },
      { id: 'q-4', category: 'competitor_awareness' as const, question: 'Have you tried any alternatives? What did you think?', followUpPrompts: ['What made you switch or stay?', 'What was missing?'], estimatedMinutes: 3, isRequired: true, order: 4 },
      { id: 'q-5', category: 'willingness_to_pay' as const, question: 'How much do you currently spend on solving this problem?', followUpPrompts: ['What would a fair price be?', 'Would you pay monthly or one-time?'], estimatedMinutes: 2, isRequired: true, order: 5 },
    ];
  }
}

export const interviewGuideService = new InterviewGuideService();
