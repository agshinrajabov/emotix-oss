/**
 * PitchDeckContextMapper
 *
 * Extracts structured pitch deck arguments from a project's
 * completed validation deliverables. Direct JSON extraction first,
 * AI fallback for fields that require interpretation.
 */

import { AppDataSource } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { LandingPageAnalytics } from '../models/LandingPageAnalytics';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { logger } from '../config/logger';

export interface PitchDeckArgs {
  companyName: string;
  tagline?: string;
  problem?: string;
  solution?: string;
  marketSize?: { tam: string; sam: string; som: string };
  businessModel?: string[];
  traction?: string[];
  primaryColor?: string;
  topic?: string;
  _workflowContext?: {
    projectId?: string;
    projectName?: string;
  };
}

export interface PitchDeckContextResult {
  args: PitchDeckArgs;
  estimatedFields: string[];
  contextUsed: {
    hasMarketSize: boolean;
    hasCompetitors: boolean;
    hasPersonas: boolean;
    hasTraction: boolean;
    hasBusinessModel: boolean;
  };
}

export class PitchDeckContextMapper {
  private deliverableRepo = AppDataSource.getRepository(Deliverable);
  private projectRepo = AppDataSource.getRepository(Project);
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);
  private analyticsRepo = AppDataSource.getRepository(LandingPageAnalytics);

  /**
   * Extract pitch deck arguments from a project's validation deliverables.
   */
  async extractPitchDeckArgs(projectId: string): Promise<PitchDeckContextResult> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      throw new Error('Project not found');
    }

    // Load all deliverables for this project via tasks
    const deliverables = await this.deliverableRepo
      .createQueryBuilder('d')
      .innerJoin(Task, 't', 't.id = d.taskId')
      .where('t.projectId = :projectId', { projectId })
      .andWhere('t.status = :status', { status: 'completed' })
      .getMany();

    const estimatedFields: string[] = [];
    const args: PitchDeckArgs = {
      companyName: project.name,
      _workflowContext: { projectId, projectName: project.name },
    };

    // Extract tagline from research synthesis
    const synthesis = deliverables.find(d => d.type === 'research_synthesis');
    if (synthesis?.content?.data) {
      const data = synthesis.content.data;
      args.tagline = this.extractField(data, ['tagline', 'valueProposition', 'value_proposition', 'oneLiner']);
      args.problem = this.extractField(data, ['problem', 'painPoint', 'topPainPoint', 'keyProblem']);
    }
    if (!args.tagline) estimatedFields.push('tagline');
    if (!args.problem) estimatedFields.push('problem');

    // Solution from project description
    args.solution = project.description || undefined;
    if (!args.solution) estimatedFields.push('solution');

    // Market size from web research
    const webResearch = deliverables.find(d => d.type === 'web_research');
    if (webResearch?.content?.data) {
      const data = webResearch.content.data;
      const tam = this.extractField(data, ['tam', 'totalAddressableMarket', 'TAM']);
      const sam = this.extractField(data, ['sam', 'serviceableAddressableMarket', 'SAM']);
      const som = this.extractField(data, ['som', 'serviceableObtainableMarket', 'SOM']);
      if (tam || sam || som) {
        args.marketSize = {
          tam: tam || 'Not available',
          sam: sam || 'Not available',
          som: som || 'Not available',
        };
      }
    }
    if (!args.marketSize) estimatedFields.push('marketSize');

    // Business model from BMC or research
    const bmc = deliverables.find(d => d.type === 'business_model_canvas');
    if (bmc?.content?.data) {
      const data = bmc.content.data;
      const revenue = this.extractField(data, ['revenueStreams', 'revenue_streams', 'monetization']);
      if (revenue) {
        args.businessModel = Array.isArray(revenue) ? revenue : [revenue];
      }
    }
    if (!args.businessModel) estimatedFields.push('businessModel');

    // Traction from landing page analytics
    const deployment = await this.deploymentRepo.findOne({
      where: { projectId, analyticsEnabled: true },
    });
    if (deployment && deployment.totalLifetimeVisitors > 0) {
      const tractionPoints: string[] = [];
      tractionPoints.push(`${deployment.totalLifetimeVisitors} landing page visitors`);
      if (deployment.totalLifetimeSignups > 0) {
        tractionPoints.push(`${deployment.totalLifetimeSignups} signups`);
        const rate = ((deployment.totalLifetimeSignups / deployment.totalLifetimeVisitors) * 100).toFixed(1);
        tractionPoints.push(`${rate}% conversion rate`);
      }
      args.traction = tractionPoints;
    }
    if (!args.traction) estimatedFields.push('traction');

    // Primary color from design requirements
    if (project.designRequirements?.visualIdentity?.primaryColor) {
      args.primaryColor = project.designRequirements.visualIdentity.primaryColor;
    }

    // Topic fallback
    args.topic = `${project.name} - Investor Pitch Deck`;

    // Context used report
    const hasCompetitors = deliverables.some(d => d.type === 'competitor_analysis');
    const hasPersonas = deliverables.some(d => d.type === 'persona');

    const contextUsed = {
      hasMarketSize: !!args.marketSize,
      hasCompetitors,
      hasPersonas,
      hasTraction: !!args.traction,
      hasBusinessModel: !!args.businessModel,
    };

    logger.info('Pitch deck context extracted', {
      projectId,
      estimatedFields,
      contextUsed,
    });

    return { args, estimatedFields, contextUsed };
  }

  /**
   * Try to extract a field by multiple possible keys from a data object.
   */
  private extractField(data: any, keys: string[]): string | null {
    if (!data || typeof data !== 'object') return null;

    for (const key of keys) {
      if (data[key] !== undefined && data[key] !== null) {
        return typeof data[key] === 'string' ? data[key] : JSON.stringify(data[key]);
      }
    }

    // Try nested search (one level deep)
    for (const val of Object.values(data)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        for (const key of keys) {
          if ((val as any)[key] !== undefined && (val as any)[key] !== null) {
            const v = (val as any)[key];
            return typeof v === 'string' ? v : JSON.stringify(v);
          }
        }
      }
    }

    return null;
  }
}

export const pitchDeckContextMapper = new PitchDeckContextMapper();
