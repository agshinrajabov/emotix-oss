/**
 * Prompt Builder Service
 *
 * Composes system prompts from registered templates and contextual data.
 * Each prompt section is a discrete, testable unit assembled based on
 * the agent's assignment.
 *
 * Two modes:
 * 1. buildSystemPrompt() — full standalone prompt (for future use)
 * 2. buildPromptSuffix() — builds the card-type-specific sections injected
 *    into the existing SessionService prompt structure (current integration)
 */
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { CARD_TYPE_PROMPT_TEMPLATES } from '../config/deliverable-registry';
import { PromptContext, PromptSection } from '../types/deliverable.types';
import { logger } from '../config/logger';

export class PromptBuilder {

  /**
   * Build the prompt suffix for assigned card types.
   * This replaces the raw CARD_TYPE_PROMPT_TEMPLATES concatenation in
   * IntentClassifierService.buildDispatchPlan().
   *
   * Returns only the card-type-specific instructions — NOT the full system prompt.
   */
  static buildPromptSuffix(cardTypes: string[]): string {
    const parts: string[] = [];

    for (const typeId of cardTypes) {
      // Registry-first, fallback to legacy
      const template = cardTypeRegistry.getPromptTemplate(typeId) || CARD_TYPE_PROMPT_TEMPLATES[typeId];
      if (template) {
        parts.push(template);
      }
    }

    return parts.join('\n\n');
  }

  /**
   * Build deduplication instructions from prior agent context.
   * Returns empty string if no dedup needed.
   */
  static buildDeduplicationSection(
    contextBundle: any,
    agentRole: string,
  ): string {
    if (!contextBundle) return '';

    const dedupParts: string[] = [];
    const normalizedRole = agentRole.trim().toLowerCase().replace(/\s+/g, '_');

    if (contextBundle.personas && contextBundle.personas.length > 0) {
      const personaNames = contextBundle.personas
        .map((p: any) => `${p.name} (${p.role}, ${p.age})`)
        .join(', ');
      dedupParts.push(
        `CRITICAL — PERSONAS ALREADY CREATED: The following user personas were created by a prior agent: ${personaNames}. You MUST reference these personas by name in your output. Do NOT create new personas or duplicate persona cards.`
      );
    }

    const isCompetitorResearcher = ['product_manager', 'product_owner', 'competitive_strategist'].includes(normalizedRole);
    if (contextBundle.competitors && contextBundle.competitors.length > 0 && !isCompetitorResearcher) {
      const competitorNames = contextBundle.competitors.map((c: any) => c.name).join(', ');
      dedupParts.push(
        `CRITICAL — COMPETITOR RESEARCH ALREADY DONE: Known competitors from prior research: ${competitorNames}. Do NOT re-run competitor research or produce duplicate competitive analysis. Reference these competitors by name in your output.`
      );
    }

    return dedupParts.length > 0 ? '\n' + dedupParts.join('\n') : '';
  }

  /**
   * Build visual tool instructions for flowchart/ERD card types.
   */
  static buildVisualToolInstruction(assignedCardTypes: string[]): string {
    const VISUAL_CARD_TYPES: Record<string, string> = {
      flowchart: 'create_flowchart',
      erd_diagram: 'create_erd',
    };

    const visualTypes = assignedCardTypes.filter(ct => ct in VISUAL_CARD_TYPES);
    if (visualTypes.length === 0) return '';

    const instructions = visualTypes.map(ct =>
      `- "${ct}" requires calling the "${VISUAL_CARD_TYPES[ct]}" tool. This tool generates an SVG diagram. Do NOT describe the diagram in JSON — you MUST call the tool.`
    );

    return `\nMANDATORY TOOL CALLS — VISUAL DELIVERABLES:\n${instructions.join('\n')}\nCall these tools FIRST before writing your final JSON response. The tool will return the visual content.\n`;
  }

  /**
   * Build stage hint section for developer/technical roles.
   */
  static buildStageHintSection(
    agentRole: string,
    sessionContext: string,
    detectStageHint: (context: string) => 'mvp' | 'growth' | 'enterprise',
  ): string {
    const devRoles = new Set([
      'software_developer', 'full_stack_developer', 'developer',
      'senior_developer', 'tech_lead', 'architecture_engineer',
    ]);
    const normalizedRole = agentRole.trim().toLowerCase().replace(/\s+/g, '_');

    if (!devRoles.has(normalizedRole)) return '';

    const stageHint = detectStageHint(sessionContext);
    const stageLabels = { mvp: 'MVP Architecture', growth: 'Growth Architecture', enterprise: 'Enterprise Architecture' };
    const stageGuides = {
      mvp: 'Propose a simple, pragmatic architecture: 1-3 services max (monolith or BaaS). Keep it minimal and cost-effective for validation.',
      growth: 'Propose a moderate architecture: 3-5 services, managed cloud infrastructure, horizontal scalability.',
      enterprise: 'Propose a distributed, highly available architecture with redundancy, load balancing, and multi-region support.',
    };

    return `\n\nSTAGE DETECTION (REQUIRED): This product is at the ${stageHint.toUpperCase()} stage. ${stageGuides[stageHint]} Every technical architecture card MUST include the label "${stageLabels[stageHint]}" as the card title prefix and a one-sentence rationale for the architecture choice.\n`;
  }

  /**
   * Build monetization gate section for product_manager on commercial products.
   */
  static buildMonetizationSection(
    agentRole: string,
    sessionContext: string,
    classifyProductType: (context: string) => string,
  ): string {
    const normalizedRole = agentRole.trim().toLowerCase().replace(/\s+/g, '_');
    if (normalizedRole !== 'product_manager') return '';

    const productType = classifyProductType(sessionContext);
    if (productType === 'other') return '';

    return `\n\nMONETIZATION ANALYSIS REQUIRED: This is a ${productType} product. You MUST include a monetization_analysis deliverable as one of your outputs. Cover: (1) revenue model type (commission, subscription, freemium, etc.), (2) 2-3 pricing tiers with specific price points, (3) first-year revenue estimate with stated assumptions${productType === 'marketplace' ? ', (4) take rate percentage' : ''}. List 2-3 monetization risks.\n`;
  }

  /**
   * Build a full system prompt from composable sections.
   * For future use when the existing inline prompt is fully migrated.
   */
  static buildSystemPrompt(context: PromptContext): string {
    const sections: PromptSection[] = [];

    // Priority 10: Agent identity + role
    sections.push({
      priority: 10,
      name: 'agent_identity',
      content: `You are ${context.agent.name}, a ${context.agent.role} specialist.`,
    });

    // Priority 9: Session context
    if (context.session.aiContext) {
      sections.push({
        priority: 9,
        name: 'session_context',
        content: `Session context: ${context.session.aiContext}`,
      });
    }

    // Priority 8: Card type templates from registry
    const cardTypeTemplates = context.isRetry && context.retryCardTypes
      ? context.retryCardTypes
      : context.assignedCardTypes;

    for (const typeId of cardTypeTemplates) {
      const template = cardTypeRegistry.getPromptTemplate(typeId);
      if (template) {
        sections.push({
          priority: 8,
          name: `card_template:${typeId}`,
          content: template,
        });
      }
    }

    // Priority 8: Card type schemas for multi-deliverable mode
    if (context.enableMultiDeliverable && context.assignedCardTypes.length > 1) {
      sections.push({
        priority: 8,
        name: 'multi_deliverable_instruction',
        content: `You MUST produce ${context.assignedCardTypes.length} distinct deliverables, one for each: ${context.assignedCardTypes.join(', ')}. Each deliverable MUST use a different tool call.`,
      });
    }

    // Priority 7: Tool definitions from registry
    const toolIds = cardTypeRegistry.getRequiredToolsForTypes(context.assignedCardTypes);
    if (toolIds.length > 0) {
      sections.push({
        priority: 7,
        name: 'tool_requirements',
        content: `Required tools for your assignments: ${toolIds.join(', ')}. Use web_search for any real-world data.`,
      });
    }

    // Priority 6: Output format
    sections.push({
      priority: 6,
      name: 'output_format',
      content: 'Respond with JSON only (no markdown, no code fences). Ensure all string values are properly JSON-escaped.',
    });

    // Priority 5: Context from prior agents
    if (context.contextBundle) {
      const bundle = context.contextBundle;
      const contextParts: string[] = [];

      if (bundle.personas && bundle.personas.length > 0) {
        const names = bundle.personas.map((p: any) => `${p.name} (${p.role})`).join(', ');
        contextParts.push(`Personas already created: ${names}. Reference them by name.`);
      }
      if (bundle.competitors && bundle.competitors.length > 0) {
        const names = bundle.competitors.map((c: any) => c.name).join(', ');
        contextParts.push(`Competitors already researched: ${names}. Do NOT duplicate.`);
      }

      if (contextParts.length > 0) {
        sections.push({
          priority: 5,
          name: 'prior_agent_context',
          content: contextParts.join('\n'),
        });
      }
    }

    // Priority 3: Quality rules from registry (merged from assigned types)
    const qualityRules = PromptBuilder.buildQualityRules(context.assignedCardTypes);
    if (qualityRules) {
      sections.push({
        priority: 3,
        name: 'quality_rules',
        content: qualityRules,
      });
    }

    // Priority 2: Retry-specific instructions
    if (context.isRetry && context.retryCardTypes) {
      sections.push({
        priority: 2,
        name: 'retry_instruction',
        content: `RETRY MODE: You previously missed producing: ${context.retryCardTypes.join(', ')}. Produce ONLY these card types now. Use deterministic output.`,
      });
    }

    // Sort by priority descending and concatenate
    sections.sort((a, b) => b.priority - a.priority);

    return sections.map(s => s.content).join('\n\n');
  }

  /**
   * Build merged quality rules for the assigned card types.
   */
  private static buildQualityRules(cardTypes: string[]): string {
    const rules: string[] = [];

    for (const typeId of cardTypes) {
      const def = cardTypeRegistry.get(typeId);
      if (!def) continue;

      const minScore = def.minQualityScore;
      if (minScore > 0.3) {
        rules.push(`${def.displayName}: Minimum quality score ${minScore}`);
      }

      if (def.requiredCapabilities.length > 0) {
        rules.push(`${def.displayName}: Requires capabilities: ${def.requiredCapabilities.join(', ')}`);
      }
    }

    if (rules.length === 0) return '';
    return `QUALITY RULES:\n${rules.map(r => `- ${r}`).join('\n')}`;
  }

  /**
   * Build a prompt specifically for a retry attempt.
   */
  static buildRetryPrompt(context: PromptContext): string {
    return PromptBuilder.buildSystemPrompt({
      ...context,
      isRetry: true,
    });
  }
}
