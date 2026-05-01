import { logger } from '../config/logger';

/**
 * ContextBuilder — Structured context normalization for AI tools.
 *
 * Parses projectKnowledge and workflow context into typed, tool-specific
 * subsets so each tool receives only the relevant context it needs,
 * pre-formatted as structured data (not raw JSON dumps).
 */

// ─── Normalized Context Types ──────────────────────────────────────────

export interface NormalizedTargetAudience {
  demographics?: string;
  userPersonas?: string[];
  marketSize?: string;
  painPoints?: string[];
  needs?: string[];
}

export interface NormalizedGoals {
  primary?: string;
  secondary?: string[];
  successMetrics?: string[];
}

export interface NormalizedCompetitors {
  competitors?: string[];
  inspirations?: string[];
  differentiators?: string;
  competitorInsights?: string[]; // From prior competitor analysis tool
}

export interface NormalizedVisualIdentity {
  primaryColor?: string;
  accentColor?: string;
  style?: string;
  theme?: 'light' | 'dark';
  fontPreferences?: string[];
}

export interface NormalizedConstraints {
  budget?: string;
  timeline?: string;
  teamSize?: string;
  mustHaveFeatures?: string[];
}

export interface CompletedInsight {
  toolName: string;
  nodeId?: string;
  completedAt: string;
  summary: string;
  keyFindings: string[];
  recommendations: string[];
}

export interface NormalizedContext {
  projectName?: string;
  projectDescription?: string;
  industry?: string;
  projectType?: string;
  stage?: string;
  targetAudience: NormalizedTargetAudience;
  goals: NormalizedGoals;
  competitors: NormalizedCompetitors;
  visualIdentity: NormalizedVisualIdentity;
  constraints: NormalizedConstraints;
  completedInsights: CompletedInsight[];
  aiContext?: string;
}

// ─── Tool-Specific Context Shapes ──────────────────────────────────────

export interface InterviewToolContext {
  projectName?: string;
  industry?: string;
  targetAudience: NormalizedTargetAudience;
  goals: NormalizedGoals;
  competitors: NormalizedCompetitors;
  completedInsights: CompletedInsight[];
}

export interface LandingPageToolContext {
  projectName?: string;
  industry?: string;
  targetAudience: NormalizedTargetAudience;
  goals: NormalizedGoals;
  competitors: NormalizedCompetitors;
  visualIdentity: NormalizedVisualIdentity;
  completedInsights: CompletedInsight[];
  /** Pre-formatted design brief string for the prompt */
  designBrief: string;
}

export interface CompetitorAnalysisToolContext {
  projectName?: string;
  industry?: string;
  competitors: NormalizedCompetitors;
  goals: NormalizedGoals;
  targetAudience: NormalizedTargetAudience;
}

export interface GenericToolContext {
  projectName?: string;
  industry?: string;
  targetAudience: NormalizedTargetAudience;
  goals: NormalizedGoals;
  completedInsights: CompletedInsight[];
}

// ─── Tool context type map ─────────────────────────────────────────────

type ToolContextMap = {
  'conduct_ai_interview': InterviewToolContext;
  'create_landing_page': LandingPageToolContext;
  'analyze_competitors': CompetitorAnalysisToolContext;
  'create_comparison_matrix': CompetitorAnalysisToolContext;
};

// ─── Main ContextBuilder Class ─────────────────────────────────────────

export class ContextBuilder {

  /**
   * Parse raw project and workflow context into a fully normalized shape.
   */
  static normalize(raw: {
    project?: any;
    projectKnowledge?: any;
    workflowContext?: any;
  }): NormalizedContext {
    const project = raw.project || {};
    const pk = raw.projectKnowledge || {};

    const targetAudience = ContextBuilder.normalizeTargetAudience(
      project.targetAudience,
      pk.userInsights,
    );

    const goals = ContextBuilder.normalizeGoals(project.goals, pk.goals);

    const competitors = ContextBuilder.normalizeCompetitors(
      project.competitorsAndReferences,
      pk.constraints, // legacy: competitors sometimes stored here
    );

    const visualIdentity = ContextBuilder.normalizeVisualIdentity(
      project.designRequirements?.visualIdentity,
    );

    const constraints = ContextBuilder.normalizeConstraints(project.constraints);

    const completedInsights: CompletedInsight[] = pk.completedInsights || [];

    return {
      projectName: project.name || project.appName,
      projectDescription: project.description,
      industry: project.industry,
      projectType: project.projectType,
      stage: project.stage,
      targetAudience,
      goals,
      competitors,
      visualIdentity,
      constraints,
      completedInsights,
      aiContext: project.aiContext,
    };
  }

  /**
   * Return only the relevant context subset for a given tool, pre-formatted.
   */
  static forTool(
    toolName: string,
    raw: { project?: any; projectKnowledge?: any; workflowContext?: any },
  ): any {
    const ctx = ContextBuilder.normalize(raw);

    switch (toolName) {
      case 'conduct_ai_interview':
        return {
          projectName: ctx.projectName,
          industry: ctx.industry,
          targetAudience: ctx.targetAudience,
          goals: ctx.goals,
          competitors: ctx.competitors,
          completedInsights: ctx.completedInsights,
        } as InterviewToolContext;

      case 'create_landing_page':
        return {
          projectName: ctx.projectName,
          industry: ctx.industry,
          targetAudience: ctx.targetAudience,
          goals: ctx.goals,
          competitors: ctx.competitors,
          visualIdentity: ctx.visualIdentity,
          completedInsights: ctx.completedInsights,
          designBrief: ContextBuilder.buildDesignBrief(ctx),
        } as LandingPageToolContext;

      case 'analyze_competitors':
      case 'create_comparison_matrix':
        return {
          projectName: ctx.projectName,
          industry: ctx.industry,
          competitors: ctx.competitors,
          goals: ctx.goals,
          targetAudience: ctx.targetAudience,
        } as CompetitorAnalysisToolContext;

      case 'create_swot_analysis':
      case 'create_ai_survey':
      case 'visualize_data':
        return {
          projectName: ctx.projectName,
          industry: ctx.industry,
          targetAudience: ctx.targetAudience,
          goals: ctx.goals,
          completedInsights: ctx.completedInsights,
        } as GenericToolContext;

      default:
        return {
          projectName: ctx.projectName,
          industry: ctx.industry,
          targetAudience: ctx.targetAudience,
          goals: ctx.goals,
          completedInsights: ctx.completedInsights,
        } as GenericToolContext;
    }
  }

  /**
   * Async version of forTool that also loads persistent insights from DB.
   * Use this when you have a projectId and want cross-deliverable context.
   */
  static async forToolAsync(
    toolName: string,
    raw: { project?: any; projectKnowledge?: any; workflowContext?: any },
  ): Promise<any> {
    const result = ContextBuilder.forTool(toolName, raw);
    const projectId = raw.project?.id;
    if (projectId && result.completedInsights !== undefined) {
      await ContextBuilder.enrichWithPersistentInsights(result, projectId);
    }
    return result;
  }

  /**
   * Load persistent ProjectInsight records from DB and merge them into
   * the context's completedInsights array, avoiding duplicates.
   */
  static async enrichWithPersistentInsights(
    context: { completedInsights?: CompletedInsight[] },
    projectId: string,
  ): Promise<void> {
    try {
      const { ProjectInsight } = await import('../models/ProjectInsight');
      const { AppDataSource } = await import('../config/database');
      const insightRepo = AppDataSource.getRepository(ProjectInsight);
      const persistentInsights = await insightRepo.find({
        where: { projectId },
        order: { createdAt: 'DESC' },
        take: 20,
      });

      // Convert to CompletedInsight format and merge
      for (const pi of persistentInsights) {
        // Avoid duplicates with transient insights
        const isDuplicate = context.completedInsights?.some(
          (ci: any) => ci.toolName === pi.toolName && ci.summary === pi.summary
        );
        if (!isDuplicate) {
          context.completedInsights = context.completedInsights || [];
          context.completedInsights.push({
            toolName: pi.toolName,
            summary: pi.summary,
            keyFindings: pi.keyFindings,
            recommendations: pi.recommendations,
          } as CompletedInsight);
        }
      }
    } catch (err) {
      // Non-critical, continue without persistent insights
    }
  }

  /**
   * Extract key insights from a completed tool's output
   * and return a CompletedInsight object to append to projectKnowledge.
   */
  static extractInsightsFromToolOutput(
    toolName: string,
    toolOutput: any,
    nodeId?: string,
  ): CompletedInsight | null {
    try {
      if (!toolOutput) return null;

      let summary = '';
      let keyFindings: string[] = [];
      let recommendations: string[] = [];

      // Parse based on known tool output shapes
      const data = typeof toolOutput === 'string'
        ? ContextBuilder.tryParseJSON(toolOutput)
        : toolOutput;

      if (!data) return null;

      switch (toolName) {
        case 'analyze_competitors':
        case 'create_comparison_matrix': {
          summary = data.summary || data.executiveSummary || `Competitor analysis completed`;
          keyFindings = data.keyFindings || data.insights || [];
          recommendations = data.recommendations || [];
          // Extract competitor names
          if (data.competitors && Array.isArray(data.competitors)) {
            const names = data.competitors.map((c: any) => c.name || c.company).filter(Boolean);
            if (names.length > 0) {
              keyFindings.unshift(`Analyzed competitors: ${names.join(', ')}`);
            }
          }
          break;
        }
        case 'conduct_ai_interview': {
          summary = `Interviewed ${data.totalParticipants || data.interviews?.length || 0} participants`;
          keyFindings = data.aggregatedInsights || [];
          if (data.interviews && Array.isArray(data.interviews)) {
            for (const interview of data.interviews) {
              if (interview.keyInsights) keyFindings.push(...interview.keyInsights);
              if (interview.recommendations) recommendations.push(...interview.recommendations);
            }
          }
          // Deduplicate
          keyFindings = [...new Set(keyFindings)].slice(0, 10);
          recommendations = [...new Set(recommendations)].slice(0, 5);
          break;
        }
        case 'create_ai_survey': {
          summary = data.summary || `Survey completed with ${data.totalResponses || 0} responses`;
          keyFindings = data.keyFindings || data.insights || [];
          recommendations = data.recommendations || [];
          break;
        }
        case 'create_persona': {
          const personaName = data.name || data.persona?.name || 'Unknown';
          const personaOccupation = data.occupation || data.persona?.occupation || '';
          summary = `Persona created: ${personaName}${personaOccupation ? ` (${personaOccupation})` : ''}`;
          if (data.painPoints) {
            const points = Array.isArray(data.painPoints) ? data.painPoints : [data.painPoints];
            keyFindings.push(...points.map((p: any) => typeof p === 'string' ? p : (p.painPoint || p.text || String(p))));
          }
          if (data.goals) {
            const goals = Array.isArray(data.goals) ? data.goals : [data.goals];
            keyFindings.push(...goals.map((g: any) => typeof g === 'string' ? g : (g.goal || g.text || String(g))));
          }
          // Extract behavioral insights for downstream tools
          if (data.behaviors && Array.isArray(data.behaviors)) {
            const behaviorSummary = data.behaviors.map((b: any) =>
              typeof b === 'string' ? b : `${b.behavior} (${b.frequency || 'regularly'})`
            ).slice(0, 3);
            if (behaviorSummary.length > 0) {
              keyFindings.push(`Key behaviors: ${behaviorSummary.join('; ')}`);
            }
          }
          // Extract brand/tool preferences
          if (data.brands && Array.isArray(data.brands) && data.brands.length > 0) {
            keyFindings.push(`Brand preferences: ${data.brands.slice(0, 4).join(', ')}`);
          }
          if (data.tools && Array.isArray(data.tools) && data.tools.length > 0) {
            keyFindings.push(`Tools used: ${data.tools.slice(0, 4).join(', ')}`);
          }
          break;
        }
        case 'create_journey_map': {
          summary = data.title || 'Journey map completed';
          if (data.stages && Array.isArray(data.stages)) {
            keyFindings = data.stages
              .filter((s: any) => s.painPoints || s.insights)
              .map((s: any) => `${s.name}: ${s.painPoints || s.insights}`);
          }
          break;
        }
        case 'create_landing_page': {
          summary = 'Landing page generated';
          if (data.deployment?.success) {
            keyFindings.push(`Deployed to: ${data.deployment.url}`);
          }
          break;
        }
        default: {
          // Generic extraction
          summary = data.summary || data.title || `${toolName} completed`;
          keyFindings = data.keyFindings || data.insights || data.key_findings || [];
          recommendations = data.recommendations || [];
          if (typeof keyFindings === 'string') keyFindings = [keyFindings];
          if (typeof recommendations === 'string') recommendations = [recommendations];
          break;
        }
      }

      // Only return if we have meaningful content
      if (!summary && keyFindings.length === 0) return null;

      return {
        toolName,
        nodeId,
        completedAt: new Date().toISOString(),
        summary,
        keyFindings: keyFindings.slice(0, 10),
        recommendations: recommendations.slice(0, 5),
      };
    } catch (error) {
      logger.warn('⚠️ ContextBuilder: Failed to extract insights from tool output', {
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }

  /**
   * Format completed insights as a readable string for injection into prompts.
   */
  static formatInsightsForPrompt(insights: CompletedInsight[]): string {
    if (!insights || insights.length === 0) return '';

    const sections = insights.map((insight, idx) => {
      let section = `[Prior Result ${idx + 1}: ${insight.toolName}]\n`;
      section += `Summary: ${insight.summary}\n`;
      if (insight.keyFindings.length > 0) {
        section += `Key Findings:\n${insight.keyFindings.map(f => `  - ${f}`).join('\n')}\n`;
      }
      if (insight.recommendations.length > 0) {
        section += `Recommendations:\n${insight.recommendations.map(r => `  - ${r}`).join('\n')}\n`;
      }
      return section;
    });

    return `\n━━━━━━ INSIGHTS FROM PRIOR TOOLS ━━━━━━\n${sections.join('\n')}\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  }

  // ─── Private Helpers ───────────────────────────────────────────────

  private static normalizeTargetAudience(
    projectTA?: any,
    pkUserInsights?: any[],
  ): NormalizedTargetAudience {
    const result: NormalizedTargetAudience = {};

    if (projectTA) {
      result.demographics = projectTA.demographics;
      result.userPersonas = Array.isArray(projectTA.userPersonas) ? projectTA.userPersonas : undefined;
      result.marketSize = projectTA.marketSize;
    }

    // Extract pain points from pkUserInsights if available
    if (pkUserInsights && Array.isArray(pkUserInsights)) {
      const painPoints = pkUserInsights
        .filter((i: any) => i.category === 'PainPoint' || i.type === 'pain_point')
        .map((i: any) => i.content || i.description || String(i));
      if (painPoints.length > 0) result.painPoints = painPoints;

      const needs = pkUserInsights
        .filter((i: any) => i.category === 'Need' || i.type === 'need')
        .map((i: any) => i.content || i.description || String(i));
      if (needs.length > 0) result.needs = needs;
    }

    return result;
  }

  private static normalizeGoals(
    projectGoals?: any,
    pkGoals?: any[],
  ): NormalizedGoals {
    const result: NormalizedGoals = {};

    if (projectGoals) {
      result.primary = projectGoals.primary;
      result.secondary = Array.isArray(projectGoals.secondary) ? projectGoals.secondary : undefined;
      result.successMetrics = Array.isArray(projectGoals.successMetrics) ? projectGoals.successMetrics : undefined;
    }

    // Merge pk goals as secondary if project goals exist
    if (pkGoals && Array.isArray(pkGoals) && pkGoals.length > 0) {
      const pkGoalStrings = pkGoals
        .map((g: any) => g.content || g.description || String(g))
        .filter(Boolean);
      if (!result.secondary || result.secondary.length === 0) {
        result.secondary = pkGoalStrings;
      }
    }

    return result;
  }

  private static normalizeCompetitors(
    projectCompetitors?: any,
    pkConstraints?: any[],
  ): NormalizedCompetitors {
    const result: NormalizedCompetitors = {};

    if (projectCompetitors) {
      result.competitors = Array.isArray(projectCompetitors.competitors)
        ? projectCompetitors.competitors
        : undefined;
      result.inspirations = Array.isArray(projectCompetitors.inspirations)
        ? projectCompetitors.inspirations
        : undefined;
      result.differentiators = projectCompetitors.differentiators;
    }

    // Extract competitor info from pkConstraints (legacy location)
    if (pkConstraints && Array.isArray(pkConstraints)) {
      const competitorItems = pkConstraints
        .filter((c: any) => c.category === 'Competitor' || c.type === 'competitor')
        .map((c: any) => c.content || c.description || String(c));
      if (competitorItems.length > 0) {
        result.competitorInsights = competitorItems;
      }
    }

    return result;
  }

  private static normalizeVisualIdentity(visualIdentity?: any): NormalizedVisualIdentity {
    if (!visualIdentity) return {};
    return {
      primaryColor: visualIdentity.primaryColor,
      accentColor: visualIdentity.accentColor,
      style: visualIdentity.style,
      theme: visualIdentity.theme !== 'auto' ? visualIdentity.theme : undefined,
      fontPreferences: visualIdentity.fontPreferences,
    };
  }

  private static normalizeConstraints(projectConstraints?: any): NormalizedConstraints {
    if (!projectConstraints) return {};
    return {
      budget: projectConstraints.budget,
      timeline: projectConstraints.timeline,
      teamSize: projectConstraints.teamSize,
      mustHaveFeatures: Array.isArray(projectConstraints.mustHaveFeatures)
        ? projectConstraints.mustHaveFeatures
        : undefined,
    };
  }

  /**
   * Build a structured "Design Brief" string for landing page / design tools.
   */
  private static buildDesignBrief(ctx: NormalizedContext): string {
    const sections: string[] = [];

    sections.push(`PROJECT: ${ctx.projectName || 'Untitled Project'}`);
    if (ctx.industry) sections.push(`INDUSTRY: ${ctx.industry}`);

    // Target Audience
    if (ctx.targetAudience.demographics || ctx.targetAudience.userPersonas?.length) {
      let audienceSection = 'TARGET AUDIENCE:';
      if (ctx.targetAudience.demographics) audienceSection += `\n  Demographics: ${ctx.targetAudience.demographics}`;
      if (ctx.targetAudience.userPersonas?.length) audienceSection += `\n  Personas: ${ctx.targetAudience.userPersonas.join(', ')}`;
      if (ctx.targetAudience.painPoints?.length) audienceSection += `\n  Pain Points: ${ctx.targetAudience.painPoints.join('; ')}`;
      sections.push(audienceSection);
    }

    // Goals
    if (ctx.goals.primary) {
      let goalSection = `PRIMARY GOAL: ${ctx.goals.primary}`;
      if (ctx.goals.successMetrics?.length) goalSection += `\n  Success Metrics: ${ctx.goals.successMetrics.join(', ')}`;
      sections.push(goalSection);
    }

    // Competitors
    if (ctx.competitors.competitors?.length || ctx.competitors.differentiators) {
      let compSection = 'COMPETITIVE LANDSCAPE:';
      if (ctx.competitors.competitors?.length) compSection += `\n  Competitors: ${ctx.competitors.competitors.join(', ')}`;
      if (ctx.competitors.differentiators) compSection += `\n  Our Differentiator: ${ctx.competitors.differentiators}`;
      sections.push(compSection);
    }

    // Visual Identity
    if (ctx.visualIdentity.primaryColor || ctx.visualIdentity.style) {
      let vizSection = 'VISUAL IDENTITY:';
      if (ctx.visualIdentity.primaryColor) vizSection += `\n  Primary Color: ${ctx.visualIdentity.primaryColor}`;
      if (ctx.visualIdentity.accentColor) vizSection += `\n  Accent Color: ${ctx.visualIdentity.accentColor}`;
      if (ctx.visualIdentity.style) vizSection += `\n  Style: ${ctx.visualIdentity.style}`;
      sections.push(vizSection);
    }

    // Prior tool insights (e.g., competitor analysis, interviews)
    const relevantInsights = ctx.completedInsights.filter(i =>
      ['analyze_competitors', 'conduct_ai_interview', 'create_persona', 'create_ai_survey'].includes(i.toolName)
    );
    if (relevantInsights.length > 0) {
      let insightSection = 'INSIGHTS FROM PRIOR RESEARCH:';
      for (const insight of relevantInsights) {
        insightSection += `\n  [${insight.toolName}] ${insight.summary}`;
        for (const finding of insight.keyFindings.slice(0, 3)) {
          insightSection += `\n    - ${finding}`;
        }
      }
      sections.push(insightSection);
    }

    return sections.join('\n\n');
  }

  private static tryParseJSON(str: string): any | null {
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }
}
