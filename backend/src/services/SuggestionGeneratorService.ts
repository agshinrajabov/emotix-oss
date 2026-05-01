import { AppDataSource } from '../config/database';
import { UserAgentChat } from '../models/UserAgentChat';
import { Project } from '../models/Project';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { logger } from '../config/logger';

interface DynamicSuggestion {
  title: string;
  description: string;
  intent: string;
  rationale: string;
}

interface DeliverableSummary {
  cardType: string;
  agentName: string;
  keyFindings: string;
}

/**
 * Generates AI-driven dynamic follow-up suggestions after each deliverable.
 * Replaces the hardcoded suggestion system in ValidationScoringService.
 */
export class SuggestionGeneratorService {
  /**
   * Generate 2-4 contextual suggestions based on all session deliverables.
   * Emits via WebSocket — fire-and-forget from SessionService.
   */
  static async generateSuggestions(sessionId: string, workspaceId: string): Promise<void> {
    try {
      const chatRepo = AppDataSource.getRepository(UserAgentChat);

      // Fetch all deliverables in session (agent messages with card data)
      const deliverables = await chatRepo.find({
        where: { projectId: sessionId, senderType: 'agent' },
        relations: ['agent'],
        order: { timestamp: 'ASC' },
      });

      const cardDeliverables = deliverables.filter(d => d.cardType && d.cardData);
      if (cardDeliverables.length === 0) return;

      // Get idea description from project or first user message
      const ideaDescription = await this.getIdeaDescription(sessionId);

      // Build compact summaries
      const summaries: DeliverableSummary[] = cardDeliverables.map(d => ({
        cardType: d.cardType!,
        agentName: d.agent?.name ?? 'Agent',
        keyFindings: this.summarizeDeliverable(d.cardType!, d.cardData as Record<string, any>),
      }));

      const coveredTypes = [...new Set(summaries.map(s => s.cardType))];
      const sessionStage = this.inferStage(coveredTypes);

      // Generate suggestions via AI
      let suggestions = await this.callAI(ideaDescription, summaries, coveredTypes, sessionStage);

      // Validate — ensure 2-4 suggestions
      if (!suggestions || suggestions.length < 2) {
        logger.warn('AI suggestions insufficient, using fallback', { sessionId, count: suggestions?.length });
        suggestions = this.getFallbackSuggestions(coveredTypes, ideaDescription);
      }
      if (suggestions.length > 4) {
        suggestions = suggestions.slice(0, 4);
      }

      // Emit via WebSocket — use existing 'session:suggestions' event format
      // Frontend expects: { id, text, rationale, category? }
      const formattedSuggestions = suggestions.map((s, idx) => ({
        id: `dyn-${Date.now()}-${idx}`,
        text: s.title,
        rationale: s.rationale || s.description,
        category: s.intent,
      }));

      emitToWorkspace(workspaceId, 'session:suggestions', {
        sessionId,
        suggestions: formattedSuggestions,
        roundNumber: 1,
      });

      // 067 fix: Persist suggestions to agent_summary card for page refresh survival
      try {
        const agentSummary = await chatRepo.findOne({
          where: { projectId: sessionId, cardType: 'agent_summary' as any },
          order: { timestamp: 'DESC' },
        });
        if (agentSummary && agentSummary.cardData) {
          const cd = agentSummary.cardData as Record<string, any>;
          cd.suggestions = formattedSuggestions;
          agentSummary.cardData = cd as any;
          await chatRepo.save(agentSummary);
          logger.info('Persisted suggestions to agent_summary card', { sessionId, count: formattedSuggestions.length });
        }
      } catch (persistErr) {
        logger.warn('Failed to persist suggestions to agent_summary', {
          sessionId, error: persistErr instanceof Error ? persistErr.message : String(persistErr),
        });
      }

      logger.info('Dynamic suggestions emitted', {
        sessionId,
        suggestionCount: suggestions.length,
        titles: suggestions.map(s => s.title),
      });
    } catch (error) {
      logger.error('Failed to generate dynamic suggestions', {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
      // Emit fallback suggestions on error
      try {
        const fallback = this.getFallbackSuggestions([], '');
        const formatted = fallback.map((s, idx) => ({
          id: `fallback-${Date.now()}-${idx}`,
          text: s.title,
          rationale: s.rationale,
          category: s.intent,
        }));
        emitToWorkspace(workspaceId, 'session:suggestions', {
          sessionId,
          suggestions: formatted,
          roundNumber: 1,
        });
      } catch { /* silently fail — suggestions are non-critical */ }
    }
  }

  private static async getIdeaDescription(sessionId: string): Promise<string> {
    try {
      const projectRepo = AppDataSource.getRepository(Project);
      const project = await projectRepo.findOne({ where: { id: sessionId } });
      if (project?.name && project.name.length > 10) return project.name;

      // Fall back to first user message
      const chatRepo = AppDataSource.getRepository(UserAgentChat);
      const firstMsg = await chatRepo.findOne({
        where: { projectId: sessionId, senderType: 'user' },
        order: { timestamp: 'ASC' },
      });
      return firstMsg?.content ?? 'startup idea';
    } catch {
      return 'startup idea';
    }
  }

  /**
   * Extract key findings from a deliverable's cardData into a compact string.
   */
  private static summarizeDeliverable(cardType: string, cardData: Record<string, any>): string {
    try {
      switch (cardType) {
        case 'market_validation': {
          const scores = cardData.scores;
          const overall = cardData.overallScore ?? 'N/A';
          const demand = scores?.demandStrength?.score ?? '?';
          const competition = scores?.competitionDensity?.score ?? '?';
          const evidenceCount = cardData.evidenceStats?.totalResults ?? cardData.evidence?.length ?? 0;
          return `Overall: ${overall}/10. Demand: ${demand}/10. Competition: ${competition}/10. ${evidenceCount} search results.`;
        }
        case 'persona_profile': {
          const personas = Array.isArray(cardData.personas) ? cardData.personas : [];
          const names = personas.map((p: any) => p.name ?? 'Unknown').join(', ');
          const topPain = personas[0]?.painPoints?.[0] ?? personas[0]?.topPain ?? '';
          return `${personas.length} personas: ${names}. Top pain: ${topPain}`.slice(0, 200);
        }
        case 'competitor_landscape': {
          const competitors = Array.isArray(cardData.competitors) ? cardData.competitors : [];
          const names = competitors.slice(0, 5).map((c: any) => c.name ?? c.company ?? 'Unknown').join(', ');
          return `${competitors.length} competitors found: ${names}`.slice(0, 200);
        }
        case 'pricing_strategy':
        case 'monetization_analysis': {
          const model = cardData.revenueModel ?? cardData.model ?? 'Unknown';
          const tiers = Array.isArray(cardData.pricingTiers) ? cardData.pricingTiers.length : 0;
          return `Revenue model: ${model}. ${tiers} pricing tiers defined.`;
        }
        case 'wireframe': {
          const screens = Array.isArray(cardData.screens) ? cardData.screens : [];
          const names = screens.map((s: any) => s.name ?? s.title ?? 'Screen').join(', ');
          return `${screens.length} screens: ${names}`.slice(0, 200);
        }
        case 'journey_map': {
          const stages = Array.isArray(cardData.stages) ? cardData.stages : [];
          return `${stages.length}-stage journey map defined.`;
        }
        case 'strategy_insight': {
          const points = Array.isArray(cardData.points) ? cardData.points : [];
          const topPoint = points[0]?.title ?? points[0]?.text ?? cardData.summary ?? '';
          return `Strategy: ${topPoint}`.slice(0, 200);
        }
        default:
          return (cardData.summary ?? 'Delivered').toString().slice(0, 200);
      }
    } catch {
      return 'Delivered';
    }
  }

  private static inferStage(coveredTypes: string[]): string {
    if (coveredTypes.length === 0) return 'explore';
    const hasResearch = coveredTypes.some(t =>
      ['market_validation', 'persona_profile', 'competitor_landscape'].includes(t)
    );
    const hasDesign = coveredTypes.some(t =>
      ['wireframe', 'journey_map', 'architecture_diagram'].includes(t)
    );
    if (hasDesign) return 'plan';
    if (hasResearch && coveredTypes.length >= 3) return 'compare';
    return 'analyze';
  }

  private static async callAI(
    ideaDescription: string,
    summaries: DeliverableSummary[],
    coveredTypes: string[],
    sessionStage: string,
  ): Promise<DynamicSuggestion[]> {
    const deliverableSummaryText = summaries
      .map(s => `- [${s.cardType}] by ${s.agentName}: ${s.keyFindings}`)
      .join('\n');

    const prompt = `You are a market research advisor. Based on the deliverables already produced for this startup idea, suggest 2-4 logical next steps.

IDEA: "${ideaDescription.slice(0, 300)}"

DELIVERABLES ALREADY PRODUCED:
${deliverableSummaryText}

TYPES ALREADY COVERED: ${coveredTypes.join(', ')}
CURRENT STAGE: ${sessionStage}

RULES:
- Suggest 2-4 next steps. Return a JSON array of objects with: title, description, intent, rationale.
- "title": Short actionable question or command (e.g., "Who are the target users?", "Analyze competitor gaps"). Max 40 chars. NO colons, NO explanations — just the action.
- "description": 1-2 sentences explaining WHY this matters now. MUST reference specific numbers, names, or scores from the deliverables above.
- "intent": MUST be one of these EXACT values (no other values allowed): persona_profile, competitor_landscape, wireframe, pricing_strategy, journey_map, gtm_strategy, architecture_diagram, monetization_analysis, strategy_insight, market_data, comparison_matrix, business_model_canvas, swot_analysis, data_chart.
- "rationale": Internal reasoning (not shown to user).
- Do NOT suggest types already covered: ${coveredTypes.join(', ')}.
- Progress naturally: explore → analyze → compare → plan.
- Each description MUST contain at least one specific number, name, or score from the deliverables.

Ensure all string values are properly JSON-escaped. Return ONLY a JSON array, no markdown fences.`;

    const response = await UnifiedAIService.complete({
      taskTitle: 'Dynamic Suggestion Generation',
      taskDescription: 'Generate follow-up suggestions for session',
      userPrompt: prompt,
      systemPrompt: 'You are a concise market research advisor. Return ONLY valid JSON array. No explanation.',
      temperature: 0.7,
      maxTokens: 800,
    });

    try {
      const text = (response.content ?? '').trim();
      // Strip markdown fences if present
      const cleaned = text.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!Array.isArray(parsed)) return [];
      const VALID_INTENTS = new Set([
        'persona_profile', 'competitor_landscape', 'wireframe', 'pricing_strategy',
        'journey_map', 'gtm_strategy', 'architecture_diagram', 'monetization_analysis',
        'strategy_insight', 'market_data', 'comparison_matrix', 'business_model_canvas',
        'swot_analysis', 'data_chart', 'flowchart', 'erd_diagram', 'landing_page_copy',
      ]);
      // Map common AI-generated invalid intents to valid ones
      const INTENT_ALIASES: Record<string, string> = {
        'prototype': 'wireframe', 'mockup': 'wireframe', 'ui_design': 'wireframe',
        'tactical': 'strategy_insight', 'strategy': 'strategy_insight',
        'pricing': 'pricing_strategy', 'monetization': 'monetization_analysis',
        'persona': 'persona_profile', 'personas': 'persona_profile',
        'competitor': 'competitor_landscape', 'competitors': 'competitor_landscape',
        'journey': 'journey_map', 'user_journey': 'journey_map',
        'gtm': 'gtm_strategy', 'go_to_market': 'gtm_strategy',
        'architecture': 'architecture_diagram', 'tech_stack': 'architecture_diagram',
        'swot': 'swot_analysis', 'bmc': 'business_model_canvas',
        'landing_page': 'landing_page_copy', 'market': 'market_data',
      };
      return parsed.filter((s: any) =>
        s.title && typeof s.title === 'string' &&
        s.description && typeof s.description === 'string'
      ).map((s: any) => {
        let intent = (s.intent ?? 'strategy_insight').toLowerCase().trim();
        if (!VALID_INTENTS.has(intent)) {
          intent = INTENT_ALIASES[intent] ?? 'strategy_insight';
        }
        return {
          title: s.title.slice(0, 50),
          description: s.description.slice(0, 200),
          intent,
          rationale: s.rationale ?? '',
        };
      });
    } catch (parseError) {
      logger.warn('Failed to parse AI suggestions JSON', {
        error: parseError instanceof Error ? parseError.message : String(parseError),
      });
      return [];
    }
  }

  /**
   * Fallback suggestions when AI generation fails.
   */
  private static getFallbackSuggestions(coveredTypes: string[], ideaDescription: string): DynamicSuggestion[] {
    const suggestions: DynamicSuggestion[] = [];
    const idea = ideaDescription.slice(0, 50) || 'your idea';

    if (!coveredTypes.includes('competitor_landscape')) {
      suggestions.push({
        title: 'Map your competitive landscape',
        description: `Discover who else operates in the ${idea} space and where the gaps are.`,
        intent: 'competitor_landscape',
        rationale: 'Competitor analysis not yet done',
      });
    }
    if (!coveredTypes.includes('persona_profile')) {
      suggestions.push({
        title: 'Profile your target audience',
        description: `Build evidence-based personas to understand who would pay for ${idea}.`,
        intent: 'persona_profile',
        rationale: 'Personas not yet created',
      });
    }
    if (!coveredTypes.includes('market_data')) {
      suggestions.push({
        title: 'Research market size and trends',
        description: `Find TAM/SAM/SOM data and growth trends for the ${idea} market.`,
        intent: 'market_data',
        rationale: 'Market sizing not yet done',
      });
    }
    if (!coveredTypes.includes('pricing_strategy')) {
      suggestions.push({
        title: 'Benchmark pricing in your market',
        description: `Analyze how competitors price similar solutions to ${idea}.`,
        intent: 'pricing_strategy',
        rationale: 'Pricing benchmarks not yet gathered',
      });
    }

    return suggestions.slice(0, 3);
  }
}
