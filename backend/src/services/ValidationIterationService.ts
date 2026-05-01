/**
 * ValidationIterationService
 *
 * Manages re-validation iterations for a project.
 * Each iteration stores a snapshot of the idea, its deliverables,
 * and a summary for comparison against previous iterations.
 */

import { AppDataSource } from '../config/database';
import { ValidationIteration } from '../models/ValidationIteration';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { logger } from '../config/logger';

export class ValidationIterationService {
  private iterationRepo = AppDataSource.getRepository(ValidationIteration);
  private deliverableRepo = AppDataSource.getRepository(Deliverable);

  /**
   * Create a new iteration record.
   */
  async createIteration(projectId: string, ideaDescription: string): Promise<ValidationIteration> {
    // Calculate next iteration number
    const latest = await this.iterationRepo
      .createQueryBuilder('v')
      .where('v.projectId = :projectId', { projectId })
      .orderBy('v.iterationNumber', 'DESC')
      .getOne();

    const iterationNumber = (latest?.iterationNumber || 0) + 1;

    const iteration = this.iterationRepo.create({
      projectId,
      iterationNumber,
      ideaDescription,
      status: 'running',
    });
    await this.iterationRepo.save(iteration);

    logger.info('Validation iteration created', { projectId, iterationNumber });
    return iteration;
  }

  /**
   * Complete an iteration with deliverable and task references.
   */
  async completeIteration(
    iterationId: string,
    deliverableIds: string[],
    taskIds: string[],
  ): Promise<void> {
    const iteration = await this.iterationRepo.findOne({ where: { id: iterationId } });
    if (!iteration) return;

    iteration.deliverableIds = deliverableIds;
    iteration.taskIds = taskIds;
    iteration.status = 'completed';
    iteration.completedAt = new Date();

    // Generate summary from deliverables
    const summary = await this.buildSummary(deliverableIds, iteration);
    iteration.summary = summary;

    await this.iterationRepo.save(iteration);
    logger.info('Validation iteration completed', {
      iterationId,
      iterationNumber: iteration.iterationNumber,
    });
  }

  /**
   * Mark an iteration as failed.
   */
  async failIteration(iterationId: string, reason: string): Promise<void> {
    await this.iterationRepo.update(iterationId, {
      status: 'failed' as any,
      summary: { error: reason } as any,
    });
    logger.warn('Validation iteration failed', { iterationId, reason });
  }

  /**
   * Get all iterations for a project.
   */
  async getIterations(projectId: string): Promise<ValidationIteration[]> {
    return this.iterationRepo.find({
      where: { projectId },
      order: { iterationNumber: 'ASC' },
    });
  }

  /**
   * Ensure a retroactive iteration 1 exists for comparison purposes.
   */
  async ensureInitialIteration(projectId: string, ideaDescription: string): Promise<void> {
    const existing = await this.iterationRepo.findOne({
      where: { projectId, iterationNumber: 1 },
    });
    if (existing) return;

    // Get completed deliverables for this project
    const deliverables = await this.deliverableRepo
      .createQueryBuilder('d')
      .innerJoin(Task, 't', 't.id = d.taskId')
      .where('t.projectId = :projectId', { projectId })
      .andWhere('t.status = :status', { status: 'completed' })
      .select('d.id')
      .getMany();

    const tasks = await AppDataSource.getRepository(Task).find({
      where: { project: { id: projectId }, status: 'completed' as any },
      select: ['id'],
    });

    const iteration = this.iterationRepo.create({
      projectId,
      iterationNumber: 1,
      ideaDescription,
      status: 'completed',
      deliverableIds: deliverables.map(d => d.id),
      taskIds: tasks.map(t => t.id),
      completedAt: new Date(),
    });

    const summary = await this.buildSummary(
      deliverables.map(d => d.id),
      iteration,
    );
    iteration.summary = summary;

    await this.iterationRepo.save(iteration);
    logger.info('Retroactive iteration 1 created', { projectId });
  }

  /**
   * Compare two iterations.
   */
  async compareIterations(
    projectId: string,
    iterationA: number,
    iterationB: number,
  ): Promise<any> {
    const [a, b] = await Promise.all([
      this.iterationRepo.findOne({
        where: { projectId, iterationNumber: iterationA },
      }),
      this.iterationRepo.findOne({
        where: { projectId, iterationNumber: iterationB },
      }),
    ]);

    if (!a || !b) {
      throw new Error('One or both iterations not found');
    }
    if (a.status !== 'completed' || b.status !== 'completed') {
      throw new Error('Both iterations must be completed');
    }

    // Load deliverables for both
    const [delivsA, delivsB] = await Promise.all([
      this.loadDeliverables(a.deliverableIds),
      this.loadDeliverables(b.deliverableIds),
    ]);

    // Build structured comparison
    const comparison = {
      iterationA: { number: a.iterationNumber, idea: a.ideaDescription, summary: a.summary },
      iterationB: { number: b.iterationNumber, idea: b.ideaDescription, summary: b.summary },
      sections: this.buildComparison(delivsA, delivsB, a, b),
    };

    return comparison;
  }

  /**
   * Build summary from deliverable data.
   */
  private async buildSummary(deliverableIds: string[], iteration: ValidationIteration): Promise<any> {
    if (!deliverableIds.length) {
      return { competitorsFoundCount: 0, positioning: iteration.ideaDescription };
    }

    const deliverables = await this.loadDeliverables(deliverableIds);

    const competitors = deliverables.filter(d => d.type === 'competitor_analysis');
    const research = deliverables.find(d => d.type === 'research_synthesis');
    const personas = deliverables.filter(d => d.type === 'persona');

    let competitorsFoundCount = 0;
    if (competitors.length > 0 && competitors[0]?.content?.data) {
      const data = competitors[0].content.data;
      competitorsFoundCount = Array.isArray(data.competitors)
        ? data.competitors.length
        : Array.isArray(data) ? data.length : 1;
    }

    const positioning = research?.content?.data?.positioning
      || research?.content?.data?.valueProposition
      || iteration.ideaDescription;

    // Check previous iteration for comparison
    let comparisonToPrevious: string | null = null;
    if (iteration.iterationNumber > 1) {
      const prev = await this.iterationRepo.findOne({
        where: { projectId: iteration.projectId, iterationNumber: iteration.iterationNumber - 1 },
      });
      if (prev?.summary) {
        const prevCount = prev.summary.competitorsFoundCount || 0;
        const delta = competitorsFoundCount - prevCount;
        comparisonToPrevious = delta > 0
          ? `Found ${delta} more competitor(s) than previous iteration`
          : delta < 0
          ? `${Math.abs(delta)} fewer competitor(s) identified`
          : 'Similar competitive landscape';
      }
    }

    return {
      competitorsFoundCount,
      personaCount: personas.length,
      positioning,
      comparisonToPrevious,
    };
  }

  /**
   * Load deliverables by IDs.
   */
  private async loadDeliverables(ids: string[]): Promise<Deliverable[]> {
    if (!ids.length) return [];
    return this.deliverableRepo
      .createQueryBuilder('d')
      .where('d.id IN (:...ids)', { ids })
      .getMany();
  }

  /**
   * Build structured comparison sections.
   */
  private buildComparison(
    delivsA: Deliverable[],
    delivsB: Deliverable[],
    iterA: ValidationIteration,
    iterB: ValidationIteration,
  ): any[] {
    const sections: any[] = [];

    // Competitors comparison
    const compA = delivsA.find(d => d.type === 'competitor_analysis');
    const compB = delivsB.find(d => d.type === 'competitor_analysis');
    if (compA || compB) {
      const namesA = this.extractCompetitorNames(compA);
      const namesB = this.extractCompetitorNames(compB);
      sections.push({
        type: 'competitors',
        label: 'Competitors',
        added: namesB.filter(n => !namesA.includes(n)),
        removed: namesA.filter(n => !namesB.includes(n)),
        unchanged: namesA.filter(n => namesB.includes(n)),
      });
    }

    // Market size comparison
    const researchA = delivsA.find(d => d.type === 'web_research');
    const researchB = delivsB.find(d => d.type === 'web_research');
    if (researchA || researchB) {
      sections.push({
        type: 'market_size',
        label: 'Market Size',
        previous: researchA?.content?.data?.marketSize || null,
        current: researchB?.content?.data?.marketSize || null,
      });
    }

    // Personas comparison
    const personasA = delivsA.filter(d => d.type === 'persona');
    const personasB = delivsB.filter(d => d.type === 'persona');
    sections.push({
      type: 'personas',
      label: 'User Personas',
      previousCount: personasA.length,
      currentCount: personasB.length,
      previous: personasA.map(p => p.title),
      current: personasB.map(p => p.title),
    });

    // Positioning comparison
    const synthA = delivsA.find(d => d.type === 'research_synthesis');
    const synthB = delivsB.find(d => d.type === 'research_synthesis');
    sections.push({
      type: 'positioning',
      label: 'Positioning',
      previous: iterA.summary?.positioning || iterA.ideaDescription,
      current: iterB.summary?.positioning || iterB.ideaDescription,
    });

    return sections;
  }

  private extractCompetitorNames(deliverable: Deliverable | undefined): string[] {
    if (!deliverable?.content?.data) return [];
    const data = deliverable.content.data;
    if (Array.isArray(data.competitors)) {
      return data.competitors.map((c: any) => c.name || c.companyName || String(c));
    }
    if (Array.isArray(data)) {
      return data.map((c: any) => c.name || c.companyName || String(c));
    }
    return [];
  }
}

export const validationIterationService = new ValidationIterationService();
