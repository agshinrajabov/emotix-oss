import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { AppDataSource } from '../config/database';
import { UserAgentChat } from '../models/UserAgentChat';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import {
  IntentClassificationResultSchema,
  type IntentClassificationResult,
  type AgentDispatchPlan,
  type AgentDeliverableConfig,
  type SessionDeliverableSummary,
} from '../schemas/intent-classifier';
import { CARD_TYPE_TOOL_MAP, CARD_TYPE_PROMPT_TEMPLATES, DEFAULT_DELIVERABLE_PLANS, PROMPT_TYPE_DELIVERABLE_PLANS } from '../config/deliverable-registry';
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { CapabilityMatcher } from './CapabilityMatcher';

// ── Role normalization (mirrors SessionService) ────────────────────────────
function normalizeRole(role: string): string {
  return role.trim().toLowerCase().replace(/\s+/g, '_');
}

// ── Intent → Agent Role Mapping ────────────────────────────────────────────
const INTENT_ROLE_MAP: Record<string, string[]> = {
  broad_exploration: [
    // 065 fix: removed design roles (ux_designer, product_designer, wireframe_designer)
    // — research questions should NOT produce wireframes. PD only dispatched for product_design intent.
    'product_manager', 'product_owner', 'product_strategist',
    'ux_researcher',
    'competitive_strategist', 'market_analyst',
    'content_strategist', 'marketing_specialist',
  ],
  competitive_analysis: [
    'product_manager', 'product_owner', 'product_strategist',
    'competitive_strategist', 'market_analyst', 'research_analyst',
  ],
  user_research: [
    'ux_researcher', 'ux_designer', 'product_designer', 'head_of_ux',
    'ui_designer', 'ux_ui_designer', 'wireframe_designer',
  ],
  product_design: [
    'ux_designer', 'product_designer', 'ui_designer', 'ux_ui_designer',
    'ux_researcher', 'head_of_ux', 'wireframe_designer',
  ],
  go_to_market: [
    'product_manager', 'product_strategist',
    'marketing_specialist', 'content_strategist', 'content_writer',
    'business_analyst',
  ],
  technical_architecture: [
    'software_developer', 'full_stack_developer', 'senior_developer',
    'tech_lead', 'architecture_engineer', 'developer',
    'product_manager',
  ],
  market_validation: [
    'product_manager', 'product_strategist', 'competitive_strategist',
  ],
  follow_up: [], // Determined dynamically by LLM
  regenerate: [], // Handled by SessionService before classification
  clarify_required: [], // T020: Short/unclear messages — no agents dispatched
};

// ── Dynamic tool universe — pulled from ResearchToolRegistry at runtime ────
// No hardcoded tool lists — always reflects the actual registered tools
import { ResearchToolRegistry } from './ResearchToolRegistry';

function getAllKnownTools(): string[] {
  try {
    const tools = ResearchToolRegistry.getAllTools();
    return tools.map((t) => t.name);
  } catch {
    // Fallback if registry not initialized yet (shouldn't happen in practice)
    return ['web_search', 'validate_market'];
  }
}

// Lazy-initialized cache (refreshed once per process)
let _allKnownToolsCache: string[] | null = null;
function ALL_KNOWN_TOOLS(): string[] {
  if (!_allKnownToolsCache) {
    _allKnownToolsCache = getAllKnownTools();
  }
  return _allKnownToolsCache;
}

// ── Intent → Tool Filter Defaults ──────────────────────────────────────────
const INTENT_TOOL_DEFAULTS: Record<string, string[]> = {
  broad_exploration: ['__ALL_TOOLS__'], // Resolved dynamically at runtime via getToolsForIntent()
  competitive_analysis: [
    'web_search', 'research_competitors', 'analyze_competitors',
    'predict_industry_trends', 'create_swot_analysis', 'create_comparison_matrix',
    'visualize_data',
  ],
  user_research: [
    'web_search', 'create_persona', 'create_journey_map',
    'conduct_ai_interview', 'create_wireframe', 'create_user_flow',
  ],
  product_design: [
    'web_search', 'create_persona', 'create_journey_map',
    'create_wireframe', 'create_user_flow',
  ],
  go_to_market: [
    'web_search', 'research_competitors', 'create_comparison_matrix',
    'visualize_data', 'create_swot_analysis', 'predict_industry_trends',
    'create_table',
  ],
  technical_architecture: [
    'web_search', 'create_flowchart', 'create_erd',
  ],
  market_validation: ['validate_market', 'web_search'],
  follow_up: ['__ALL_TOOLS__'], // Resolved dynamically at runtime via getToolsForIntent()
  regenerate: ['__ALL_TOOLS__'], // Resolved dynamically at runtime via getToolsForIntent()
  clarify_required: [], // T020: No tools needed — just return guidance
};

/** Resolve tool list for an intent — replaces __ALL_TOOLS__ sentinel with actual registry tools */
function getToolsForIntent(intent: string): string[] {
  const tools = INTENT_TOOL_DEFAULTS[intent];
  if (!tools) return ALL_KNOWN_TOOLS();
  if (tools.length === 1 && tools[0] === '__ALL_TOOLS__') return ALL_KNOWN_TOOLS();
  return tools;
}

// ── Metrics tracking ───────────────────────────────────────────────────────
const classificationMetrics = {
  totalClassifications: 0,
  fallbackCount: 0,
  latencies: [] as number[],
  intentDistribution: {} as Record<string, number>,
};

export class IntentClassifierService {

  /**
   * Get classification metrics snapshot for health monitoring.
   */
  static getMetrics() {
    const latencies = classificationMetrics.latencies;
    const sorted = [...latencies].sort((a, b) => a - b);
    return {
      totalClassifications: classificationMetrics.totalClassifications,
      fallbackRate: classificationMetrics.totalClassifications > 0
        ? Math.round((classificationMetrics.fallbackCount / classificationMetrics.totalClassifications) * 100) / 100
        : 0,
      latencyP50: sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.5)] : 0,
      latencyP95: sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.95)] : 0,
      intentDistribution: { ...classificationMetrics.intentDistribution },
    };
  }

  /**
   * Classify a user prompt into an intent category with agent roles and tool filters.
   */
  static async classifyIntent(
    prompt: string,
    sessionId: string,
    existingDeliverables?: SessionDeliverableSummary[],
    maxAgents = 5,
    workspaceRoles?: string[],
    productProfileText?: string,
    gaContext?: boolean,
    jiraContext?: boolean,
    metaAdsContext?: boolean,
    narrowScope?: boolean,
    targetCardType?: string,
  ): Promise<IntentClassificationResult> {
    const startTime = Date.now();
    const CLASSIFICATION_TIMEOUT_MS = 10000;

    try {
      // Wrap the entire classification in a timeout — fall back to broad_exploration if it takes > 5s
      const classificationPromise = IntentClassifierService._classifyIntentInner(
        prompt, sessionId, existingDeliverables, maxAgents, startTime, workspaceRoles, productProfileText, gaContext, jiraContext, metaAdsContext, narrowScope, targetCardType
      );
      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), CLASSIFICATION_TIMEOUT_MS)
      );
      const result = await Promise.race([classificationPromise, timeoutPromise]);
      if (result === null) {
        logger.warn('Intent classification timed out after 10s, using fallback', { sessionId, narrowScope });
        classificationMetrics.totalClassifications++;
        classificationMetrics.fallbackCount++;
        classificationMetrics.latencies.push(Date.now() - startTime);
        // Respect narrowScope even on timeout
        if (narrowScope && (!existingDeliverables || existingDeliverables.length === 0)) {
          return { ...IntentClassifierService.getFallbackResult(1), intent: 'market_validation' as any, isNarrowRequest: true, maxAgents: 1, agentRoles: ['product_manager'], toolFilter: ['validate_market', 'web_search'], deliverablePlan: [{ cardType: 'validation_report', assignedRole: 'product_manager' }] };
        }
        return narrowScope ? { ...IntentClassifierService.getFallbackResult(1), isNarrowRequest: true, maxAgents: 1 } : IntentClassifierService.getFallbackResult(maxAgents);
      }
      return result;
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      classificationMetrics.totalClassifications++;
      classificationMetrics.fallbackCount++;
      classificationMetrics.latencies.push(latencyMs);
      if (classificationMetrics.latencies.length > 1000) classificationMetrics.latencies.shift();

      logger.error('Intent classification failed, using fallback', {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
        latencyMs,
        narrowScope,
      });
      // Respect narrowScope even on error
      if (narrowScope && (!existingDeliverables || existingDeliverables.length === 0)) {
        return { ...IntentClassifierService.getFallbackResult(1), intent: 'market_validation' as any, isNarrowRequest: true, maxAgents: 1, agentRoles: ['product_manager'], toolFilter: ['validate_market', 'web_search'], deliverablePlan: [{ cardType: 'validation_report', assignedRole: 'product_manager' }] };
      }
      return narrowScope ? { ...IntentClassifierService.getFallbackResult(1), isNarrowRequest: true, maxAgents: 1 } : IntentClassifierService.getFallbackResult(maxAgents);
    }
  }

  private static async _classifyIntentInner(
    prompt: string,
    sessionId: string,
    existingDeliverables: SessionDeliverableSummary[] | undefined,
    maxAgents: number,
    startTime: number,
    workspaceRoles?: string[],
    productProfileText?: string,
    gaContext?: boolean,
    jiraContext?: boolean,
    metaAdsContext?: boolean,
    narrowScope?: boolean,
    targetCardType?: string,
  ): Promise<IntentClassificationResult> {
    // ── Resolve target card type: API field (preferred) or [NARROW:] tag (legacy fallback) ──
    const KNOWN_CARD_TYPES = new Set([
      'persona_profile', 'competitor_landscape', 'wireframe', 'strategy_insight',
      'pricing_strategy', 'market_data', 'journey_map', 'architecture_diagram',
      'gtm_strategy', 'landing_page_copy', 'monetization_analysis', 'comparison_matrix',
      'swot_analysis', 'flowchart', 'erd_diagram', 'data_chart', 'business_model_canvas',
      'validation_report', 'market_validation',
    ]);
    let hintedCardType: string | undefined;

    // Primary: use targetCardType from API payload (clean architecture)
    if (targetCardType && KNOWN_CARD_TYPES.has(targetCardType)) {
      hintedCardType = targetCardType;
      narrowScope = true;
      logger.info('Using targetCardType from API payload', { sessionId, targetCardType });
    }

    // Fallback: parse [NARROW:] tag from message text (legacy, backward compat)
    const narrowHintMatch = !hintedCardType ? prompt.match(/\[NARROW:(\w+)\]/i) : null;
    if (narrowHintMatch) {
      const candidateType = narrowHintMatch[1].toLowerCase();
      prompt = prompt.replace(/\[NARROW:\w+\]/i, '').trim();
      // Alias map for common AI-generated near-misses
      const HINT_ALIASES: Record<string, string> = {
        'prototype': 'wireframe', 'mockup': 'wireframe', 'ui_design': 'wireframe', 'design': 'wireframe',
        'tactical': 'strategy_insight', 'strategy': 'strategy_insight',
        'pricing': 'pricing_strategy', 'monetization': 'monetization_analysis',
        'persona': 'persona_profile', 'personas': 'persona_profile',
        'competitor': 'competitor_landscape', 'competitors': 'competitor_landscape',
        'journey': 'journey_map', 'user_journey': 'journey_map',
        'gtm': 'gtm_strategy', 'go_to_market': 'gtm_strategy', 'go-to-market': 'gtm_strategy',
        'architecture': 'architecture_diagram', 'tech_stack': 'architecture_diagram',
        'swot': 'swot_analysis', 'bmc': 'business_model_canvas',
        'landing_page': 'landing_page_copy', 'market': 'market_data',
        'analytical': 'comparison_matrix', 'analysis': 'comparison_matrix',
        'comparison': 'comparison_matrix', 'chart': 'data_chart',
        'validation': 'validation_report', 'validate': 'validation_report',
        'market_validation': 'validation_report',
      };
      const resolvedType = KNOWN_CARD_TYPES.has(candidateType) ? candidateType : HINT_ALIASES[candidateType];
      if (resolvedType) {
        hintedCardType = resolvedType;
        narrowScope = true;
        logger.info('Parsed [NARROW:cardType] hint', { sessionId, hintedCardType, originalHint: candidateType });
      } else {
        logger.warn('Unknown [NARROW:cardType] hint, no alias found', { sessionId, candidateType });
      }
    }

    try {
      // ── T020 [US6]: Short message detection — return guidance for unclear messages ──
      const SHORT_MSG_BUSINESS_KEYWORDS = new Set([
        'app', 'tool', 'platform', 'marketplace', 'saas', 'fintech', 'startup',
        'product', 'service', 'crm', 'erp', 'tracking', 'analytics', 'booking',
        'delivery', 'ecommerce', 'subscription',
      ]);
      const promptWords = prompt.trim().split(/\s+/).filter(w => w.length > 0);
      if (promptWords.length < 3) {
        const hasBusinessKeyword = promptWords.some(w =>
          SHORT_MSG_BUSINESS_KEYWORDS.has(w.toLowerCase().replace(/[^a-z]/g, ''))
        );
        if (!hasBusinessKeyword) {
          const latencyMs = Date.now() - startTime;
          classificationMetrics.totalClassifications++;
          classificationMetrics.latencies.push(latencyMs);
          if (classificationMetrics.latencies.length > 1000) classificationMetrics.latencies.shift();
          classificationMetrics.intentDistribution['clarify_required'] = (classificationMetrics.intentDistribution['clarify_required'] || 0) + 1;
          logger.info('Short message detected — returning clarify_required', {
            sessionId, wordCount: promptWords.length, latencyMs,
          });
          return {
            intent: 'clarify_required' as any,
            confidence: 0,
            agentRoles: [],
            toolFilter: [],
            reasoning: 'Message too short and lacks business keywords',
            maxAgents: 0,
            ambiguityScore: 1.0,
            promptType: 'general' as any,
            platformType: 'cross_platform' as any,
            sessionMode: 'new_idea' as any,
            isNarrowRequest: false,
            correctionDetected: false,
            clarifyingQuestions: [{
              id: 'clarify_short',
              text: 'Welcome to Emotix! To get started, describe your startup idea in a sentence or two. For example: "A mobile app that helps freelancers track expenses and send invoices."',
            }],
          };
        }
      }

      // ── T024 [US8]: Correction pattern detection ──
      const CORRECTION_PATTERNS = [
        /^actually\b/i, /\bwait\b/i, /\bchange that\b/i, /\binstead of\b/i,
        /\bnot about\b/i, /\bI meant\b/i, /\bcorrection\b/i, /\bmake it\b/i,
        /\bswitch to\b/i,
      ];
      let correctionDetected = false;
      if (existingDeliverables && existingDeliverables.length > 0) {
        for (const pattern of CORRECTION_PATTERNS) {
          if (pattern.test(prompt)) {
            correctionDetected = true;
            break;
          }
        }
        if (correctionDetected) {
          logger.info('Correction pattern detected — will set follow_up with narrowScope', {
            sessionId, prompt: prompt.slice(0, 80),
          });
        }
      }

      const deliverableSummary = existingDeliverables && existingDeliverables.length > 0
        ? existingDeliverables.map(d => `- ${d.agentName} (${d.agentRole}): ${d.deliverableType} — "${d.deliverableLabel}"`).join('\n')
        : 'None yet (first message in session)';

      // Use registry as primary source, fall back to CARD_TYPE_TOOL_MAP for unregistered types
      const registryTypes = cardTypeRegistry.allTypeIds();
      const legacyTypes = Object.keys(CARD_TYPE_TOOL_MAP);
      const allCardTypes = registryTypes.length > 0
        ? [...new Set([...registryTypes, ...legacyTypes])]
        : legacyTypes;
      let classificationPrompt = `You are an intent classifier for a startup research platform. Given a user's message, classify their intent, detect the prompt type, assess ambiguity, AND create a deliverable plan specifying exactly which card types to produce and which agent role should produce each one.

User message: "${prompt}"

Existing session deliverables:
${deliverableSummary}

Ensure all string values in function call arguments are properly JSON-escaped. Escape quotes, newlines, and special characters.

Respond with JSON only (no markdown, no code fences):
{
  "intent": "broad_exploration|competitive_analysis|user_research|product_design|go_to_market|technical_architecture|market_validation|follow_up|nonsense",
  "confidence": 0.0-1.0,
  "promptType": "b2b_saas|consumer_app|marketplace|technical|general",
  "platformType": "mobile_app|web_app|tablet_app|cross_platform",
  "sessionMode": "new_idea|existing_product|hybrid",
  "ambiguityScore": 0.0-1.0,
  "agentRoles": ["product_manager", "ux_researcher", ...],
  "toolFilter": ["web_search", "analyze_competitor", ...],
  "reasoning": "Brief explanation",
  "deliverablePlan": [
    {"cardType": "competitor_landscape", "assignedRole": "product_manager"},
    {"cardType": "persona_profile", "assignedRole": "ux_researcher"},
    ...
  ],
  "clarifyingQuestions": [
    {"id": "q1", "text": "Is this B2B or B2C?", "options": ["B2B", "B2C", "Both"]}
  ],
  "productContext": {"productName": "...", "productCategory": "...", "analysisAngle": "..."}
}

PROMPT TYPE DETECTION:
- "b2b_saas": Enterprise/business tools, invoicing, CRM, HR, analytics dashboards, B2B platforms
- "consumer_app": Fitness, dating, social, entertainment, lifestyle, mobile-first consumer products
- "marketplace": Two-sided platforms, freelancer marketplaces, e-commerce, rental platforms
- "technical": Architecture questions, "how to build", database design, tech stack decisions
- "general": Vague or doesn't fit above categories

PLATFORM TYPE DETECTION (determines wireframe device types):
- "mobile_app": Mobile-first products — fitness apps, dating apps, social media, food delivery, ride-sharing, mobile games, health tracking, messaging apps. Keywords: "app", "mobile", "iOS", "Android", "phone"
- "web_app": Desktop/browser-first products — SaaS dashboards, admin panels, CRM, analytics platforms, project management, invoicing tools, internal tools. Keywords: "platform", "dashboard", "SaaS", "tool", "portal", "web"
- "tablet_app": Tablet-optimized products — POS systems, restaurant ordering, digital menus, kiosk apps, field service apps, education tablets. Keywords: "tablet", "iPad", "kiosk", "POS"
- "cross_platform": Products that genuinely need multiple device types — e-commerce with web+mobile, marketplaces with buyer(mobile)+seller(desktop), platforms with both consumer app and admin dashboard

PLATFORM TYPE EXAMPLES:
- "AI fitness coaching app" → mobile_app (mobile-first consumer app)
- "B2B invoicing automation for accountants" → web_app (SaaS dashboard)
- "Restaurant POS system" → tablet_app (tablet kiosk)
- "Marketplace for freelance designers" → cross_platform (buyers on mobile, sellers on desktop)
- "Social media app like Instagram" → mobile_app
- "Project management tool like Asana" → web_app
- "Food delivery app" → mobile_app
- "E-commerce platform" → cross_platform (shoppers on mobile, merchants on desktop)

PROMPT TYPE EXAMPLES:
- "B2B invoicing automation for accountants" → b2b_saas, web_app, broad_exploration: [competitor_landscape, comparison_matrix, market_data, strategy_insight, persona_profile]
- "AI fitness coaching app" → consumer_app, mobile_app, broad_exploration: [persona_profile, journey_map, wireframe, competitor_landscape, strategy_insight, monetization_analysis]
- "Marketplace for freelance designers" → marketplace, cross_platform, broad_exploration: [persona_profile, competitor_landscape, comparison_matrix, wireframe, monetization_analysis, strategy_insight]
- "Who are the competitors to Notion?" → b2b_saas, web_app, competitive_analysis: [competitor_landscape, comparison_matrix]
- "Design a mobile onboarding flow" → consumer_app, mobile_app, product_design: [wireframe, journey_map, persona_profile]
- "How to build a real-time chat system" → technical, web_app, technical_architecture: [flowchart, erd_diagram]

NONSENSE / UNCLEAR INPUT DETECTION:
- If the message is gibberish, random characters, keyboard mashing, single symbols, or completely unrelated to startups/products/business (e.g., "asfsafasf", "xyzzy", "/", "lol", "test123", "aaaaa"), set intent to "nonsense" with ambiguityScore 1.0 and confidence 0.0
- For nonsense intent: return empty deliverablePlan [] and empty agentRoles []
- Generate 1 clarifyingQuestion asking the user to describe what they need help with
- Examples of nonsense: "asdfghjk", "hhhh", "123456", "???", "ok", "test", "aaa bbb", random emojis only
- Examples that are NOT nonsense (even if vague): "food app", "fintech", "marketplace", "how to start" — these are legitimate short prompts

AMBIGUITY SCORING:
- 0.0-0.3: Clear, specific prompt with target market, product type, and features defined
- 0.4-0.6: Moderately specific — product type clear but missing key details
- 0.7-1.0: Vague prompt — just a category or 1-3 words (e.g., "food app", "startup idea")
- 1.0: Nonsense or completely unclear input
- If ambiguityScore > 0.7, generate 1-3 clarifyingQuestions to help determine: business model (B2B/B2C), target market, product type, or competitive positioning
- If ambiguityScore <= 0.7, omit clarifyingQuestions

DELIVERABLE PLAN RULES:
1. Select 3-8 card types most relevant to the user's prompt from: ${allCardTypes.join(', ')}
2. Each card type MUST appear at most ONCE in the plan — NO duplicates
3. Each card type MUST be assigned to exactly ONE agent role
4. Do NOT include card types that already exist in the session deliverables above
5. Match card types to the prompt type:
   - b2b_saas: prioritize competitor_landscape, comparison_matrix, market_data, strategy_insight; cap wireframes to 1
   - consumer_app: prioritize persona_profile, journey_map, wireframe, competitor_landscape, monetization_analysis
   - marketplace: prioritize persona_profile (both sides), competitor_landscape, wireframe, monetization_analysis
   - technical: prioritize flowchart, erd_diagram; skip marketing deliverables
6. For simple/focused prompts (market size, specific question), select 2-3 card types and 1-2 agents
7. For broad exploration (build X, create a product), select 5-7 card types and 3-5 agents
8. For follow-up refinements, select 1-2 card types and 1 agent

CRITICAL ROUTING RULE: Classify based on what the user is ASKING. Match the intent to the specific research question, not a default.

KEYWORD-BASED ROUTING (check these FIRST before defaulting):
- "market size", "TAM", "SAM", "how big is the market", "market trends", "growth rate" → broad_exploration with market_data deliverable
- "SWOT", "strengths and weaknesses", "analyze the ... industry/market" → broad_exploration with swot_analysis deliverable
- "competitors", "competitive landscape", "compare", "vs", "alternatives to" → competitive_analysis
- "personas", "target users", "who are the users", "user profiles", "pain points" → user_research
- "wireframes", "design", "UI", "mockups", "screens" → product_design
- "pricing", "monetization", "revenue model", "how to price" → go_to_market
- "tech stack", "architecture", "how to build" → technical_architecture
- "I want to build", "I'm thinking about creating", "my startup idea", "validate my idea" → market_validation

market_validation is ONLY for messages where the user describes a product/startup they want to BUILD. It is NOT for general research questions about markets or industries.

Intent guidelines:
- market_validation: ONLY when the user describes a NEW product/startup idea they want to build ("I want to build X", "my idea is Y", "validate this concept"). Produces validation_report with scoring → 1 agent, 1 deliverable
- broad_exploration: General market/industry research questions, SWOT analysis requests, market sizing. Default for "tell me about the X market", "analyze Y industry" → 1-2 agents, 1-3 deliverables. IMPORTANT: For market_data deliverables, ALWAYS include web_search in tool calls to get real data — do NOT rely solely on predict_industry_trends which produces estimates without evidence sources.
- competitive_analysis: "competitors", "market landscape", "compare X vs Y" → 1-2 agents, 2-3 deliverables
- user_research: "users", "personas", "interviews", "target audience" → 1-2 agents, 2-3 deliverables
- product_design: "wireframes", "onboarding", "design", "UI" → 1-2 agents, 2-3 deliverables
- go_to_market: "pricing", "marketing", "launch", "monetization" → 2-3 agents, 3-4 deliverables
- technical_architecture: "tech stack", "how to build", "architecture" → 1-2 agents, 2 deliverables
- follow_up: Builds on previous deliverables → 1 agent, 1-2 deliverables

Available agent roles (ONLY use these — do NOT invent other roles): ${workspaceRoles && workspaceRoles.length > 0 ? workspaceRoles.join(', ') : 'product_manager, ux_researcher, product_designer, marketing_specialist'}

Available tools: ${ALL_KNOWN_TOOLS().join(', ')}

SESSION MODE DETECTION:
- "existing_product": The user prompt contains a URL to their product, references a specific existing product/app/website they own or want to analyze, or asks for audit/improvement of an existing product. Set sessionMode to "existing_product".
- "new_idea": The prompt describes a new product idea, concept, or startup that doesn't exist yet. Set sessionMode to "new_idea".
- "hybrid": The prompt mixes both — e.g., "I have X but want to pivot to Y", or references an existing product while also describing new features. Set sessionMode to "hybrid".

When sessionMode is "existing_product":
- Prefer ANALYSIS deliverables (competitor_landscape, strategy_insight, comparison_matrix, swot_analysis, market_data) over CREATION deliverables (persona_profile from scratch)
- UX analysis deliverables (journey_map based on actual product, wireframe improvements) are appropriate
- Focus on what the user is ASKING about their product, not generic exploration
- Include productContext in your response: { productName, productCategory, analysisAngle }
  - analysisAngle: What the user wants to know (e.g., "competitive positioning", "UX improvement", "monetization strategy")

When sessionMode is "hybrid":
- Include both analysis deliverables (for the existing product) and creation deliverables (for the new direction)

When sessionMode is "new_idea":
- If the user describes a product they want to BUILD ("I want to build X", "my startup idea is Y"), use "market_validation"
- If the user asks a RESEARCH QUESTION about a market ("what is the market size", "who are competitors", "SWOT analysis"), use the appropriate research intent — NOT market_validation
- When in doubt between market_validation and a research intent, check: is the user asking you to VALIDATE their idea, or asking you to RESEARCH a topic? Validate = market_validation. Research = appropriate intent.
${productProfileText ? `\nPRODUCT PROFILE DATA (extracted from user's URL/product):\n${productProfileText}\n\nUse this data to inform your agent and deliverable selection. Focus on what the user is ASKING about this product.` : ''}`;

      // Conditionally add GA-specific classifier instructions only when gaContext flag is true
      if (gaContext) {
        const agentRestriction = (workspaceRoles && workspaceRoles.length < 3)
          ? '- Do NOT restrict agent count — dispatch all available agents.'
          : '- Use ONLY 1 agent (product_manager) and max 1-2 deliverables';
        classificationPrompt += `\nGOOGLE ANALYTICS CONTEXT (CRITICAL — overrides other rules):
- This message contains REAL Google Analytics data attached by the user
- This is a FOCUSED ANALYTICS REQUEST — classify intent as "follow_up", NOT "broad_exploration"
${agentRestriction}
- MUST include "data_chart" to visualize the real GA data
- Do NOT add wireframe, persona_profile, journey_map, competitor_landscape, or other non-analytics deliverables
- Only add strategy_insight if the user EXPLICITLY asks for strategy/recommendations
- "Give me summary of my analytics" → intent: "follow_up", agentRoles: ["product_manager"], deliverablePlan: [{"cardType": "data_chart", "assignedRole": "product_manager"}]
- "Analyze my analytics and suggest growth strategy" → intent: "follow_up", agentRoles: ["product_manager"], deliverablePlan: [{"cardType": "data_chart", "assignedRole": "product_manager"}, {"cardType": "strategy_insight", "assignedRole": "product_manager"}]`;
      }

      // Conditionally add Jira-specific classifier instructions only when jiraContext flag is true
      if (jiraContext) {
        classificationPrompt += `\nJIRA CONTEXT (CRITICAL — overrides other rules):
- The user has connected their Jira project. This is a request about their REAL Jira project data.
- This is a FOCUSED JIRA REQUEST — classify intent as "follow_up", NOT "broad_exploration"
- Do NOT treat "Jira" as a product to analyze — the user wants to query THEIR OWN Jira issues/sprints/boards
- Use ONLY 1 agent (product_manager) and max 1-2 deliverables
- The toolFilter MUST include "search_jira_issues" and "get_jira_issue_details"
- Do NOT use web_search, research_competitors, or analyze_competitors tools
- Do NOT do product research about Jira itself
- deliverablePlan should use "generic_result" or "agent_summary" card types
- "List my tasks" → intent: "follow_up", agentRoles: ["product_manager"], toolFilter: ["search_jira_issues"], deliverablePlan: [{"cardType": "generic_result", "assignedRole": "product_manager"}]
- "What's in the current sprint?" → intent: "follow_up", agentRoles: ["product_manager"], toolFilter: ["search_jira_issues", "get_current_sprint"], deliverablePlan: [{"cardType": "generic_result", "assignedRole": "product_manager"}]
- "Prioritize features based on Jira backlog" → intent: "follow_up", agentRoles: ["product_manager"], toolFilter: ["search_jira_issues"], deliverablePlan: [{"cardType": "generic_result", "assignedRole": "product_manager"}, {"cardType": "data_chart", "assignedRole": "product_manager"}]`;
      }

      if (metaAdsContext) {
        classificationPrompt += `\nMETA ADS CONTEXT (CRITICAL — overrides other rules):
- The user has Meta Ads connected. This is a request about their REAL ad campaign data.
- Classify intent as "follow_up", NOT "broad_exploration"
- Do NOT treat "Meta Ads" or "Facebook" as a product to analyze
- Use ONLY 1 agent (marketing_specialist or product_manager) and max 1-2 deliverables
- deliverablePlan should use "data_chart" or "generic_result" card types
- "Show my campaigns" → intent: "follow_up", agentRoles: ["marketing_specialist"], deliverablePlan: [{"cardType": "generic_result", "assignedRole": "marketing_specialist"}]`;
      }

      // Narrow scope: focused requests (suggestion chips, short specific actions)
      if (narrowScope) {
        classificationPrompt += `\nNARROW SCOPE MODE (CRITICAL — overrides deliverable count rules):
- This is a FOCUSED, SPECIFIC request from the user (e.g., clicked a suggestion chip).
- Produce ONLY 1-2 deliverables that DIRECTLY match what the user asked for.
- Do NOT add companion deliverables (no personas when user asks for wireframe, no journey maps when user asks for competitor analysis).
- Use ONLY 1 agent role — the one most relevant to the request.
- If the user says "wireframe X" → 1 wireframe only. If "analyze competitors" → 1 competitor_landscape only.
- Treat this like a follow_up in scope, but classify the intent correctly.
- Examples:
  - "Wireframe the goals screen" → deliverablePlan: [{"cardType": "wireframe", "assignedRole": "ux_designer"}], agentRoles: ["ux_designer"]
  - "Analyze top 5 competitors" → deliverablePlan: [{"cardType": "competitor_landscape", "assignedRole": "product_manager"}], agentRoles: ["product_manager"]
  - "Create user personas for fitness enthusiasts" → deliverablePlan: [{"cardType": "persona_profile", "assignedRole": "ux_researcher"}], agentRoles: ["ux_researcher"]`;
      }

      // ── T022 [US7]: Non-English translation instruction ──
      classificationPrompt += `\nLANGUAGE CHECK: If the user's input is NOT in English, first translate the core idea/request to English. Include the translation in your JSON response as "translatedIdea": "[English version]". If the input is already in English, omit translatedIdea.`;

      const response = await UnifiedAIService.complete({
        taskTitle: 'Intent Classification',
        taskDescription: 'Classify user prompt intent for agent dispatch',
        userPrompt: classificationPrompt,
        systemPrompt: 'You are a fast intent classifier. Return ONLY valid JSON. No markdown fences. No explanation outside the JSON.',
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 800,
      });

      // Parse response
      let parsed: any;
      try {
        // Strip markdown fences if present
        let content = response.content.trim();
        if (content.startsWith('```')) {
          content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
        }
        parsed = JSON.parse(content);
      } catch {
        logger.warn('Intent classification JSON parse failed, using fallback', {
          sessionId,
          rawContent: response.content.slice(0, 200),
        });
        return IntentClassifierService.getFallbackResult(maxAgents);
      }

      // ── T022 [US7]: Capture translatedIdea from LLM response ──
      const translatedIdea = parsed.translatedIdea ? String(parsed.translatedIdea) : undefined;
      if (translatedIdea) {
        logger.info('Non-English input detected, translated idea captured', {
          sessionId, translatedIdea: translatedIdea.slice(0, 100),
        });
      }

      // Validate with Zod
      const result = IntentClassificationResultSchema.safeParse({
        ...parsed,
        maxAgents,
        translatedIdea,
        correctionDetected,
      });

      if (!result.success) {
        logger.warn('Intent classification validation failed', {
          sessionId,
          errors: result.error.issues,
          narrowScope,
        });
        // 064 fix: Zod fallback → broad_exploration with market_data (not forced validation)
        if (narrowScope && (!existingDeliverables || existingDeliverables.length === 0)) {
          logger.info('Zod validation failed + narrowScope + first message: using broad_exploration fallback', { sessionId });
          return {
            ...IntentClassifierService.getFallbackResult(1),
            intent: 'broad_exploration' as any,
            isNarrowRequest: true,
            maxAgents: 1,
            agentRoles: ['product_manager'],
            toolFilter: ['web_search', 'predict_industry_trends'],
            deliverablePlan: [{ cardType: 'market_data', assignedRole: 'product_manager' }],
          };
        }
        if (narrowScope) {
          // Follow-up with narrowScope → use hinted card type if available
          if (hintedCardType) {
            const correctRole = IntentClassifierService.getDefaultRoleForCardType(hintedCardType);
            logger.info('Zod validation failed + narrowScope + hint: forcing hinted type', { sessionId, hintedCardType, correctRole });
            return {
              ...IntentClassifierService.getFallbackResult(1),
              isNarrowRequest: true,
              maxAgents: 1,
              agentRoles: [correctRole],
              deliverablePlan: [{ cardType: hintedCardType, assignedRole: correctRole }],
            };
          }
          return {
            ...IntentClassifierService.getFallbackResult(1),
            isNarrowRequest: true,
            maxAgents: 1,
          };
        }
        return IntentClassifierService.getFallbackResult(maxAgents);
      }

      // Low confidence → use promptType-specific defaults if available, otherwise broad_exploration
      if (result.data.confidence < 0.7) {
        const promptType = result.data.promptType ?? 'general';
        const promptTypeDefaults = PROMPT_TYPE_DELIVERABLE_PLANS[promptType];
        logger.info('Low confidence classification, using prompt-type defaults', {
          sessionId,
          originalIntent: result.data.intent,
          confidence: result.data.confidence,
          promptType,
          hasPromptTypeDefaults: !!promptTypeDefaults,
          narrowScope,
        });

        // 064 fix: low confidence fallback → broad_exploration, not forced validation
        if (narrowScope) {
          // First message (no existing deliverables) → broad research, let the content guide the card type
          if (!existingDeliverables || existingDeliverables.length === 0) {
            logger.info('Low confidence + narrowScope + first message: using broad_exploration fallback', { sessionId });
            return {
              ...result.data,
              intent: 'broad_exploration' as any,
              isNarrowRequest: true,
              maxAgents: 1,
              agentRoles: ['product_manager'],
              toolFilter: ['web_search', 'predict_industry_trends'],
              deliverablePlan: [{ cardType: 'market_data', assignedRole: 'product_manager' }],
            };
          }
          // Follow-up → pick the most relevant single deliverable type
          const firstCardType = promptTypeDefaults?.[0] ?? 'strategy_insight';
          const fallbackRole = IntentClassifierService.getDefaultRoleForCardType(firstCardType);
          logger.info('Low confidence + narrowScope + follow-up: forcing single-deliverable fallback', {
            sessionId, firstCardType, fallbackRole,
          });
          return {
            ...result.data,
            intent: 'follow_up',
            isNarrowRequest: true,
            maxAgents: 1,
            agentRoles: [fallbackRole],
            toolFilter: getToolsForIntent('follow_up'),
            deliverablePlan: [{ cardType: firstCardType, assignedRole: fallbackRole }],
          };
        }

        if (promptTypeDefaults) {
          return {
            ...result.data,
            intent: 'broad_exploration',
            agentRoles: INTENT_ROLE_MAP.broad_exploration,
            toolFilter: getToolsForIntent('broad_exploration'),
            deliverablePlan: promptTypeDefaults.map(cardType => ({
              cardType,
              assignedRole: IntentClassifierService.getDefaultRoleForCardType(cardType),
            })),
          };
        }

        return {
          ...result.data,
          intent: 'broad_exploration',
          agentRoles: INTENT_ROLE_MAP.broad_exploration,
          toolFilter: getToolsForIntent('broad_exploration'),
        };
      }

      // Validate deliverable plan: no duplicates, at least 2 deliverables, valid roles
      const validatedData = { ...result.data };

      // ── T024 [US8]: Override intent to follow_up when correction detected ──
      if (correctionDetected && validatedData.intent !== 'follow_up') {
        logger.info('Correction pattern override: forcing follow_up intent', {
          sessionId, originalIntent: validatedData.intent,
        });
        validatedData.intent = 'follow_up' as any;
        validatedData.isNarrowRequest = true;
        validatedData.correctionDetected = true;
      }

      if (validatedData.deliverablePlan && validatedData.deliverablePlan.length > 0) {
        // Remove duplicate card types
        const seenTypes = new Set<string>();
        validatedData.deliverablePlan = validatedData.deliverablePlan.filter(d => {
          if (seenTypes.has(d.cardType)) return false;
          seenTypes.add(d.cardType);
          return true;
        });

        // Ensure at least 2 deliverables for non-follow_up intents (skip in narrow scope mode)
        if (!narrowScope && validatedData.deliverablePlan.length < 2 && validatedData.intent !== 'follow_up' && validatedData.intent !== 'nonsense') {
          const defaults = DEFAULT_DELIVERABLE_PLANS[validatedData.intent] ?? DEFAULT_DELIVERABLE_PLANS.broad_exploration;
          for (const ct of defaults) {
            if (!seenTypes.has(ct)) {
              validatedData.deliverablePlan.push({
                cardType: ct,
                assignedRole: IntentClassifierService.getDefaultRoleForCardType(ct),
              });
              seenTypes.add(ct);
              if (validatedData.deliverablePlan.length >= 2) break;
            }
          }
        }

        // Validate assigned roles exist in workspace roles
        if (workspaceRoles && workspaceRoles.length > 0) {
          const normalizedWsRoles = new Set(workspaceRoles.map(r => normalizeRole(r)));
          for (const d of validatedData.deliverablePlan) {
            if (!normalizedWsRoles.has(normalizeRole(d.assignedRole))) {
              d.assignedRole = IntentClassifierService.getDefaultRoleForCardType(d.cardType);
            }
          }
        }
      }

      // ── 068 fix: wireframe keyword → HARD override to product_design ────
      // If user explicitly says "wireframe(s)" in their message, force product_design intent
      // regardless of what the LLM classified (prevents personas for wireframe requests)
      if (/\bwireframes?\b/i.test(prompt) && validatedData.intent !== 'product_design') {
        logger.info('Wireframe keyword override: forcing product_design intent', {
          sessionId, originalIntent: validatedData.intent,
        });
        validatedData.intent = 'product_design';
        validatedData.agentRoles = ['product_designer', 'ux_researcher', 'wireframe_designer'];
        validatedData.deliverablePlan = [{ cardType: 'wireframe', assignedRole: 'product_designer' }];
        validatedData.toolFilter = ['create_wireframe', 'create_ui_design', 'web_search'];
        validatedData.maxAgents = 2;
      }

      // ── market_validation intent → ALWAYS force correct deliverable plan ────
      // Whether the LLM classified as market_validation directly, or we override from broad_exploration,
      // ensure the deliverable plan uses validation_report (not personas/competitors from old flow)
      if (
        validatedData.intent === 'market_validation' &&
        (!existingDeliverables || existingDeliverables.length === 0)
      ) {
        logger.info('Enforcing market_validation deliverable plan', {
          sessionId,
          originalRoles: validatedData.agentRoles,
          originalPlan: validatedData.deliverablePlan?.map((d: any) => d.cardType),
        });
        validatedData.agentRoles = ['product_manager'];
        validatedData.deliverablePlan = [
          { cardType: 'validation_report', assignedRole: 'product_manager' },
        ];
        validatedData.toolFilter = ['validate_market', 'web_search'];
        validatedData.maxAgents = 1;
        validatedData.isNarrowRequest = true;
      }

      // 063: Removed first-message validation forcing — let classifier detect natural intent
      // Previously this block forced market_validation on every first message when narrowScope
      // was active, regardless of what the LLM classified. Now the classifier's natural intent
      // detection is trusted, allowing users to start with any research direction.
      //
      // const SPECIFIC_INTENTS = ['product_design', 'technical_architecture'];
      // const isExplicitSpecificRequest = SPECIFIC_INTENTS.includes(validatedData.intent) && validatedData.confidence > 0.85;
      // if (
      //   narrowScope &&
      //   (!existingDeliverables || existingDeliverables.length === 0) &&
      //   validatedData.intent !== 'market_validation' &&
      //   validatedData.intent !== 'nonsense' &&
      //   !isExplicitSpecificRequest
      // ) {
      //   logger.info('First message + narrowScope: forcing market_validation', {
      //     sessionId,
      //     originalIntent: validatedData.intent,
      //     confidence: validatedData.confidence,
      //   });
      //   validatedData.intent = 'market_validation';
      //   validatedData.agentRoles = ['product_manager'];
      //   validatedData.deliverablePlan = [
      //     { cardType: 'validation_report', assignedRole: 'product_manager' },
      //   ];
      //   validatedData.toolFilter = ['validate_market', 'web_search'];
      //   validatedData.maxAgents = 1;
      //   validatedData.isNarrowRequest = true;
      // }

      // Wireframe keyword override — deterministic safety net
      if (/\bwireframes?\b/i.test(prompt)) {
        validatedData.intent = 'product_design';
        validatedData.isNarrowRequest = true;
        if (!validatedData.agentRoles.includes('wireframe_designer')) {
          validatedData.agentRoles.push('wireframe_designer');
        }
        // Ensure wireframe card type is in the deliverable plan
        const hasWireframeCard = validatedData.deliverablePlan?.some(
          (d: any) => d.cardType === 'wireframe'
        );
        if (!hasWireframeCard) {
          if (!validatedData.deliverablePlan) validatedData.deliverablePlan = [];
          validatedData.deliverablePlan.push({
            cardType: 'wireframe',
            assignedRole: 'wireframe_designer',
          });
        }
        logger.info('Wireframe keyword override: forcing product_design intent with wireframe_designer', {
          sessionId,
          originalIntent: result.data.intent,
        });
      }

      // MVP step prompt detection — force narrow scope for step-triggered prompts
      // These prompts come from the MVP Builder steps and should produce 1 focused deliverable,
      // not trigger broad_exploration with 5+ agents
      if (/^Create evidence-informed wireframes|^Recommend a technical architecture|^Generate landing page copy|^Deploy the generated landing page/i.test(prompt)) {
        const stepCardTypes: Record<string, string> = {
          'wireframes': 'wireframe',
          'architecture': 'flowchart',
          'landing page': 'strategy_insight',
          'deploy': 'strategy_insight',
        };

        for (const [keyword, cardType] of Object.entries(stepCardTypes)) {
          if (prompt.toLowerCase().includes(keyword)) {
            validatedData.isNarrowRequest = true;
            validatedData.maxAgents = 1;
            logger.info('MVP step prompt override: forcing narrow scope', {
              sessionId,
              matchedKeyword: keyword,
              cardType,
            });
            break;
          }
        }
      }

      // Broader narrow-request detection: small deliverable plan with high confidence
      if (
        !validatedData.isNarrowRequest &&
        validatedData.deliverablePlan &&
        validatedData.deliverablePlan.length > 0 &&
        validatedData.deliverablePlan.length <= 2 &&
        validatedData.confidence > 0.8
      ) {
        validatedData.isNarrowRequest = true;
        logger.info('Narrow request detected: small deliverable plan with high confidence', {
          sessionId,
          deliverableCount: validatedData.deliverablePlan.length,
          confidence: validatedData.confidence,
        });
      }

      // ── Force hinted card type from [NARROW:cardType] tag ──
      if (hintedCardType) {
        const correctRole = IntentClassifierService.getDefaultRoleForCardType(hintedCardType);
        validatedData.isNarrowRequest = true;
        validatedData.maxAgents = 1;
        // Force the correct agent role for this card type
        validatedData.agentRoles = [correctRole];
        // Force deliverable plan to the hinted type with correct role
        validatedData.deliverablePlan = [{
          cardType: hintedCardType,
          assignedRole: correctRole,
        }];
        logger.info('Forced hinted card type + agent role in deliverable plan', {
          sessionId,
          hintedCardType,
          correctRole,
        });
      }

      const latencyMs = Date.now() - startTime;
      // Track metrics
      classificationMetrics.totalClassifications++;
      classificationMetrics.latencies.push(latencyMs);
      if (classificationMetrics.latencies.length > 1000) classificationMetrics.latencies.shift();
      classificationMetrics.intentDistribution[validatedData.intent] =
        (classificationMetrics.intentDistribution[validatedData.intent] ?? 0) + 1;

      logger.info('Intent classification result', {
        sessionId,
        intent: validatedData.intent,
        confidence: validatedData.confidence,
        promptType: validatedData.promptType,
        platformType: validatedData.platformType,
        sessionMode: validatedData.sessionMode,
        ambiguityScore: validatedData.ambiguityScore,
        agentRoles: validatedData.agentRoles,
        toolFilter: validatedData.toolFilter,
        reasoning: validatedData.reasoning,
        latencyMs,
        isFallback: false,
      });

      return validatedData;

    } catch (error) {
      // Re-throw to be caught by the outer wrapper with timeout handling
      throw error;
    }
  }

  /**
   * Convert classification result into a concrete dispatch plan with actual agents and filtered tools.
   */
  static async buildDispatchPlan(
    classification: IntentClassificationResult,
    workspaceId: string,
    mentionedAgentIds?: string[],
    roleChatTools?: Record<string, { tools: string[] }>,
    gaContext?: boolean,
    jiraContext?: boolean,
    metaAdsContext?: boolean,
    narrowScope?: boolean,
  ): Promise<AgentDispatchPlan> {
    const agentRepo = AppDataSource.getRepository(Agent);

    // @-mention override: use only mentioned agents
    if (mentionedAgentIds && mentionedAgentIds.length > 0) {
      const allAgents = await agentRepo.find({
        where: { workspace: { id: workspaceId } },
      });
      const mentionedAgents = allAgents.filter(a => mentionedAgentIds.includes(a.id));
      if (mentionedAgents.length === 0 && allAgents.length > 0) {
        // Fallback to first agent if mentions don't match
        mentionedAgents.push(allAgents[0]);
      }

      // For overrides, give each agent their full role tools
      const agentTools = new Map<string, string[]>();
      for (const agent of mentionedAgents) {
        const normalized = normalizeRole(agent.role);
        const config = roleChatTools?.[normalized];
        agentTools.set(agent.id, config?.tools ?? ['web_search']);
      }

      return {
        agents: mentionedAgents,
        agentTools,
        agentDeliverableAssignments: new Map(), // @-mention override: no dynamic assignments, use role defaults
        sessionContext: '',
        isOverride: true,
        isFallback: false,
        platformType: classification.platformType ?? 'cross_platform',
        sessionMode: classification.sessionMode ?? 'new_idea',
        intent: classification.intent,
      };
    }

    // Query workspace agents filtered by classified roles
    const allAgents = await agentRepo.find({
      where: { workspace: { id: workspaceId } },
      order: { createdAt: 'ASC' },
    });

    const classifiedRoles = new Set(classification.agentRoles.map(r => normalizeRole(r)));
    let selectedAgents = allAgents.filter(a => classifiedRoles.has(normalizeRole(a.role)));

    // If no agents match the classified roles (workspace may have different roles), fall back to all
    if (selectedAgents.length === 0) {
      logger.warn('No agents match classified roles, falling back to all agents', {
        workspaceId,
        classifiedRoles: Array.from(classifiedRoles),
        availableRoles: allAgents.map(a => normalizeRole(a.role)),
      });
      selectedAgents = allAgents;
    }

    // GA context: union of analytics-relevant agents AND intent-classified agents
    if (gaContext && allAgents.length >= 3) {
      const { isAnalyticsRelevantRole } = require('../config/analytics-roles');
      // GA agents from the full workspace pool (not just intent-selected)
      const gaAgents = allAgents.filter(a => isAnalyticsRelevantRole(a.role));
      const intentAgents = [...selectedAgents];
      const gaAgentIds = new Set(gaAgents.map(a => a.id));
      // Union: all GA agents + intent agents not already in GA set
      const unionAgents = [...gaAgents, ...intentAgents.filter(a => !gaAgentIds.has(a.id))];
      if (unionAgents.length > classification.maxAgents) {
        // Keep all GA agents first, fill remaining with intent agents
        selectedAgents = unionAgents.slice(0, Math.max(classification.maxAgents, gaAgents.length));
      } else {
        selectedAgents = unionAgents;
      }
      logger.info('GA context union routing applied', {
        workspaceId,
        gaAgents: gaAgents.length,
        intentAgents: intentAgents.length,
        unionSize: unionAgents.length,
        totalDispatched: selectedAgents.length,
        filteredRoles: selectedAgents.map(a => a.role),
      });
    }

    // Jira context: force tools to include Jira tools and skip web search
    if (jiraContext) {
      // Use only the product_manager or first available agent
      if (selectedAgents.length > 1) {
        const pmAgent = selectedAgents.find(a => a.role.toLowerCase().includes('product') || a.role.toLowerCase().includes('manager'));
        selectedAgents = pmAgent ? [pmAgent] : [selectedAgents[0]];
      }
    }

    // Meta Ads context: use only marketing_specialist or first available agent
    if (metaAdsContext) {
      if (selectedAgents.length > 1) {
        const marketingAgent = selectedAgents.find(a => a.role.toLowerCase().includes('marketing'));
        selectedAgents = marketingAgent ? [marketingAgent] : [selectedAgents[0]];
      }
    }

    // Deduplicate: keep only 1 agent per normalized role (first match wins)
    const seenRoles = new Set<string>();
    selectedAgents = selectedAgents.filter(a => {
      const role = normalizeRole(a.role);
      if (seenRoles.has(role)) return false;
      seenRoles.add(role);
      return true;
    });

    // ── Narrow request scoping ─────────────────────────────────────────────
    // Auto-set isNarrowRequest when narrowScope parameter is true (061 fix)
    if (narrowScope && !classification.isNarrowRequest) {
      classification.isNarrowRequest = true;
      logger.info('Auto-set isNarrowRequest from narrowScope parameter', { sessionId: workspaceId });
    }

    // 065 fix: force single agent for broad_exploration + narrowScope
    if (narrowScope && classification.intent === 'broad_exploration') {
      classification.agentRoles = ['product_manager'];
      classification.maxAgents = 1;
      logger.info('065: Forced single PM agent for broad_exploration + narrowScope', { sessionId: workspaceId });
    }

    // For narrow requests, cap agents to those whose primary cardType matches
    // the deliverable plan, and limit deliverables to max 1 entry.
    if (classification.isNarrowRequest && classification.deliverablePlan && classification.deliverablePlan.length > 0) {
      const planCardTypes = new Set(classification.deliverablePlan.map(d => d.cardType));

      // Filter agents to only those that can produce a requested card type
      const narrowFiltered = selectedAgents.filter(a => {
        const profile = CapabilityMatcher.buildProfile(a);
        return Array.from(planCardTypes).some(ct => CapabilityMatcher.scoreAgent(profile, ct) > 0);
      });

      // Safety net: only apply if filtering leaves at least 1 agent
      if (narrowFiltered.length > 0) {
        selectedAgents = narrowFiltered;
      }

      // Cap at 1 agent for narrow requests (single deliverable flow)
      if (selectedAgents.length > 1) {
        selectedAgents = selectedAgents.slice(0, 1);
      }

      // Limit deliverable plan to exactly 1 entry (single deliverable flow — 061 fix)
      if (classification.deliverablePlan.length > 1) {
        // Prefer hinted card type if available
        const hinted = classification.deliverablePlan.find(d =>
          d.cardType === classification.toolFilter?.[0] || d.cardType === classification.deliverablePlan![0].cardType
        );
        classification.deliverablePlan = hinted ? [hinted] : [classification.deliverablePlan[0]];
      }

      logger.info('Narrow request: capping agents', {
        agentCount: selectedAgents.length,
        deliverableCount: classification.deliverablePlan.length,
        sessionId: workspaceId,
      });
    }

    // ── Wireframe agent fallback ──────────────────────────────────────────
    // If wireframe_designer was classified but no agent matches that role,
    // fall back to a UX-related agent and ensure wireframe deliverables
    if (classification.agentRoles?.some(r => normalizeRole(r) === 'wireframe_designer')) {
      const hasWireframeAgent = selectedAgents.some(a =>
        normalizeRole(a.role) === 'wireframe_designer'
      );
      if (!hasWireframeAgent) {
        // Find any UX-related agent from the full workspace as fallback
        const uxFallbackRoles = ['ux_designer', 'product_designer', 'ui_designer', 'ux_ui_designer', 'head_of_ux'];
        const uxFallback = allAgents.find(a => {
          const role = normalizeRole(a.role);
          return uxFallbackRoles.includes(role);
        });
        if (uxFallback && !selectedAgents.some(a => a.id === uxFallback.id)) {
          selectedAgents.push(uxFallback);
        }
        // Determine which agent will produce wireframes
        const wireframeProducer = uxFallback ?? selectedAgents[0];
        if (wireframeProducer) {
          // Ensure the deliverable plan includes wireframe assigned to the fallback agent's role
          const producerRole = normalizeRole(wireframeProducer.role);
          const plan = classification.deliverablePlan ?? [];
          const hasWireframeDeliverable = plan.some(d => d.cardType === 'wireframe');
          if (!hasWireframeDeliverable) {
            plan.push({ cardType: 'wireframe', assignedRole: producerRole });
            classification.deliverablePlan = plan;
          } else {
            // Re-assign existing wireframe deliverable to the fallback agent's role
            for (const d of plan) {
              if (d.cardType === 'wireframe') {
                d.assignedRole = producerRole;
              }
            }
          }
          logger.info('Wireframe fallback: using agent as wireframe producer', {
            agentId: wireframeProducer.id,
            agentName: wireframeProducer.name,
            originalRole: wireframeProducer.role,
            workspaceId,
          });
        }
      }
    }

    // Cap at maxAgents
    const effectiveMaxAgents = narrowScope ? 1 : classification.maxAgents;
    if (selectedAgents.length > effectiveMaxAgents) {
      selectedAgents = selectedAgents.slice(0, effectiveMaxAgents);
    }

    // Smart agent count: if deliverable plan has fewer than 3 unique card types, cap at 2 agents
    if (classification.deliverablePlan && classification.deliverablePlan.length > 0) {
      const uniqueCardTypes = new Set(classification.deliverablePlan.map(d => d.cardType));
      if (uniqueCardTypes.size < 3 && selectedAgents.length > 2) {
        logger.info('Agent count capped to 2 (fewer than 3 deliverable types)', {
          workspaceId,
          uniqueCardTypes: Array.from(uniqueCardTypes),
          originalCount: selectedAgents.length,
        });
        selectedAgents = selectedAgents.slice(0, 2);
      }
    }

    // ── Dynamic per-card-type agent capping ──────────────────────────────
    // Ensure at most 1 agent is selected per deliverable card type.
    // Uses CapabilityMatcher to dynamically detect which agents can produce
    // each card type (score > 0) — no hardcoded role lists.
    if (classification.deliverablePlan && classification.deliverablePlan.length > 0) {
      const requestedCardTypes = new Set(classification.deliverablePlan.map(d => d.cardType));
      for (const cardType of requestedCardTypes) {
        const capableAgents = selectedAgents.filter(a => {
          const profile = CapabilityMatcher.buildProfile(a);
          return CapabilityMatcher.scoreAgent(profile, cardType) > 0;
        });
        if (capableAgents.length > 1) {
          // Keep the best-scored agent, remove others
          const ranked = CapabilityMatcher.findBestAgent(capableAgents, cardType);
          const keepAgent = ranked[0].agent;
          const removeIds = new Set(capableAgents.filter(a => a.id !== keepAgent.id).map(a => a.id));
          // Only remove an agent if ALL their assigned card types have another capable agent
          for (const removeId of removeIds) {
            const agentOtherTypes = classification.deliverablePlan
              .filter(d => normalizeRole(d.assignedRole) === normalizeRole(selectedAgents.find(a => a.id === removeId)?.role ?? ''))
              .map(d => d.cardType)
              .filter(ct => ct !== cardType);
            // Agent has unique responsibilities beyond this card type — don't remove, just reassign
            if (agentOtherTypes.length > 0) {
              // Remove only the duplicate card type assignment from the plan
              classification.deliverablePlan = classification.deliverablePlan.filter(
                d => !(d.cardType === cardType && normalizeRole(d.assignedRole) === normalizeRole(selectedAgents.find(a => a.id === removeId)?.role ?? ''))
              );
              logger.info('Removed duplicate card type from agent plan', { cardType, agentId: removeId });
            } else {
              selectedAgents = selectedAgents.filter(a => a.id !== removeId);
              logger.info('Removed duplicate-capability agent', { cardType, removedAgent: removeId, kept: keepAgent.name });
            }
          }
        }
      }
    }

    // Ensure broad_exploration has diverse deliverables (skip in narrow scope)
    if (!narrowScope && classification.intent === 'broad_exploration' && classification.deliverablePlan) {
      const uniqueCardTypes = new Set(classification.deliverablePlan.map(d => d.cardType));
      const essentialTypes = ['persona_profile', 'wireframe', 'competitor_landscape', 'market_data', 'strategy_insight'];
      for (const essential of essentialTypes) {
        if (!uniqueCardTypes.has(essential)) {
          classification.deliverablePlan.push({ cardType: essential, assignedRole: IntentClassifierService.getDefaultRoleForCardType(essential) });
          logger.info('Added missing essential deliverable type', { workspaceId, cardType: essential });
        }
      }
    }

    // Ensure broad_exploration dispatches at least 5 agents when workspace has 5+ available
    // Only add agents that can contribute a REAL deliverable (not just agent_summary)
    // Skip in narrow scope — user wants focused output, not comprehensive analysis
    const MIN_BROAD_AGENTS = Math.min(5, classification.maxAgents);
    if (
      !narrowScope &&
      classification.intent === 'broad_exploration' &&
      allAgents.length >= MIN_BROAD_AGENTS &&
      selectedAgents.length < MIN_BROAD_AGENTS
    ) {
      const selectedIds = new Set(selectedAgents.map(a => a.id));
      const selectedRoles = new Set(selectedAgents.map(a => normalizeRole(a.role)));
      const candidateAgents = allAgents.filter(a =>
        !selectedIds.has(a.id) && !selectedRoles.has(normalizeRole(a.role))
      );
      const addedAgents: string[] = [];
      const skippedAgents: string[] = [];
      for (const candidate of candidateAgents) {
        if (selectedAgents.length >= MIN_BROAD_AGENTS) break;

        // Dynamically find a real deliverable for this agent using CapabilityMatcher
        const profile = CapabilityMatcher.buildProfile(candidate);
        const allCardTypes = cardTypeRegistry.allTypeIds();
        const existingCardTypes = new Set(
          (classification.deliverablePlan ?? []).map(d => d.cardType)
        );
        const scoredTypes = allCardTypes
          .map(ct => ({ cardType: ct, score: CapabilityMatcher.scoreAgent(profile, ct) }))
          .filter(s => s.score > 0 && !existingCardTypes.has(s.cardType))
          .sort((a, b) => b.score - a.score);

        const bestType = scoredTypes[0];
        if (!bestType) {
          // No unique deliverable available — skip this agent entirely
          skippedAgents.push(`${candidate.name} (${candidate.role})`);
          continue;
        }

        selectedAgents.push(candidate);
        addedAgents.push(`${candidate.name} (${candidate.role}) → ${bestType.cardType}`);
        if (classification.deliverablePlan) {
          classification.deliverablePlan.push({
            cardType: bestType.cardType,
            assignedRole: normalizeRole(candidate.role),
          });
        }
      }
      if (addedAgents.length > 0 || skippedAgents.length > 0) {
        logger.info('📊 Agent count enforcement for broad_exploration', {
          added: addedAgents,
          skipped: skippedAgents,
          totalAgents: selectedAgents.length,
          workspaceId,
        });
      }
    }

    // ── Build per-agent deliverable assignments from the deliverable plan ──
    const agentTools = new Map<string, string[]>();
    const agentDeliverableAssignments = new Map<string, AgentDeliverableConfig>();

    if (classification.deliverablePlan && classification.deliverablePlan.length > 0) {
      // Deduplicate: keep only the first assignment for each card type
      const seenCardTypes = new Set<string>();
      const dedupedPlan = classification.deliverablePlan.filter(item => {
        if (seenCardTypes.has(item.cardType)) {
          logger.info('Dedup: removing duplicate card type assignment', {
            cardType: item.cardType,
            droppedRole: item.assignedRole,
          });
          return false;
        }
        seenCardTypes.add(item.cardType);
        return true;
      });

      // Group deliverable plan items by assigned role
      const roleToDeliverables = new Map<string, typeof dedupedPlan>();
      for (const item of dedupedPlan) {
        const role = normalizeRole(item.assignedRole);
        if (!roleToDeliverables.has(role)) roleToDeliverables.set(role, []);
        roleToDeliverables.get(role)!.push(item);
      }

      // Assign deliverables to agents based on their role
      for (const agent of selectedAgents) {
        const normalized = normalizeRole(agent.role);
        const assignments = roleToDeliverables.get(normalized) ?? [];

        if (assignments.length > 0) {
          const cardTypes = assignments.map(a => a.cardType);
          // Collect tools needed for assigned card types (registry-first, fallback to CARD_TYPE_TOOL_MAP)
          const tools = new Set<string>(['web_search']);
          for (const ct of cardTypes) {
            const regDef = cardTypeRegistry.get(ct);
            const ctTools = regDef ? regDef.toolIds : CARD_TYPE_TOOL_MAP[ct];
            if (ctTools) ctTools.forEach(t => tools.add(t));
          }
          // Build prompt suffix from card type templates (registry-first, fallback)
          const promptParts = cardTypes
            .map(ct => cardTypeRegistry.getPromptTemplate(ct) || CARD_TYPE_PROMPT_TEMPLATES[ct])
            .filter(Boolean);

          // When GA context is present, add instruction to use the actual analytics data
          if (gaContext) {
            promptParts.push(
              `GOOGLE ANALYTICS DATA: The user's message contains real Google Analytics data (sessions, users, bounce rate, top pages, sources, countries). ` +
              `You MUST use ONLY this provided data to create your deliverable. Do NOT fabricate, project, or estimate numbers — use the exact values from the "[Google Analytics Context]" section. ` +
              `If all metrics are zero, state clearly that "No traffic data is available for the selected period" and suggest actionable next steps to start getting traffic. ` +
              `Do NOT invent fake user counts, conversion rates, or projections.`
            );
          }

          // When Jira context is present, add instruction to use Jira tools
          if (jiraContext) {
            // Force Jira tools into this agent's tool set
            tools.add('search_jira_issues');
            tools.add('get_jira_issue_details');
            tools.add('get_current_sprint');
            tools.add('get_board_overview');
            // Remove web search tools — this is a Jira query, not a web research task
            tools.delete('web_search');
            tools.delete('research_competitors');
            tools.delete('analyze_competitors');

            promptParts.push(
              `JIRA PROJECT DATA: The user has Jira connected (project context is in the message). ` +
              `You MUST use the search_jira_issues tool to fetch REAL data from the user's Jira project. ` +
              `CRITICAL: When calling search_jira_issues, do NOT pass the "assignee" parameter unless the user explicitly provides a person's name. ` +
              `"List my tasks" or "Show tasks" means ALL tasks in the project — call with NO filters (empty args or just maxResults). ` +
              `Your agent persona name is NOT the Jira user — never use your persona name as an assignee filter. ` +
              `Do NOT fabricate issues, statuses, or project data. Query the actual Jira API using the tools available. ` +
              `Present the results in a clear, organized format with issue keys (e.g., PROJ-123), statuses, and summaries.`
            );
          }

          // When Meta Ads context is present, add instruction to use Meta Ads read tools
          if (metaAdsContext) {
            tools.add('list_meta_campaigns');
            tools.add('get_meta_campaign_insights');
            tools.add('get_meta_ad_account_info');
            tools.add('get_meta_insights');
            tools.add('list_meta_adsets');
            tools.add('get_meta_adset_details');
            tools.add('list_meta_ads');
            tools.add('get_meta_ad_details');
            tools.add('get_meta_ad_creatives');
            tools.add('search_meta_interests');
            tools.add('get_meta_interest_suggestions');
            tools.add('search_meta_behaviors');
            tools.add('search_meta_demographics');
            tools.add('search_meta_geo_locations');
            tools.add('search_meta_ads');
            tools.delete('web_search');
            tools.delete('research_competitors');
            tools.delete('analyze_competitors');

            promptParts.push(
              `META ADS DATA: The user has Meta Ads connected. ` +
              `You have full access to their Meta Ads account data. Available tools:\n` +
              `- list_meta_campaigns → ALWAYS call this first to get ALL campaign IDs and names\n` +
              `- get_meta_campaign_insights / get_meta_insights → performance metrics (get_meta_insights supports breakdowns by age/gender/placement/device/country)\n` +
              `- list_meta_adsets / get_meta_adset_details → drill into ad sets, targeting, budgets\n` +
              `- list_meta_ads / get_meta_ad_details → individual ad info\n` +
              `- get_meta_ad_creatives → creative content (text, images, CTAs)\n` +
              `- search_meta_interests / get_meta_interest_suggestions → targeting research\n` +
              `- search_meta_behaviors / search_meta_demographics → audience targeting\n` +
              `- search_meta_geo_locations → geographic targeting\n` +
              `- search_meta_ads → search across all objects\n\n` +
              `CRITICAL RULES:\n` +
              `1. ALWAYS call list_meta_campaigns FIRST with NO filters and default limit to get ALL campaigns.\n` +
              `2. ALWAYS present the FULL list of campaigns to the user, even if they ask about a specific one.\n` +
              `3. If the user asks about "last", "latest", or "most recent" campaign, list ALL campaigns first, then identify the most recent by created_time and get its insights.\n` +
              `4. Do NOT fabricate data. Present real metrics from the user's ad account.\n` +
              `5. When getting insights, call get_meta_campaign_insights for each campaign the user asks about.`
            );
          }

          const promptSuffix = promptParts.join('\n\n');

          agentTools.set(agent.id, Array.from(tools));
          agentDeliverableAssignments.set(agent.id, {
            cardTypes,
            tools: Array.from(tools),
            promptSuffix,
          });
        } else {
          // Agent has no specific deliverable assignment — give role defaults
          const roleTools = roleChatTools?.[normalized]?.tools ?? ['web_search'];
          agentTools.set(agent.id, roleTools);
        }
      }

      // ── Redistribute unmatched deliverables round-robin to selected agents ──
      const assignedAgentRoles = new Set(selectedAgents.map(a => normalizeRole(a.role)));
      const unmatchedDeliverables = dedupedPlan.filter(item => !assignedAgentRoles.has(normalizeRole(item.assignedRole)));

      if (unmatchedDeliverables.length > 0 && selectedAgents.length > 0) {
        logger.info('Redistributing unmatched deliverables', {
          count: unmatchedDeliverables.length,
          cardTypes: unmatchedDeliverables.map(d => d.cardType),
          targetAgents: selectedAgents.map(a => a.name),
        });

        let agentIdx = 0;
        for (const item of unmatchedDeliverables) {
          const agent = selectedAgents[agentIdx % selectedAgents.length];
          const existing = agentDeliverableAssignments.get(agent.id);

          if (existing) {
            // Append to existing assignment
            existing.cardTypes.push(item.cardType);
            const regDef = cardTypeRegistry.get(item.cardType);
            const ctTools = regDef ? regDef.toolIds : CARD_TYPE_TOOL_MAP[item.cardType];
            if (ctTools) ctTools.forEach(t => { if (!existing.tools.includes(t)) existing.tools.push(t); });
            const suffix = cardTypeRegistry.getPromptTemplate(item.cardType) || CARD_TYPE_PROMPT_TEMPLATES[item.cardType];
            if (suffix) existing.promptSuffix += '\n\n' + suffix;
            // Update agentTools too
            agentTools.set(agent.id, [...existing.tools]);
          } else {
            // Create new assignment for this agent
            const tools = new Set<string>(['web_search']);
            const regDef = cardTypeRegistry.get(item.cardType);
            const ctTools = regDef ? regDef.toolIds : CARD_TYPE_TOOL_MAP[item.cardType];
            if (ctTools) ctTools.forEach(t => tools.add(t));
            const promptSuffix = cardTypeRegistry.getPromptTemplate(item.cardType) || (CARD_TYPE_PROMPT_TEMPLATES[item.cardType] ?? '');
            agentTools.set(agent.id, Array.from(tools));
            agentDeliverableAssignments.set(agent.id, {
              cardTypes: [item.cardType],
              tools: Array.from(tools),
              promptSuffix,
            });
          }
          agentIdx++;
        }
      }
    } else {
      // No deliverable plan — fall back to role-based tool intersection (original behavior)
      const intentTools = new Set(classification.toolFilter);
      for (const agent of selectedAgents) {
        const normalized = normalizeRole(agent.role);
        const roleTools = roleChatTools?.[normalized]?.tools ?? ['web_search'];
        const filtered = roleTools.filter(t => intentTools.has(t));
        agentTools.set(agent.id, filtered.length > 0 ? filtered : ['web_search']);
      }
    }

    return {
      agents: selectedAgents,
      agentTools,
      agentDeliverableAssignments,
      sessionContext: '',
      isOverride: false,
      isFallback: false,
      platformType: classification.platformType ?? 'cross_platform',
      sessionMode: classification.sessionMode ?? 'new_idea',
      intent: classification.intent,
    };
  }

  /**
   * Build a summary of existing deliverables in a session for dedup context.
   */
  static async buildDeliverableSummary(sessionId: string): Promise<SessionDeliverableSummary[]> {
    const chatRepo = AppDataSource.getRepository(UserAgentChat);
    const agentMessages = await chatRepo.find({
      where: { projectId: sessionId, senderType: 'agent' },
      relations: ['agent'],
      order: { timestamp: 'ASC' },
    });

    const summaries: SessionDeliverableSummary[] = [];
    for (const msg of agentMessages) {
      if (msg.cardType) {
        summaries.push({
          agentName: msg.agent?.name ?? 'Unknown',
          agentRole: msg.agent?.role ?? 'advisor',
          deliverableType: msg.cardType,
          deliverableLabel: (msg.content ?? '').slice(0, 50),
        });
      }
    }

    return summaries;
  }

  /**
   * Fallback result when classification fails — dispatch all agents with all tools.
   */
  private static getFallbackResult(maxAgents: number): IntentClassificationResult {
    const defaultPlan = DEFAULT_DELIVERABLE_PLANS.broad_exploration;
    return {
      intent: 'broad_exploration',
      confidence: 0,
      agentRoles: INTENT_ROLE_MAP.broad_exploration,
      toolFilter: ALL_KNOWN_TOOLS(),
      reasoning: 'Fallback — classification failed or unavailable',
      maxAgents,
      deliverablePlan: defaultPlan.map(cardType => ({
        cardType,
        assignedRole: IntentClassifierService.getDefaultRoleForCardType(cardType),
      })),
    };
  }

  /**
   * Get the default agent role for a given card type (used in fallback deliverable plans).
   * Uses registry capabilities to derive the best role, falling back to hardcoded map.
   */
  private static getDefaultRoleForCardType(cardType: string): string {
    // Dynamic lookup: use CapabilityMatcher to find the best role based on
    // the card type's required capabilities from the registry
    const bestRole = CapabilityMatcher.getBestRoleForCardType(cardType);
    if (bestRole) return bestRole;

    // Absolute fallback for card types with no registered capabilities
    return 'product_manager';
  }
}
