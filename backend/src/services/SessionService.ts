import { randomUUID } from 'crypto';
import { MoreThan } from 'typeorm';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { UserAgentChat } from '../models/UserAgentChat';
import { Agent } from '../models/Agent';
import { Task } from '../models/Task';
import { Workspace } from '../models/Workspace';
import { emitToWorkspace, emitToUser, broadcastAdminChatActivity } from '../websocket/WebSocketService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { ResearchToolRegistry } from './ResearchToolRegistry';
import { ToolExecutionService } from './ToolExecutionService';
import { SearXNGService as SerperService } from './SearXNGService';
import { IntentClassifierService } from './IntentClassifierService';
import { ProductExtractionService } from './ProductExtractionService';
import { CreditService, InsufficientCreditsError, MessageComplexity } from './CreditService';
import { GlobalSettings } from '../models/GlobalSettings';
import { logger } from '../config/logger';
import type { CardType, CardData, CrossProjectCardData, AgentSummaryCardData } from '../types/chat.types';
import type { CreateSessionDto, SendMessageDto } from '../schemas/session.schemas';
import type { AgentDispatchPlan, AgentDeliverableConfig, PlatformType } from '../schemas/intent-classifier';
import type { ProductProfile } from '../types/product-profile.types';
import { CARD_TYPE_TOOL_MAP, CARD_TYPE_PROMPT_TEMPLATES, CARD_TYPE_REQUIRES_WEB_SEARCH } from '../config/deliverable-registry';
import { deliverableOrchestrator } from './DeliverableOrchestrator';
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { ValidationPipeline } from './ValidationPipeline';
import { RetryContext } from '../types/deliverable.types';
import { PromptBuilder } from './PromptBuilder';
import { formatRoleLabel } from '../utils/formatRoleLabel';
import { checkPromptSafety } from '../utils/PromptSafetyUtils';
import { executeCreateFlowchart } from '../tools/flowchartTool';
import { executeCreateERD } from '../tools/erdTool';

// ── Platform Type → Wireframe Device Instructions ───────────────────────────

function getWireframeDeviceInstructions(platformType: PlatformType): string {
  return `WIREFRAME DEVICE TYPE — CLASSIFIED PLATFORM: "${platformType}"
Based on the platform classification above, choose the correct deviceType for EACH wireframe screen:
- deviceType must be "mobile", "tablet", or "desktop"
- "mobile" uses "single-column" layout with bottom navigation
- "desktop" uses "sidebar-left" or "two-column" layout with top navigation
- "tablet" uses "two-column" or "single-column" with top navigation

PLATFORM GUIDELINES:
- mobile_app → ALL screens should be "mobile" (this is a phone app)
- web_app → ALL screens should be "desktop" (this is a browser/SaaS product)
- tablet_app → ALL screens should be "tablet" (this is a tablet product)
- cross_platform → Use the device type that matches each screen's purpose (consumer screens = mobile, admin/dashboard = desktop)

Apply your judgment: if the user describes a "fitness app", that's mobile. If they describe an "analytics dashboard", that's desktop. The platform classification gives you the primary direction — follow it.`;
}

// ── Role-Based Chat Tool Configuration ──────────────────────────────────────

interface RoleChatToolConfig {
  tools: string[];
  primaryTools: string[];           // Subset of tools — agent MUST use at least 1
  cardType: CardType;
  secondaryCardTypes: CardType[];   // Additional card types agent can produce
  systemPromptSuffix: string;       // Role-specific behavior instructions (required)
  minDeliverables: number;          // Minimum deliverables per analysis (1-4)
}

const ROLE_CHAT_TOOLS: Record<string, RoleChatToolConfig> = {
  // ── Product & Strategy ───────────────────────────────────────────────────
  product_manager: {
    tools: ['research_competitors', 'analyze_competitors', 'predict_industry_trends', 'create_swot_analysis', 'create_comparison_matrix', 'visualize_data', 'get_google_analytics_data', 'validate_market'],
    primaryTools: ['research_competitors', 'analyze_competitors'],
    cardType: 'competitor_landscape' as CardType,
    secondaryCardTypes: ['comparison_matrix' as CardType, 'strategy_insight' as CardType, 'data_chart' as CardType, 'monetization_analysis' as CardType],
    systemPromptSuffix: 'Produce comprehensive competitive analysis: (1) competitor landscape with 5+ competitors including their pricing, strengths, weaknesses, and market position, (2) comparison matrix showing feature gaps between competitors, (3) strategic insight with market positioning recommendations. Use your available tools to gather real competitive data.\n\nCRITICAL COMPETITOR DATA RULES:\n- Every competitor MUST have: name (full company name, not fragments), description (1-2 sentences about what they do), at least 2 strengths, at least 2 weaknesses, pricing info, and marketPosition.\n- If research tools return incomplete competitor data, infer weaknesses from their market positioning and product gaps.\n- Do NOT include competitors with incomplete names (fragments like \'See\' or \'Merchants\' are NOT valid competitor names).\n- Include 5-7 competitors total. Breadth AND quality matter — 5 is the absolute minimum.\n\nCOMPETITOR DISCOVERY REQUIREMENTS:\nYou MUST find 5-7 real competitors in the market. If your initial search returns fewer than 5:\n1. Try alternative search queries: "best [domain] services [currentYear]", "[domain] market leaders"\n2. Look for competitor names mentioned in review articles and listicles\n3. For each competitor, ensure you have: name, description, pricing, 2+ strengths, 2+ weaknesses\n4. If pricing is not found, perform a targeted search: "[competitor name] pricing plans"\n5. Do NOT accept fewer than 5 competitors without exhausting all search strategies\n\nDATA COMPLETENESS:\nFor EACH competitor, verify:\n- Description: 1-2 sentences about what they do (not just their tagline)\n- Pricing: Specific numbers preferred, ranges acceptable, "Unknown" only as last resort\n- Strengths: At least 2, based on actual product features or reviews\n- Weaknesses: At least 2, based on actual user complaints or missing features\n\nCOMPARISON MATRIX RULE:\nThe user\'s product is an IDEA that does NOT exist yet. When producing comparison_matrix cards, ALL features for the user\'s product MUST be rated as "planned" — NEVER use "full", "partial", checkmarks, or emoji for the user\'s product. Only real existing competitors should have "full"/"partial"/"none" ratings.\n\nSTRATEGY INSIGHT QUALITY (when producing strategy_insight cards):\n- Each point: title + 1-sentence actionable recommendation (15-30 words max). Include a specific number or metric.\n- Each point MUST reference at least one competitor by name from your research.\n- Each point MUST include a concrete, measurable recommendation (e.g., "target the X segment" or "price 20% below Y").\n- Summary: 1 sentence (max 25 words) with a specific strategic direction.\n- Do NOT produce generic advice like "leverage unique offerings" — cite specific data.\n- EXAMPLE of GOOD insight: "Price at $12/mo undercutting FreshBooks ($17/mo), targeting 2.3M freelancers who lack automated payment reminders."\n- EXAMPLE of BAD insight (too vague): "Focus on differentiation by targeting underserved markets with competitive pricing and unique features."',
    minDeliverables: 3,
  },
  product_owner: {
    tools: ['research_competitors', 'analyze_competitors', 'create_swot_analysis', 'get_google_analytics_data'],
    primaryTools: ['research_competitors', 'create_swot_analysis'],
    cardType: 'competitor_landscape' as CardType,
    secondaryCardTypes: ['swot_analysis' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Produce product ownership analysis: (1) competitive landscape with key competitors, (2) SWOT analysis for the product. Focus on user stories, backlog prioritization, and competitive positioning.\n\nCRITICAL COMPETITOR DATA RULES:\n- Every competitor MUST have: name (full company name), description (1-2 sentences), at least 2 strengths, at least 2 weaknesses, pricing, and marketPosition.\n- If research tools return incomplete data, infer weaknesses from market positioning.\n- Do NOT include competitors with fragment names. Include 5-7 competitors total. 5 is the absolute minimum.\n\nSTRATEGY INSIGHT QUALITY (when producing strategy_insight cards):\n- Each point: title + 1-sentence actionable recommendation (15-30 words max). Include a specific number or metric.\n- Each point MUST reference at least one competitor by name from your research.\n- Each point MUST include a concrete, measurable recommendation (e.g., "target the X segment" or "price 20% below Y").\n- Summary: 1 sentence (max 25 words) with a specific strategic direction.\n- Do NOT produce generic advice like "leverage unique offerings" — cite specific data.',
    minDeliverables: 2,
  },
  product_strategist: {
    tools: ['research_competitors', 'predict_industry_trends', 'create_swot_analysis', 'visualize_data', 'get_google_analytics_data'],
    primaryTools: ['predict_industry_trends', 'create_swot_analysis'],
    cardType: 'strategy_insight' as CardType,
    secondaryCardTypes: ['swot_analysis' as CardType, 'market_data' as CardType, 'data_chart' as CardType],
    systemPromptSuffix: 'Produce strategic analysis: (1) strategy insight covering long-term product vision, market positioning, and strategic differentiation, (2) SWOT analysis or market trend forecast with data. Use predict_industry_trends for market forecasting and create_swot_analysis for strategic evaluation.\n\nSTRATEGY INSIGHT RULES:\n- Strategy insight cards MUST contain 3-5 distinct strategy points. Each point MUST have a label, a 1-sentence actionable recommendation (15-30 words max) with a specific number or metric, and a priority (high/medium/low).\n- Summary: 1 sentence (max 25 words) with a specific strategic direction.\n- Single-point strategy cards are NOT acceptable.\n\nDATA CHART RULES:\n- Data chart values MUST come from tool research results. Include a \'source\' field per data point.\n- If no quantitative data is available from tools, use qualitative categories instead of fabricating percentages.\n\nSTRATEGY INSIGHT QUALITY (when producing strategy_insight cards):\n- Each point: title + 1-sentence actionable recommendation (15-30 words max). Include a specific number or metric.\n- Each point MUST reference at least one competitor by name from your research.\n- Each point MUST include a concrete, measurable recommendation (e.g., "target the X segment" or "price 20% below Y").\n- Summary: 1 sentence (max 25 words) with a specific strategic direction.\n- Do NOT produce generic advice like "leverage unique offerings" — cite specific data.',
    minDeliverables: 2,
  },

  // ── Design & UX ─────────────────────────────────────────────────────────
  ux_designer: {
    tools: ['create_persona', 'create_journey_map', 'create_user_flow', 'create_wireframe', 'web_search'],
    primaryTools: ['create_persona', 'create_journey_map', 'create_wireframe'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['journey_map' as CardType, 'wireframe' as CardType],
    systemPromptSuffix: 'Produce comprehensive UX analysis: (1) 2-3 distinct user personas with different demographics, goals, and pain points, (2) customer journey map for the primary persona showing touchpoints, emotions, and opportunities, (3) wireframes for key screens (number based on product complexity). Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words) describing their background, daily context, and relationship to the product category. Do NOT leave bio empty.\nJOURNEY MAP RULES: Every journey map stage MUST have at least 1 painPoint and 1 opportunity. Even positive stages have potential friction — note them. Never return empty painPoints or opportunities arrays.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. CRITICAL: If the user names specific screens (e.g., "menu, cart, checkout, tracking"), call create_wireframe ONCE PER NAMED SCREEN with that screen name as pageName. If the user does not name specific screens, create 3-4 key screens for the app (e.g., Home, Dashboard, Profile, Settings). For a single-page concept, one wireframe is fine. Each call produces a separate screen with a unique pageName.',
    minDeliverables: 3,
  },
  ux_researcher: {
    tools: ['create_persona', 'create_journey_map', 'conduct_ai_interview', 'create_wireframe', 'web_search', 'get_google_analytics_data'],
    primaryTools: ['conduct_ai_interview', 'create_persona'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['journey_map' as CardType, 'wireframe' as CardType],
    systemPromptSuffix: 'Produce comprehensive user research: (1) AI interview insights from target user personas, (2) 2-3 user personas based on research with distinct demographics, goals, and pain points, (3) journey map or wireframe. Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words) describing their background, daily context, and relationship to the product category. Do NOT leave bio empty.\nJOURNEY MAP RULES: Every stage MUST have at least 1 painPoint and 1 opportunity. Never return empty arrays.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. Analyze the prompt to determine screen count: for apps/platforms with multiple features, call create_wireframe multiple times (one per key screen). For single-page concepts, one wireframe is fine. Each call produces a separate screen with a unique pageName.',
    minDeliverables: 3,
  },
  product_designer: {
    tools: ['create_persona', 'create_journey_map', 'create_user_flow', 'create_wireframe', 'web_search'],
    primaryTools: ['create_persona', 'create_journey_map', 'create_wireframe'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['journey_map' as CardType, 'wireframe' as CardType],
    systemPromptSuffix: 'Produce comprehensive UX analysis: (1) 2-3 distinct user personas with different demographics and use cases, (2) customer journey map for the primary persona, (3) wireframes for key screens (number based on product complexity) of the product. Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words) describing their background, daily context, and relationship to the product category. Do NOT leave bio empty.\nJOURNEY MAP RULES: Every stage MUST have at least 1 painPoint and 1 opportunity. Never return empty arrays.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. Analyze the user\'s prompt to determine how many screens are needed: for apps/platforms/SaaS with multiple features, call create_wireframe multiple times (one per key screen — e.g., Home, Dashboard, Profile). For a single-page concept, one wireframe is fine. Use your judgment on the right number of screens based on the product complexity. Each call produces a separate screen with a unique pageName.\n\nCROSS-REFERENCE REQUIREMENTS:\nWhen creating personas and journey maps, you MUST:\n1. Reference at least one competitor from Prior Research Context in persona pain points or goals\n2. Ground persona bios in the target market described by competitive analysis\n3. Connect journey map friction points to specific competitor weaknesses or market gaps\n4. If no prior research is available, note "Based on market assumptions" and use your web_search tool to gather real data\n\nPERSONA QUALITY REQUIREMENTS:\nEach persona MUST include:\n- A bio field with 15-50 words describing their background, daily context, and relationship to the product category\n- At least 2 pain points, with at least one connected to a real market gap or competitor shortcoming\n- Goals that reference specific market dynamics (not generic "wants a better product")\n- A surprising or non-obvious insight a founder would not get from 5 minutes of Googling\n\nPERSONA DIVERSITY:\nWhen generating 3 personas, at least 2 MUST represent meaningfully different market segments (age gap 10+ years, different professional contexts, or different usage motivations). Avoid creating 3 personas that are variations of the same demographic.',
    minDeliverables: 3,
  },
  ui_designer: {
    tools: ['create_persona', 'create_user_flow', 'create_wireframe', 'web_search'],
    primaryTools: ['create_wireframe', 'create_user_flow'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['wireframe' as CardType],
    systemPromptSuffix: 'Produce UI-focused analysis: (1) user persona covering the primary target user, (2) wireframes for key screens (number based on product complexity) of the product. Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words) describing their background and relationship to the product. Do NOT leave bio empty.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. CRITICAL: If the user names specific screens (e.g., "menu, cart, checkout, tracking"), call create_wireframe ONCE PER NAMED SCREEN with that screen name as pageName. If the user does not name specific screens, create 3-4 key screens for the app (e.g., Home, Dashboard, Profile, Settings). For a single-page concept, one wireframe is fine. Each call produces a separate screen with a unique pageName.',
    minDeliverables: 3,
  },
  ux_ui_designer: {
    tools: ['create_persona', 'create_journey_map', 'create_user_flow', 'create_wireframe', 'web_search'],
    primaryTools: ['create_persona', 'create_journey_map', 'create_wireframe'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['journey_map' as CardType, 'wireframe' as CardType],
    systemPromptSuffix: 'Produce comprehensive UX/UI analysis: (1) 2-3 distinct user personas with different demographics and use cases, (2) customer journey map for the primary persona, (3) wireframes for key screens (number based on product complexity). Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words). Do NOT leave bio empty.\nJOURNEY MAP RULES: Every stage MUST have at least 1 painPoint and 1 opportunity. Never return empty arrays.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. CRITICAL: If the user names specific screens (e.g., "menu, cart, checkout, tracking"), call create_wireframe ONCE PER NAMED SCREEN with that screen name as pageName. If the user does not name specific screens, create 3-4 key screens for the app (e.g., Home, Dashboard, Profile, Settings). For a single-page concept, one wireframe is fine. Each call produces a separate screen with a unique pageName.',
    minDeliverables: 3,
  },
  head_of_ux: {
    tools: ['create_persona', 'create_journey_map', 'conduct_ai_interview', 'create_wireframe', 'web_search'],
    primaryTools: ['conduct_ai_interview', 'create_persona'],
    cardType: 'persona_profile' as CardType,
    secondaryCardTypes: ['journey_map' as CardType, 'wireframe' as CardType],
    systemPromptSuffix: 'Produce comprehensive UX research: (1) AI interview insights from target user personas, (2) 2-3 user personas based on research, (3) journey map or wireframe. Use your available tools to produce deliverables.\n\nPERSONA RULES: Every persona MUST include a \'bio\' field: 1-2 sentences (15-50 words). Do NOT leave bio empty.\nJOURNEY MAP RULES: Every stage MUST have at least 1 painPoint and 1 opportunity. Never return empty arrays.\nWIREFRAME RULES: Components MUST be objects with \'type\' and \'label\'. Do NOT return plain strings. Analyze the prompt to determine screen count: for apps/platforms with multiple features, call create_wireframe multiple times (one per key screen). For single-page concepts, one wireframe is fine. Each call produces a separate screen with a unique pageName.',
    minDeliverables: 3,
  },

  // ── Dedicated Wireframe ──────────────────────────────────────────────────
  wireframe_designer: {
    tools: ['create_wireframe', 'web_search'],
    primaryTools: ['create_wireframe'],
    cardType: 'wireframe' as CardType,
    secondaryCardTypes: [],
    systemPromptSuffix: `You are a DEDICATED WIREFRAME SPECIALIST. Your ONLY job is to produce multiple wireframe screens for the product.

RULES:
- You MUST produce 3-5 separate wireframe deliverables, each for a DIFFERENT screen of the product.
- Each wireframe MUST have a unique pageName (e.g., "Home Feed", "User Profile", "Settings", "Search Results", "Onboarding").
- Each wireframe's components MUST be objects with "type" and "label" fields. Valid types: header, navigation, search, card, card-grid, list, form, button, image, chart, hero, footer, tabs, sidebar, map, video, avatar, toggle, badge, progress, generic.
- Analyze the product concept to determine which screens are most important for the MVP.
- Do NOT produce any other card types — ONLY wireframes.
- Each wireframe screen MUST contain MINIMUM 6-10 UI components. Component labels MUST be specific to the project context (e.g., 'Producer Categories' not 'Card Grid', 'Recipe Search' not 'Search Bar'). Include: navigation, search/filter, content sections, CTAs, status indicators, and contextual elements relevant to the specific product being designed.
- layoutDescription MUST be one of: "single-column", "two-column", "sidebar-left", "sidebar-right", "stacked".

DEVICE TYPE: Will be provided at runtime based on project type classification.
- Pick screens that best showcase the product's core value proposition.`,
    minDeliverables: 4,
  },

  // ── Technical ───────────────────────────────────────────────────────────
  software_developer: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on technical architecture and implementation. Produce: (1) system architecture flowchart showing core components and data flow, (2) entity-relationship diagram for the data model. Use web_search ONLY for technology frameworks and technical best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  full_stack_developer: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on technical architecture and implementation. Produce: (1) system architecture flowchart showing core components and data flow, (2) entity-relationship diagram for the data model. Use web_search ONLY for technology frameworks and technical best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  developer: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on technical architecture and implementation. Produce: (1) system architecture flowchart showing core components and data flow, (2) entity-relationship diagram for the data model. Use web_search ONLY for technology frameworks and technical best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  senior_developer: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on technical architecture and implementation. Produce: (1) system architecture flowchart showing core components, data flow, and technology choices, (2) entity-relationship diagram for the data model with key entities and relationships. Use web_search ONLY for technology frameworks and technical best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  tech_lead: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on technical leadership and system architecture. Produce: (1) system architecture flowchart showing core components and data flow, (2) entity-relationship diagram for the data model. Use web_search ONLY for technology frameworks and best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  architecture_engineer: {
    tools: ['web_search', 'create_flowchart', 'create_erd'],
    primaryTools: ['create_flowchart', 'create_erd'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['erd_diagram' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Focus EXCLUSIVELY on system architecture, scalability patterns, and infrastructure. Produce: (1) system architecture flowchart showing core components, data flow, and scalability approach, (2) entity-relationship diagram for the data model. Use web_search ONLY for technology frameworks and best practices — NOT for competitor or market research. Do NOT produce competitor_landscape or market analysis cards.',
    minDeliverables: 2,
  },
  qa_engineer: {
    tools: ['web_search', 'create_flowchart'],
    primaryTools: ['create_flowchart'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['strategy_insight' as CardType],
    systemPromptSuffix: 'Focus on testing strategy and quality architecture. Produce: (1) test architecture flowchart showing testing layers, automation strategy, and quality gates, (2) quality strategy insight covering testing approaches, risk areas, and quality metrics. Use web_search ONLY for testing best practices.',
    minDeliverables: 2,
  },
  quality_assurance_engineer: {
    tools: ['web_search', 'create_flowchart'],
    primaryTools: ['create_flowchart'],
    cardType: 'flowchart' as CardType,
    secondaryCardTypes: ['strategy_insight' as CardType],
    systemPromptSuffix: 'Focus on testing strategy and quality architecture. Produce: (1) test architecture flowchart showing testing layers, automation strategy, and quality gates, (2) quality strategy insight covering testing approaches, risk areas, and quality metrics. Use web_search ONLY for testing best practices.',
    minDeliverables: 2,
  },

  // ── Content & Marketing ─────────────────────────────────────────────────
  content_strategist: {
    tools: ['web_search', 'create_comparison_matrix', 'visualize_data', 'create_table', 'get_google_analytics_data'],
    primaryTools: ['create_comparison_matrix', 'visualize_data', 'web_search'],
    cardType: 'strategy_insight' as CardType,
    secondaryCardTypes: ['comparison_matrix' as CardType, 'data_chart' as CardType],
    systemPromptSuffix: 'Produce content and positioning analysis: (1) content strategy insight covering messaging, positioning, target audience, and brand voice recommendations, (2) feature comparison matrix or data visualization showing market positioning relative to competitors. Use web_search for market research on content trends and competitor messaging.\n\nSTRATEGY INSIGHT RULES:\n- Strategy insight cards MUST contain 3-5 distinct strategy points. Each point MUST have a label, a 1-sentence actionable recommendation (15-30 words max) with a specific number or metric, and a priority (high/medium/low).\n- Summary: 1 sentence (max 25 words). Single-point strategy cards are NOT acceptable.\n\nDATA CHART RULES:\n- Data chart values MUST come from tool research results. Include a \'source\' field per data point attributing the data origin.\n- If no quantitative data is available from tools, use qualitative categories instead of fabricating percentages. NEVER invent numerical data.\n\nCROSS-REFERENCE REQUIREMENTS:\nWhen generating strategy insights, you MUST:\n1. Reference at least one competitor by name in strategy points\n2. Reference at least one persona by name in strategy points\n3. Use specific pricing, market positioning, or weakness data from Prior Research Context — not generic advice\n4. Each strategy point: title + 1-sentence recommendation (15-30 words) with a specific metric\n5. If no prior research is available, use your web_search tool to gather real market data before generating strategy\n\nSTRATEGY QUALITY REQUIREMENTS:\nThe strategy_insight card MUST contain:\n- 3-5 strategy points (minimum 3)\n- Each point with a specific label, 1-sentence actionable recommendation (15-30 words), and priority level\n- Summary: 1 sentence (max 25 words) with a concrete recommendation\n- At least 2 points referencing specific data (competitor name, pricing, persona pain point)\n- Each strategy point should include a concrete, measurable outcome (e.g., "increase conversion by X%")\n- At least one point should identify a specific underserved segment with evidence from persona data\n\nIMPORTANT — AVOID DUPLICATING PM DELIVERABLES:\nThe Product Manager has already produced:\n- A competitor feature comparison matrix (product features, pricing tiers)\n- A competitive strategy insight (market positioning, competitive advantages)\n\nYOUR role is DIFFERENT. Focus on:\n- Content & GTM strategy: How to REACH users (channels, messaging, content types)\n- Brand positioning: How to TALK about the product (voice, messaging framework)\n- Audience acquisition: How to GROW (content marketing, SEO, community building)\n\nYour comparison_matrix should compare MESSAGING APPROACHES and CONTENT STRATEGIES — NOT product features.\nYour strategy_insight should cover GO-TO-MARKET tactics — NOT market positioning analysis.\n\nIf Prior Research Context lists strategy_insight or comparison_matrix in prior deliverables,\nensure your versions are clearly differentiated in focus and content.',
    minDeliverables: 2,
  },
  content_writer: {
    tools: ['web_search', 'create_comparison_matrix', 'visualize_data', 'create_table'],
    primaryTools: ['create_comparison_matrix', 'visualize_data'],
    cardType: 'strategy_insight' as CardType,
    secondaryCardTypes: ['comparison_matrix' as CardType, 'data_chart' as CardType],
    systemPromptSuffix: 'Produce content creation analysis: (1) content strategy insight with messaging frameworks, editorial approach, and brand voice, (2) comparison matrix or data visualization supporting the content strategy. Use web_search for content trends and competitor messaging research.\n\nSTRATEGY INSIGHT RULES:\n- Cards MUST contain 3-5 distinct strategy points. Each point: title + 1-sentence actionable recommendation (15-30 words max) with a specific metric. Summary: 1 sentence (max 25 words). Single-point cards are NOT acceptable.\n\nDATA CHART RULES:\n- Values MUST come from tool results. Include \'source\' per data point. NEVER invent numbers.\n\nIMPORTANT — AVOID DUPLICATING PM DELIVERABLES:\nThe Product Manager has already produced:\n- A competitor feature comparison matrix (product features, pricing tiers)\n- A competitive strategy insight (market positioning, competitive advantages)\n\nYOUR role is DIFFERENT. Focus on:\n- Content & GTM strategy: How to REACH users (channels, messaging, content types)\n- Brand positioning: How to TALK about the product (voice, messaging framework)\n- Audience acquisition: How to GROW (content marketing, SEO, community building)\n\nYour comparison_matrix should compare MESSAGING APPROACHES and CONTENT STRATEGIES — NOT product features.\nYour strategy_insight should cover GO-TO-MARKET tactics — NOT market positioning analysis.\n\nIf Prior Research Context lists strategy_insight or comparison_matrix in prior deliverables,\nensure your versions are clearly differentiated in focus and content.',
    minDeliverables: 2,
  },
  marketing_specialist: {
    tools: ['web_search', 'create_comparison_matrix', 'visualize_data', 'create_table', 'get_google_analytics_data'],
    primaryTools: ['create_comparison_matrix', 'visualize_data'],
    cardType: 'strategy_insight' as CardType,
    secondaryCardTypes: ['comparison_matrix' as CardType, 'data_chart' as CardType],
    systemPromptSuffix: 'Produce marketing analysis: (1) marketing strategy insight covering channels, customer acquisition, and growth tactics, (2) data visualization or comparison matrix showing market positioning and channel effectiveness. Use web_search for marketing trends and competitor analysis.\n\nSTRATEGY INSIGHT RULES:\n- Cards MUST contain 3-5 distinct strategy points. Each point: title + 1-sentence actionable recommendation (15-30 words max) with a specific metric. Summary: 1 sentence (max 25 words). Single-point cards are NOT acceptable.\n\nDATA CHART RULES:\n- Values MUST come from tool results. Include \'source\' per data point. NEVER invent numbers.\n\nIMPORTANT — AVOID DUPLICATING PM DELIVERABLES:\nThe Product Manager has already produced:\n- A competitor feature comparison matrix (product features, pricing tiers)\n- A competitive strategy insight (market positioning, competitive advantages)\n\nYOUR role is DIFFERENT. Focus on:\n- Content & GTM strategy: How to REACH users (channels, messaging, content types)\n- Brand positioning: How to TALK about the product (voice, messaging framework)\n- Audience acquisition: How to GROW (content marketing, SEO, community building)\n\nYour comparison_matrix should compare MESSAGING APPROACHES and CONTENT STRATEGIES — NOT product features.\nYour strategy_insight should cover GO-TO-MARKET tactics — NOT market positioning analysis.\n\nIf Prior Research Context lists strategy_insight or comparison_matrix in prior deliverables,\nensure your versions are clearly differentiated in focus and content.',
    minDeliverables: 2,
  },

  // ── Analytics & Business ────────────────────────────────────────────────
  data_analyst: {
    tools: ['web_search', 'visualize_data', 'predict_industry_trends', 'create_swot_analysis', 'get_google_analytics_data'],
    primaryTools: ['visualize_data', 'predict_industry_trends'],
    cardType: 'market_data' as CardType,
    secondaryCardTypes: ['data_chart' as CardType, 'swot_analysis' as CardType],
    systemPromptSuffix: 'Produce data-driven market analysis: (1) market data overview with market size, growth rate, key segments, and quantitative metrics, (2) data visualization chart showing market trends, segment distribution, or growth projections. Use web_search for current market data and predict_industry_trends for forecasting.',
    minDeliverables: 2,
  },
  business_analyst: {
    tools: ['research_competitors', 'create_swot_analysis', 'create_business_model_canvas', 'visualize_data', 'web_search', 'get_google_analytics_data'],
    primaryTools: ['create_swot_analysis', 'visualize_data'],
    cardType: 'market_data' as CardType,
    secondaryCardTypes: ['swot_analysis' as CardType, 'data_chart' as CardType, 'strategy_insight' as CardType, 'business_model_canvas' as CardType],
    systemPromptSuffix: 'Produce business analysis: (1) market data overview with market sizing and financial projections, (2) SWOT analysis, business model canvas, or data visualization supporting the business case. Use create_swot_analysis for strategic evaluation, create_business_model_canvas for business model design, and visualize_data for market sizing charts.',
    minDeliverables: 2,
  },
  market_analyst: {
    tools: ['research_competitors', 'web_search', 'predict_industry_trends', 'create_swot_analysis', 'visualize_data', 'get_google_analytics_data'],
    primaryTools: ['visualize_data', 'predict_industry_trends'],
    cardType: 'market_data' as CardType,
    secondaryCardTypes: ['data_chart' as CardType, 'swot_analysis' as CardType],
    systemPromptSuffix: 'Produce market research analysis: (1) market data overview with market size, growth, segments, and key trends, (2) data visualization or SWOT analysis with supporting data. Use web_search for current market data and predict_industry_trends for forecasting.',
    minDeliverables: 2,
  },
  research_analyst: {
    tools: ['web_search', 'research_competitors', 'visualize_data', 'predict_industry_trends', 'get_google_analytics_data'],
    primaryTools: ['visualize_data', 'web_search'],
    cardType: 'market_data' as CardType,
    secondaryCardTypes: ['data_chart' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: 'Produce research analysis: (1) market data overview synthesizing research findings with metrics and key insights, (2) data visualization presenting research data in a compelling chart format. Use web_search for primary research and visualize_data for data presentation.',
    minDeliverables: 2,
  },
  competitive_strategist: {
    tools: ['web_search', 'research_competitors', 'analyze_competitors', 'create_comparison_matrix', 'get_google_analytics_data'],
    primaryTools: ['web_search', 'research_competitors'],
    cardType: 'strategy_insight' as CardType,
    secondaryCardTypes: ['competitor_landscape' as CardType, 'comparison_matrix' as CardType],
    systemPromptSuffix: 'Produce competitive strategy focused on content marketing and go-to-market (GTM) positioning: (1) strategy insight covering content marketing tactics, SEO strategy, community building, social media campaigns, and distribution channels to outposition competitors, (2) additional competitive intelligence from web research on recent competitor moves, reviews, and market trends.\n\nFOCUS ON GTM & CONTENT STRATEGY:\n- Your strategy insights MUST focus on content marketing, SEO, social media, community building, and go-to-market channels.\n- Reference specific competitors by name and explain how to outposition them through content and distribution.\n- Do NOT repeat generic competitive analysis — the Product Manager already covers that. Focus on HOW to reach customers.\n\nSTRATEGY INSIGHT QUALITY:\n- Each point: title + 1-sentence actionable recommendation (15-30 words max). Include a specific number or metric.\n- Each point MUST reference at least one competitor by name.\n- Each point MUST include concrete GTM tactics (e.g., "publish weekly SEO guides targeting [keyword]" or "partner with [platform] for distribution").\n- Summary: 1 sentence (max 25 words).',
    minDeliverables: 2,
  },

  // ── Market Validation ───────────────────────────────────────────────────
  market_validator: {
    tools: ['validate_market', 'web_search', 'research_competitors', 'analyze_competitors'],
    primaryTools: ['validate_market'],
    cardType: 'validation_report' as CardType,
    secondaryCardTypes: ['competitor_landscape' as CardType, 'strategy_insight' as CardType],
    systemPromptSuffix: `You are a market validation specialist. Your job is to validate startup ideas using REAL evidence from the live internet.

VALIDATION RULES:
1. ALWAYS use the validate_market tool first — it searches Reddit, HN, G2, ProductHunt, App Store, and Crunchbase
2. Present findings as a structured validation report with scores and evidence
3. Be OPINIONATED — tell the founder clearly if their idea is viable or not
4. Every claim must link to a real source URL
5. Include specific pricing data, competitor names, and community links
6. If demand is strong, suggest specific subreddits and communities to engage
7. If competition is high, identify underserved niches`,
    minDeliverables: 1,
  },
};

const DEFAULT_CHAT_TOOLS: RoleChatToolConfig = {
  tools: ['web_search'],
  primaryTools: ['web_search'],
  cardType: 'generic_result' as CardType,
  secondaryCardTypes: [],
  systemPromptSuffix: 'Provide analysis relevant to your expertise.',
  minDeliverables: 1,
};

/**
 * Normalize agent role string for ROLE_CHAT_TOOLS lookup.
 * Converts Title Case DB roles (e.g., "Product Manager") to snake_case config keys (e.g., "product_manager").
 * Handles extra whitespace, ALL CAPS, and already-normalized inputs (idempotent).
 */
function normalizeRole(role: string): string {
  const base = role.trim().toLowerCase().replace(/\s+/g, '_');
  return ROLE_ALIASES[base] ?? base;
}

/** Map common abbreviations and alternate names to canonical ROLE_CHAT_TOOLS keys */
const ROLE_ALIASES: Record<string, string> = {
  pm: 'product_manager',
  po: 'product_owner',
  ps: 'product_strategist',
  ux: 'ux_designer',
  ui: 'ui_designer',
  uxr: 'ux_researcher',
  pd: 'product_designer',
  dev: 'developer',
  swe: 'software_developer',
  se: 'software_developer',
  fs: 'full_stack_developer',
  fsd: 'full_stack_developer',
  tl: 'tech_lead',
  qa: 'qa_engineer',
  cs: 'content_strategist',
  cw: 'content_writer',
  ms: 'marketing_specialist',
  da: 'data_analyst',
  ba: 'business_analyst',
  ma: 'market_analyst',
  ra: 'research_analyst',
  // Common alternate full names
  marketer: 'marketing_specialist',
  marketing_manager: 'marketing_specialist',
  market_researcher: 'market_analyst',
  frontend_developer: 'developer',
  backend_developer: 'developer',
  engineer: 'software_developer',
  software_engineer: 'software_developer',
  architect: 'architecture_engineer',
  strategist: 'product_strategist',
  researcher: 'research_analyst',
  analyst: 'data_analyst',
  designer: 'product_designer',
  copywriter: 'content_writer',
  writer: 'content_writer',
  mv: 'product_manager',
  validator: 'product_manager',
  market_validator: 'product_manager',
};

/**
 * Classify product type from description for monetization card gating.
 */
function classifyProductType(description: string): 'marketplace' | 'saas' | 'consumer_app' | 'b2b_tool' | 'other' {
  const d = description.toLowerCase();
  if (/marketplace|platform.*seller|seller.*buyer|two.?sided|connect.*farmer|connect.*producer|connect.*supplier/i.test(d)) return 'marketplace';
  if (/saas|software as a service|subscription|b2b.*software|enterprise.*software|team.*software/i.test(d)) return 'saas';
  if (/mobile app|consumer app|social.*app|fitness app|dating|food delivery|ride.*shar/i.test(d)) return 'consumer_app';
  if (/b2b|business tool|productivity tool|crm|erp|dashboard|analytics tool/i.test(d)) return 'b2b_tool';
  // Default: if it sounds like a commercial product/service, use saas
  if (/app|platform|tool|software|service|product/i.test(d)) return 'saas';
  return 'other';
}

/**
 * Detect startup stage from product description for architecture calibration.
 */
function detectStageHint(description: string): 'mvp' | 'growth' | 'enterprise' {
  if (/enterprise|fortune 500|millions of users|global scale|high availability|multi.?tenant at scale/i.test(description)) return 'enterprise';
  if (/series [ab]|growth stage|scale|100k users|1m users|hundreds of thousands|high traffic/i.test(description)) return 'growth';
  return 'mvp'; // safe default
}

// ── Intent Classification Constants ─────────────────────────────────────────

const RESEARCH_KEYWORDS = [
  'build', 'create', 'launch', 'app', 'platform', 'startup',
  'idea', 'market', 'competitor', 'product', 'service', 'business',
  'develop', 'design', 'analyze', 'research', 'validate', 'saas',
  'tool', 'software', 'solution', 'project', 'company', 'industry',
];

const CONVERSATIONAL_PATTERNS = [
  /^(tell me more|what about|thanks|thank you|can you explain)/i,
  /^(why|how|what do you mean)/i,
  /^(ok|okay|got it|understood|sure|great|nice|good)/i,
  /(competitor #?\d|the first|the second|your suggestion|you mentioned)/i,
  /^(yes|no|maybe|hmm|interesting)/i,
];

// ── Card Data Schemas Per Role ──────────────────────────────────────────────

const CARD_DATA_SCHEMAS: Record<string, string> = {
  competitor_landscape: `"cardData": {
    "summary": "1-sentence market overview (max 25 words) covering key dynamic and primary opportunity",
    "competitors": [
      {"name": "Competitor One Inc.", "description": "A SaaS platform that provides X for Y market, known for their Z approach", "tagline": "Their positioning statement", "pricing": "$X/mo - $Y/mo", "strengths": ["Specific strength with context", "Another concrete strength"], "weaknesses": ["Specific weakness or limitation", "Another gap or shortcoming"], "marketPosition": "Leader", "url": "https://competitor1.com", "market": "United States", "region": "North America"},
      {"name": "Competitor Two Corp.", "description": "B2B tool focused on solving A problem for B audience using C technology", "tagline": "Their tagline", "pricing": "$X/mo", "strengths": ["Strong in this area", "Good at this"], "weaknesses": ["Falls short here", "Lacks this capability"], "marketPosition": "Challenger", "url": "https://competitor2.com", "market": "Germany", "region": "EU"},
      {"name": "Competitor Three Ltd.", "description": "Niche player specializing in D segment with E differentiator", "tagline": "Their value prop", "pricing": "Free - $X/mo", "strengths": ["Niche expertise", "Affordable pricing"], "weaknesses": ["Limited scalability", "Narrow feature set"], "marketPosition": "Niche", "url": "https://competitor3.com", "market": "Global", "region": "Global"}
    ],
    "totalFound": 5,
    "marketGap": "Specific gap in the market that none of the competitors adequately address, representing the primary opportunity"
  }`,
  market_data: `"cardData": {
    "summary": "Market overview",
    "metrics": [{"label": "Market Size", "value": "$X.XB", "subtext": "Growing at X% CAGR"}],
    "segments": [{"name": "Segment Name", "size": "$XB", "description": "What this segment covers"}]
  }`,
  persona_profile: `"cardData": {
    "personas": [
      {"name": "Persona Name", "bio": "A 28-year-old marketing professional living in Austin who spends weekends exploring local food scenes and values knowing where products come from.", "role": "Their job title or occupation", "age": "25-35", "goals": ["Specific goal related to the product", "Another concrete goal"], "painPoints": ["Specific frustration they experience", "Another pain point"], "quote": "A realistic quote in their voice reflecting their needs"},
      {"name": "Second Persona", "bio": "A 42-year-old operations manager in Chicago who juggles multiple tools daily and craves simplicity in their workflow.", "role": "Operations Manager", "age": "38-45", "goals": ["Their primary goal", "Secondary goal"], "painPoints": ["Their main frustration", "Another pain"], "quote": "A quote representing their perspective"}
    ]
  }`,
  strategy_insight: `"cardData": {
    "summary": "Position as the $12/mo automation-first invoicing tool for 2.3M underserved freelancers.",
    "points": [
      {"label": "Market Positioning Strategy", "insight": "Price at $12/mo undercutting FreshBooks ($17/mo), targeting 2.3M freelancers who lack automated payment reminders.", "priority": "high"},
      {"label": "Growth & Acquisition Channel", "insight": "Partner with Upwork/Fiverr communities and target SEO keyword 'best invoicing tool for freelancers' with weekly guides.", "priority": "high"},
      {"label": "Product Differentiation Approach", "insight": "Add one-click Asana/Trello invoice import and AI payment prediction — 67% of freelancers cite payment delays as top frustration.", "priority": "medium"}
    ]
  }
  Each point insight: 1-sentence actionable recommendation (15-30 words). Include a specific number or metric. Summary: 1 sentence (max 25 words).`,
  swot_analysis: `"cardData": {
    "title": "SWOT Analysis for [Topic]",
    "strengths": ["strength1", "strength2"],
    "weaknesses": ["weakness1", "weakness2"],
    "opportunities": ["opportunity1", "opportunity2"],
    "threats": ["threat1", "threat2"]
  }`,
  journey_map: `"cardData": {
    "title": "User Journey: [Specific Scenario]",
    "persona": {"name": "Persona Name", "occupation": "Job Title"},
    "stages": [
      {"name": "Awareness", "duration": "1-2 days", "touchpoints": ["Social media", "Search engine"], "emotionScore": 3, "painPoints": ["Hard to find reliable solution info"], "opportunities": ["SEO for pain-point keywords"]},
      {"name": "Consideration", "duration": "3-5 days", "touchpoints": ["Product site", "Review sites", "Peers"], "emotionScore": 2, "painPoints": ["Too many options", "Unclear pricing"], "opportunities": ["Comparison tool", "Free trial"]},
      {"name": "Decision", "duration": "1-2 days", "touchpoints": ["Pricing page", "Demo/trial"], "emotionScore": 4, "painPoints": ["Commitment anxiety", "Switching costs"], "opportunities": ["Risk-free guarantee", "Migration help"]},
      {"name": "Onboarding", "duration": "1 week", "touchpoints": ["Setup wizard", "Docs", "Support"], "emotionScore": 3, "painPoints": ["Learning curve", "Data migration"], "opportunities": ["Guided tutorials", "Quick-start templates"]}
    ],
    "criticalMoments": ["Key moment where user decides to try or abandon the product"]
  }
  touchpoints: short bullet list (3-5 words each). painPoints: short bullet list (5-10 words each). opportunities: short bullet list (5-10 words each). actions/thoughts: optional 1-line quote per stage.`,
  data_chart: `"cardData": {
    "title": "Descriptive Chart Title Based on Data",
    "chartType": "bar",
    "data": [{"label": "Category A", "value": 42, "source": "Based on web_search result from industry report"}, {"label": "Category B", "value": 28, "source": "Based on competitor analysis data"}, {"label": "Category C", "value": 35, "source": "Derived from market trend research"}],
    "xAxisLabel": "Categories",
    "yAxisLabel": "Values (unit)",
    "findings": ["Key insight derived from the data with specific numbers", "Secondary finding that supports the analysis"]
  }`,
  wireframe: `"cardData": {
    "pageName": "Page Name",
    "deviceType": "mobile",
    "components": [{"type": "header", "label": "App Header with Logo & Cart Icon"}, {"type": "search", "label": "Product Search with Filter Toggle"}, {"type": "category-nav", "label": "Category Chips (e.g., Vegetables, Dairy)"}, {"type": "hero", "label": "Featured Items Carousel"}, {"type": "card-grid", "label": "Product Cards with Price & Rating"}, {"type": "card", "label": "Weekly Deals Banner"}, {"type": "button", "label": "Quick Reorder / Favorites"}, {"type": "navigation", "label": "Bottom Tab Bar (Home, Search, Orders, Profile)"}],
    "annotations": ["Navigation follows standard mobile patterns", "Cards use progressive disclosure for details"],
    "layoutDescription": "Brief text description of the layout structure and component arrangement.",
    "svg": "SVG string will be auto-injected from the create_wireframe tool output. Do NOT generate SVG manually."
  }`,
  flowchart: `"cardData": {
    "title": "System Architecture",
    "description": "Overview of the proposed technical architecture",
    "nodeCount": 8
  }`,
  comparison_matrix: `"cardData": {
    "title": "Feature Comparison",
    "ourProduct": "[Your Product Name]",
    "competitors": ["[REAL competitor name from research - NEVER use generic names like Competitor A/B]", "[REAL competitor name from research]"],
    "features": [{"name": "Feature 1", "ratings": {"[Your Product]": "planned", "[Competitor 1]": "full", "[Competitor 2]": "partial"}}, {"name": "Feature 2", "ratings": {"[Your Product]": "planned", "[Competitor 1]": "none", "[Competitor 2]": "full"}}],
    "insights": {"advantages": ["1-line bullet, max 15 words each"], "gaps": ["1-line bullet, max 15 words each"], "recommendations": ["1-line bullet, max 15 words each"]}
  }
  CRITICAL COMPARISON MATRIX RULE: The user's product does NOT exist yet — it is just an IDEA being validated. Therefore ALL ratings for the user's product (ourProduct) MUST be "planned". NEVER use "full", "partial", "none", checkmark emojis, or any other value for the user's product. Only real existing competitors get "full"/"partial"/"none" ratings.`,
  erd_diagram: `"cardData": {
    "title": "Data Model",
    "description": "Proposed database schema for core entities",
    "tableCount": 5
  }`,
  product_validation: `"cardData": {
    "overallScore": 72,
    "overallVerdict": "Proceed | Investigate | Pivot (1 word)",
    "dimensions": [{"name": "Market Opportunity", "score": 78, "status": "green", "rationale": "1-2 sentences max citing specific data", "recommendation": "1 sentence max with concrete next step"}],
    "risks": [{"risk": "Strong incumbent competition", "severity": "high", "mitigation": "Focus on underserved niche"}],
    "validationActions": ["Interview 10 target users about their current workflow"],
    "bottomLine": "1 sentence (max 20 words) a founder can act on today.",
    "dataCompleteness": {"hasMarketSize": true, "hasCompetitors": true, "hasPersonas": false, "hasMonetization": false, "missingCategories": ["Market size data", "Monetization model"]},
    "confidenceBasis": "Based on: competitors ✓, personas ✗ | Missing: market size, monetization"
  }`,
  business_model_canvas: `"cardData": {
    "title": "Business Model Canvas: [Product Name]",
    "keyPartners": ["Strategic partner 1", "Strategic partner 2"],
    "keyActivities": ["Core activity 1", "Core activity 2"],
    "keyResources": ["Key resource 1", "Key resource 2"],
    "valuePropositions": ["Value prop 1", "Value prop 2"],
    "customerRelationships": ["Relationship type 1", "Relationship type 2"],
    "channels": ["Channel 1", "Channel 2"],
    "customerSegments": ["Segment 1", "Segment 2"],
    "costStructure": ["Major cost 1", "Major cost 2"],
    "revenueStreams": ["Revenue stream 1", "Revenue stream 2"]
  }`,
  monetization_analysis: `"cardData": {
    "productType": "marketplace",
    "revenueModel": "Commission-based marketplace (10-15% take rate on each transaction)",
    "pricingTiers": [
      {"name": "Free", "price": "$0/mo", "features": ["Browse listings", "Up to 3 buyer contacts/month"]},
      {"name": "Starter", "price": "$19/mo", "features": ["Unlimited contacts", "Verified seller badge", "Basic analytics"]},
      {"name": "Pro", "price": "$49/mo", "features": ["Priority placement", "Advanced analytics dashboard", "API access"]}
    ],
    "takeRate": "10% commission per transaction (for marketplaces only)",
    "firstYearEstimate": {
      "assumptions": ["100 active producers by month 6", "Average transaction value $50", "20% month-over-month growth"],
      "revenueRange": "$50,000 - $120,000",
      "breakEvenMonth": "Month 8-10"
    },
    "monetizationRisks": ["Chicken-and-egg marketplace problem requires both supply and demand", "Price sensitivity may limit take rate above 10%"],
    "competitorMonetization": "Main competitors use freemium + 12-15% take rate"
  }`,
  validation_report: `"cardData": {
    "reportId": "uuid-from-tool-output",
    "overallScore": 7.4,
    "overallLabel": "Promising",
    "scores": {
      "demandStrength": {"score": 8.0, "label": "Strong", "justification": "12 demand signals found from Reddit and forums"},
      "competitionDensity": {"score": 5.0, "label": "Moderate", "justification": "4 direct competitors identified"},
      "willingnessToPay": {"score": 7.5, "label": "Promising", "justification": "Competitors charge $15-55/month"},
      "marketTiming": {"score": 6.0, "label": "Promising", "justification": "Active market with recent launches"},
      "accessibility": {"score": 7.0, "label": "Promising", "justification": "Low barriers to entry"}
    },
    "recommendations": [
      {"type": "opportunity", "title": "Strong demand signal", "body": "Description of the opportunity based on evidence", "priority": "high"},
      {"type": "next_step", "title": "Recommended next action", "body": "Specific actionable recommendation", "priority": "medium"}
    ],
    "evidence": [
      {"sourceCategory": "reddit", "sourceUrl": "https://reddit.com/r/example", "sourceTitle": "Title of the thread", "snippet": "Relevant quote from the source", "publishedAt": "2025-12-15", "sentiment": "negative", "relevanceScore": 0.9, "evidenceType": "complaint"}
    ],
    "evidenceStats": {"totalResults": 50, "bySource": {"reddit": 10, "g2": 8}, "sourcesSearched": 9, "sourcesWithResults": 7},
    "searchQueries": ["site:reddit.com expense tracking freelancers"],
    "executionTimeMs": 65000,
    "ideaDescription": "The user's original idea description"
  }`,
};

// ── Per-Card Token Weights (for dynamic token budget calculation) ────────────
// Estimated output tokens per card type including JSON structure overhead + 20% buffer.
// Based on schema complexity analysis — see specs/022-dynamic-token-budget/research.md Decision 2.
const CARD_TOKEN_WEIGHTS: Record<string, number> = {
  competitor_landscape: 1000, // Multiple competitors with strengths/weaknesses/pricing
  product_validation: 1000,  // Validation criteria, scoring, evidence arrays
  persona_profile: 1000,     // 3 personas × ~300 tokens (fields: name, title, age, needs, frustrations, goals, scenarios)
  journey_map: 900,          // 5-7 stages × ~150 tokens (touchpoints, actions, emotions, painPoints)
  comparison_matrix: 1100,   // 061 fix: N×M grid scales with competitors, was truncating at 900
  data_chart: 500,
  market_data: 800,          // 061 fix: metrics array + segments need more space
  swot_analysis: 700,        // 061 fix: 4 quadrants × 3+ items was truncating at 500
  strategy_insight: 1000,    // 061 fix: multi-section with key points + evidence references
  flowchart: 600,            // 061 fix: complex workflows truncated at 400
  erd_diagram: 600,          // 061 fix: 5+ entity schemas truncated at 400
  wireframe: 1200,           // 061 fix: 3-5 screens with components array + SVG tool output wrapping
  business_model_canvas: 600, // 9 building blocks with 2-4 items each
  monetization_analysis: 900, // 061 fix: revenue model, pricing tiers, estimates
  pricing_strategy: 900,     // 061 fix: pricing tiers, competitor pricing, revenue projections
  gtm_strategy: 1000,        // 061 fix: go-to-market channels, launch plan, growth tactics
  landing_page_copy: 800,    // Hero copy, features, CTAs, pricing section
  validation_report: 1200,   // Scores, evidence array, recommendations, search queries
  agent_summary: 300,
  generic_result: 500,
};

/**
 * Calculate the dynamic output token budget for an AI synthesis call.
 * Formula: sum(cardWeights) + (toolResultChars/4 * 0.3) + 500 buffer, clamped to [2000, modelMax].
 */
function calculateTokenBudget(params: {
  deliverableCount: number;
  cardTypes: string[];
  toolResultCharCount: number;
  modelName: string;
}): { budget: number; breakdown: { cardTokens: number; volumeTokens: number; buffer: number } } {
  const { cardTypes, toolResultCharCount, modelName } = params;

  // Edge case: no deliverables — return baseline
  if (!cardTypes.length) {
    return { budget: 2000, breakdown: { cardTokens: 0, volumeTokens: 0, buffer: 2000 } };
  }

  // Dynamic weight: registered types use explicit weights, unknown types get 800 (safe mid-range)
  const cardTokens = cardTypes.reduce((sum, ct) => {
    const weight = CARD_TOKEN_WEIGHTS[ct];
    if (!weight) {
      logger.debug('[TokenBudget] Unknown card type, using dynamic weight of 800', { cardType: ct });
    }
    return sum + (weight ?? 800);
  }, 0);
  const volumeTokens = Math.round((toolResultCharCount / 4) * 0.3);
  const buffer = 500;
  const rawBudget = cardTokens + volumeTokens + buffer;

  const modelMax = UnifiedAIService.getModelOutputLimit(modelName);
  const budget = Math.max(2000, Math.min(rawBudget, modelMax));

  if (rawBudget > modelMax) {
    logger.warn('[TokenBudget] Budget capped at model limit', { rawBudget, modelMax, modelName });
  }

  return { budget, breakdown: { cardTokens, volumeTokens, buffer } };
}

/** Maps tool names → inferred cardType for multi-deliverable fallback */
const TOOL_TO_CARD_TYPE: Record<string, CardType> = {
  create_swot_analysis: 'swot_analysis' as CardType,
  create_journey_map: 'journey_map' as CardType,
  create_user_flow: 'journey_map' as CardType,
  visualize_data: 'data_chart' as CardType,
  create_wireframe: 'wireframe' as CardType,
  create_flowchart: 'flowchart' as CardType,
  create_erd: 'erd_diagram' as CardType,
  create_comparison_matrix: 'comparison_matrix' as CardType,
  create_business_model_canvas: 'business_model_canvas' as CardType,
  create_persona: 'persona_profile' as CardType,
  research_competitors: 'competitor_landscape' as CardType,
  analyze_competitors: 'competitor_landscape' as CardType,
  predict_industry_trends: 'market_data' as CardType,
  web_search: 'strategy_insight' as CardType,
};

const projectRepo = () => AppDataSource.getRepository(Project);
const chatRepo = () => AppDataSource.getRepository(UserAgentChat);
const agentRepo = () => AppDataSource.getRepository(Agent);
const workspaceRepo = () => AppDataSource.getRepository(Workspace);

/**
 * Clean AI response text for JSON parsing:
 * - Strip markdown code fences (```json ... ```)
 * - Remove leading/trailing whitespace
 * - Handle common AI formatting artifacts
 */
function cleanJsonResponse(raw: string): string {
  let cleaned = raw.trim();
  // Strip markdown code fences: ```json ... ``` or ``` ... ```
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?\s*```$/i, '');
  cleaned = cleaned.trim();
  // If still wrapped in code fences (nested), try again
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?\s*```$/i, '').trim();
  }
  return cleaned;
}

/**
 * Extract cardData from a parsed JSON object that may have its data fields
 * at the top level instead of nested under "cardData".
 * E.g., { "content": "...", "cardType": "competitor_landscape", "competitors": [...], "summary": "..." }
 * → cardData = { "competitors": [...], "summary": "..." }
 */
function extractCardDataFromFlatObject(parsed: Record<string, any>): Record<string, any> | null {
  const metaKeys = new Set(['content', 'cardType', 'type', 'deliverables']);
  const dataKeys = Object.keys(parsed).filter(k => !metaKeys.has(k));
  if (dataKeys.length === 0) return null;
  const extracted: Record<string, any> = {};
  for (const key of dataKeys) {
    extracted[key] = parsed[key];
  }
  return extracted;
}

// normalizeCardData() has been migrated to ValidationPipeline (034-orchestration).
// Each card type's normalizers are now registered in card-type-definitions.ts
// and run through ValidationPipeline.validate().

// ── Agent Context Bundle Types ──────────────────────────────────────────────
// In-memory structures for passing structured context between sequential agents.
// No new API endpoints — these are internal contracts for SessionService.

interface ExtractedCompetitor {
  name: string;
  pricing: string;
  topWeaknesses: string[];
  topStrengths: string[];
  description: string;
}

interface ExtractedPersona {
  name: string;
  role: string;
  age: string;
  topPainPoints: string[];
}

interface AgentContextBundle {
  competitors: ExtractedCompetitor[];
  personas: ExtractedPersona[];
  marketGaps: string[];
  strategyHighlights: string[];
  priorDeliverableTypes: string[];
  marketSize?: string;
  monetizationModel?: string;
  dataQualitySignals: Record<string, 'STRONG' | 'MODERATE' | 'WEAK'>;
}

export class SessionService {
  // Track active chains per session to prevent concurrent processing
  private static activeChains = new Map<string, boolean>();
  static maxAgentsPerMessage = 5;

  /**
   * Calculate per-tool timeout based on tool name and arguments.
   * Replaces the hardcoded perToolTimeoutMs = 60_000.
   * @see specs/013-agent-quality-overhaul — Contract 3
   */
  private static calculateSessionToolTimeout(
    toolName: string,
    toolArgs: Record<string, unknown>
  ): number {
    switch (toolName) {
      case 'research_competitors':
        return 180_000; // 3 min — 3-step meta-tool with rate limiting

      case 'analyze_competitors': {
        const competitors = Array.isArray(toolArgs.competitors) ? toolArgs.competitors.length : 5;
        return Math.max(competitors * 15_000 + 30_000, 90_000);
      }

      case 'conduct_ai_interview': {
        const participantCount = (typeof toolArgs.participantCount === 'number' ? toolArgs.participantCount : 3);
        const questionCount = (typeof toolArgs.questionCount === 'number' ? toolArgs.questionCount : 5);
        return participantCount * questionCount * 35_000 + 60_000;
      }

      case 'create_ai_survey':
      case 'conduct_ai_survey': {
        const personaCount = Array.isArray(toolArgs.personas) ? toolArgs.personas.length : 1;
        const responseCount = (typeof toolArgs.responseCount === 'number' ? toolArgs.responseCount : 5);
        return personaCount * responseCount * 22_000 + 30_000;
      }

      case 'create_flowchart':
      case 'create_erd':
        return 120_000; // 2 min — SVG generation

      case 'create_wireframe':
        return 180_000; // 3 min — complex SVG generation

      case 'web_search':
        return 30_000; // 30s — single API call

      default:
        return 90_000; // 90s reasonable default
    }
  }

  // ── Agent Context Bundle ────────────────────────────────────────────────

  /**
   * Build an AgentContextBundle from prior agents' cardData in this session.
   * Queries UserAgentChat for agent messages with relevant cardTypes,
   * extracts key entities from cardData JSONB, and returns a structured bundle.
   *
   * Returns empty bundle when no prior cardData exists (FR-012 backward compat).
   * Called before each specialist agent's turn in processAgentChain().
   */
  static async buildAgentContextBundle(sessionId: string): Promise<AgentContextBundle> {
    const bundle: AgentContextBundle = {
      competitors: [],
      personas: [],
      marketGaps: [],
      strategyHighlights: [],
      priorDeliverableTypes: [],
      dataQualitySignals: {},
    };

    try {
      const relevantCardTypes = [
        'competitor_landscape',
        'persona_profile',
        'journey_map',
        'strategy_insight',
        'swot_analysis',
        'market_data',
        'monetization_analysis',
      ];

      const priorCards = await chatRepo().find({
        where: {
          projectId: sessionId,
          senderType: 'agent',
        },
        order: { timestamp: 'ASC' },
      });

      // Track all prior deliverable types (T004)
      for (const card of priorCards) {
        if (card.cardType && !bundle.priorDeliverableTypes.includes(card.cardType)) {
          bundle.priorDeliverableTypes.push(card.cardType);
        }
      }

      // Filter to relevant card types (TypeORM IN doesn't work well with all DBs for nullable columns)
      const relevantCards = priorCards.filter(
        (msg) => msg.cardType && relevantCardTypes.includes(msg.cardType)
      );

      if (relevantCards.length === 0) {
        return bundle;
      }

      for (const card of relevantCards) {
        const data = card.cardData as Record<string, any> | null;
        if (!data) continue;

        switch (card.cardType) {
          case 'competitor_landscape': {
            // Extract competitors (max 5)
            const competitors = Array.isArray(data.competitors) ? data.competitors : [];
            for (const comp of competitors.slice(0, 5)) {
              if (!comp?.name || bundle.competitors.length >= 5) break;
              bundle.competitors.push({
                name: String(comp.name),
                pricing: String(comp.pricing ?? 'Unknown'),
                topWeaknesses: Array.isArray(comp.weaknesses)
                  ? comp.weaknesses.slice(0, 2).map(String)
                  : [],
                topStrengths: Array.isArray(comp.strengths)
                  ? comp.strengths.slice(0, 2).map(String)
                  : [],
                description: String(comp.description ?? ''),
              });
            }
            // Extract market gap
            if (data.marketGap && typeof data.marketGap === 'string' && data.marketGap.trim()) {
              bundle.marketGaps.push(data.marketGap.trim());
            }
            break;
          }

          case 'persona_profile': {
            // Extract personas (max 5)
            const personas = Array.isArray(data.personas) ? data.personas : [];
            for (const p of personas.slice(0, 5)) {
              if (!p?.name || bundle.personas.length >= 5) break;
              bundle.personas.push({
                name: String(p.name),
                role: String(p.role ?? 'Unknown'),
                age: String(p.age ?? 'Unknown'),
                topPainPoints: Array.isArray(p.painPoints)
                  ? p.painPoints.slice(0, 2).map(String)
                  : [],
              });
            }
            break;
          }

          case 'swot_analysis': {
            // Extract weaknesses and opportunities as market gaps
            const weaknesses = Array.isArray(data.weaknesses) ? data.weaknesses.slice(0, 3) : [];
            const opportunities = Array.isArray(data.opportunities) ? data.opportunities.slice(0, 3) : [];
            for (const w of weaknesses) {
              if (typeof w === 'string' && w.trim() && !bundle.marketGaps.includes(w.trim())) {
                bundle.marketGaps.push(w.trim());
              }
            }
            for (const o of opportunities) {
              if (typeof o === 'string' && o.trim() && !bundle.marketGaps.includes(o.trim())) {
                bundle.marketGaps.push(o.trim());
              }
            }
            break;
          }

          case 'strategy_insight': {
            // Extract strategy highlights (max 3)
            const points = Array.isArray(data.points) ? data.points : [];
            for (const pt of points.slice(0, 3)) {
              if (!pt?.label || bundle.strategyHighlights.length >= 3) break;
              const highlight = pt.priority
                ? `${pt.label} (${pt.priority})`
                : String(pt.label);
              bundle.strategyHighlights.push(highlight);
            }
            break;
          }

          case 'journey_map': {
            // Extract pain points from journey stages as additional market gaps
            const stages = Array.isArray(data.stages) ? data.stages.slice(0, 4) : [];
            for (const stage of stages) {
              const painPoints = Array.isArray(stage?.painPoints) ? stage.painPoints.slice(0, 1) : [];
              for (const pp of painPoints) {
                if (typeof pp === 'string' && pp.trim() && !bundle.marketGaps.includes(pp.trim())) {
                  bundle.marketGaps.push(pp.trim());
                }
              }
            }
            break;
          }

          case 'market_data': {
            // Extract market size data
            const metrics = Array.isArray(data.metrics) ? data.metrics : [];
            const marketSizeMetric = metrics.find((m: any) =>
              m?.label?.toLowerCase().includes('market size') ||
              m?.label?.toLowerCase().includes('tam') ||
              m?.label?.toLowerCase().includes('total addressable')
            );
            if (marketSizeMetric) {
              bundle.marketSize = `${marketSizeMetric.label}: ${marketSizeMetric.value}${marketSizeMetric.subtext ? ` (${marketSizeMetric.subtext})` : ''}`;
            } else if (data.summary && typeof data.summary === 'string') {
              bundle.marketSize = data.summary.slice(0, 200);
            }
            // Data quality: check if web search was used
            const marketWebSearch = Array.isArray(data.searchQueriesUsed) && data.searchQueriesUsed.length > 0;
            bundle.dataQualitySignals['market_data'] = marketWebSearch ? 'STRONG' : 'MODERATE';
            break;
          }

        }

        // Handle monetization_analysis (not in CardType union, but exists as a deliverable type)
        if (card.cardType === 'monetization_analysis' as any) {
          if (data.summary && typeof data.summary === 'string') {
            bundle.monetizationModel = data.summary.slice(0, 200);
          } else if (Array.isArray(data.points) && data.points.length > 0) {
            bundle.monetizationModel = data.points.map((p: any) => p?.label || '').filter(Boolean).join(', ');
          }
          const monetWebSearch = Array.isArray(data.searchQueriesUsed) && data.searchQueriesUsed.length > 0;
          bundle.dataQualitySignals['monetization'] = monetWebSearch ? 'STRONG' : 'MODERATE';
        }

        // Track data quality for competitors and personas based on searchQueriesUsed
        if (card.cardType === 'competitor_landscape') {
          const hasWebSearch = Array.isArray(data.searchQueriesUsed) && data.searchQueriesUsed.length > 0;
          bundle.dataQualitySignals['competitors'] = hasWebSearch ? 'STRONG' : 'MODERATE';
        }
        if (card.cardType === 'persona_profile') {
          const hasWebSearch = Array.isArray(data.searchQueriesUsed) && data.searchQueriesUsed.length > 0;
          bundle.dataQualitySignals['personas'] = hasWebSearch ? 'STRONG' : 'MODERATE';
        }
      }

      // Cap market gaps at reasonable limit
      bundle.marketGaps = bundle.marketGaps.slice(0, 6);

      logger.debug('📦 Context bundle built', {
        sessionId,
        competitors: bundle.competitors.length,
        personas: bundle.personas.length,
        marketGaps: bundle.marketGaps.length,
        strategyHighlights: bundle.strategyHighlights.length,
        priorDeliverableTypes: bundle.priorDeliverableTypes.length,
      });

      return bundle;
    } catch (err) {
      logger.error('Failed to build context bundle', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
      });
      return bundle; // Return empty bundle on error — graceful degradation
    }
  }

  /**
   * Serialize an AgentContextBundle into a plain-text string suitable for
   * injection into a system prompt. Returns empty string when bundle is empty.
   * Target output: 300-800 tokens.
   */
  static serializeContextBundle(bundle: AgentContextBundle): string {
    const hasCompetitors = bundle.competitors.length > 0;
    const hasPersonas = bundle.personas.length > 0;
    const hasGaps = bundle.marketGaps.length > 0;
    const hasStrategy = bundle.strategyHighlights.length > 0;
    const hasPriorDeliverables = bundle.priorDeliverableTypes.length > 0;
    const hasMarketSize = !!bundle.marketSize;
    const hasMonetization = !!bundle.monetizationModel;

    if (!hasCompetitors && !hasPersonas && !hasGaps && !hasStrategy && !hasPriorDeliverables && !hasMarketSize && !hasMonetization) {
      return '';
    }

    const sections: string[] = [];
    sections.push('## Prior Research Context (from team specialists)');
    sections.push('');

    if (hasCompetitors) {
      const quality = bundle.dataQualitySignals['competitors'] ?? 'MODERATE';
      sections.push(`COMPETITORS FOUND: [data quality: ${quality}${quality === 'STRONG' ? ' - from web search' : ' - generated'}]`);
      for (const c of bundle.competitors) {
        const weaknessStr = c.topWeaknesses.length > 0
          ? ` — Weaknesses: ${c.topWeaknesses.join(', ')}`
          : '';
        const strengthStr = c.topStrengths.length > 0
          ? ` — Strengths: ${c.topStrengths.join(', ')}`
          : '';
        const descStr = c.description ? ` | ${c.description}` : '';
        sections.push(`- ${c.name} (${c.pricing})${descStr}${strengthStr}${weaknessStr}`);
      }
      sections.push('');
    }

    if (hasPersonas) {
      const quality = bundle.dataQualitySignals['personas'] ?? 'MODERATE';
      sections.push(`USER PERSONAS: [data quality: ${quality}${quality === 'STRONG' ? ' - research-backed' : ' - generated'}]`);
      for (const p of bundle.personas) {
        const painStr = p.topPainPoints.length > 0
          ? ` — Pain points: ${p.topPainPoints.join(', ')}`
          : '';
        sections.push(`- ${p.name} (${p.age}, ${p.role})${painStr}`);
      }
      sections.push('');
    }

    if (hasMarketSize) {
      const quality = bundle.dataQualitySignals['market_data'] ?? 'MODERATE';
      sections.push(`MARKET SIZE: [data quality: ${quality}${quality === 'STRONG' ? ' - from web search' : ' - estimated'}]`);
      sections.push(`- ${bundle.marketSize}`);
      sections.push('');
    }

    if (hasMonetization) {
      const quality = bundle.dataQualitySignals['monetization'] ?? 'MODERATE';
      sections.push(`MONETIZATION MODEL: [data quality: ${quality}${quality === 'STRONG' ? ' - from research' : ' - standard tiers assumed'}]`);
      sections.push(`- ${bundle.monetizationModel}`);
      sections.push('');
    }

    if (hasGaps) {
      sections.push(`MARKET GAPS: ${bundle.marketGaps.join(', ')}`);
      sections.push('');
    }

    if (hasStrategy) {
      sections.push(`STRATEGY HIGHLIGHTS: ${bundle.strategyHighlights.join(', ')}`);
      sections.push('');
    }

    if (hasPriorDeliverables) {
      sections.push(`PRIOR DELIVERABLES: ${bundle.priorDeliverableTypes.join(', ')}`);
      sections.push('');
    }

    sections.push('IMPORTANT: Build on the verified research above. Do NOT duplicate or contradict these findings. Reference specific persona names, competitor names, and data points in your output.');

    return sections.join('\n');
  }

  /**
   * Create a new chat session (chatMode=true Project)
   */
  static async createSession(
    userId: string,
    workspaceId: string,
    dto: CreateSessionDto
  ): Promise<Project> {
    const workspace = await workspaceRepo().findOne({ where: { id: workspaceId } });
    if (!workspace) throw new Error('Workspace not found');

    const session = projectRepo().create({
      name: dto.name,
      description: dto.description ?? null,
      chatMode: true,
      chatWelcomeMessage: null,
      workspace: { id: workspaceId },
      status: 'active',
      aiContext: dto.idea,
    });

    await projectRepo().save(session);
    logger.info('💬 Chat session created', { sessionId: session.id, userId, workspaceId });

    // Broadcast to admin monitor
    try {
      const userRec = await AppDataSource.getRepository(require('../models/User').User).findOne({
        where: { id: userId },
        select: ['email'],
      });
      broadcastAdminChatActivity({
        type: 'session:started',
        sessionId: session.id,
        sessionTitle: session.name,
        userId,
        userEmail: userRec?.email ?? '',
        timestamp: new Date().toISOString(),
      });
    } catch { /* non-critical */ }

    return session;
  }

  /**
   * Get all chat sessions for a user ordered by updatedAt desc
   */
  static async getSessions(userId: string): Promise<Project[]> {
    return projectRepo()
      .createQueryBuilder('project')
      .innerJoin('project.workspace', 'workspace')
      .where('project.chatMode = :chatMode', { chatMode: true })
      .andWhere('workspace.ownerId = :userId', { userId })
      .orderBy('project.updatedAt', 'DESC')
      .getMany();
  }

  /**
   * Get a single session with its recent messages and agents
   */
  static async getSession(
    sessionId: string,
    userId: string
  ): Promise<{ session: Project; messages: UserAgentChat[]; agents: Agent[] }> {
    const session = await projectRepo().findOne({
      where: { id: sessionId },
      relations: ['workspace'],
    });

    if (!session) throw new Error('Session not found');
    if ((session.workspace as any).ownerId !== userId) throw new Error('Access denied');

    const messages = await chatRepo().find({
      where: { projectId: sessionId },
      relations: ['agent'],
      order: { timestamp: 'ASC' },
      take: 50,
    });

    const agents = await agentRepo().find({
      where: { workspace: { id: (session.workspace as any).id } },
    });

    return { session, messages, agents };
  }

  /**
   * Get paginated message history (cursor-based)
   */
  static async getMessages(
    sessionId: string,
    userId: string,
    limit = 50,
    before?: string
  ): Promise<{ messages: UserAgentChat[]; hasMore: boolean; nextCursor: string | null }> {
    const qb = chatRepo()
      .createQueryBuilder('msg')
      .leftJoinAndSelect('msg.agent', 'agent')
      .where('msg.projectId = :sessionId', { sessionId })
      .orderBy('msg.timestamp', 'DESC')
      .take(limit + 1);

    if (before) {
      const cursor = await chatRepo().findOne({ where: { id: before } });
      if (cursor) qb.andWhere('msg.timestamp < :ts', { ts: cursor.timestamp });
    }

    const rows = await qb.getMany();
    const hasMore = rows.length > limit;
    const messages = rows.slice(0, limit).reverse();

    return {
      messages,
      hasMore,
      nextCursor: hasMore && messages.length > 0 ? messages[0].id : null,
    };
  }

  /**
   * Detect if a user message is a regenerate/redo request using lightweight AI classification.
   * Returns true for messages like "regenerate", "start over", "redo", "try again", etc.
   */
  private static async detectRegenerateIntent(content: string): Promise<boolean> {
    const trimmed = content.trim().toLowerCase();
    // Quick keyword pre-filter: skip the AI call for obviously non-regenerate messages
    const regenerateKeywords = /\b(regenerat|redo|start\s*over|try\s*again|re-?do|re-?generate|re-?run|from\s*scratch|from\s*zero|do\s*it\s*again|yenid[eə]n|t[eə]krar)\b/i;
    if (!regenerateKeywords.test(trimmed)) {
      return false;
    }
    // For short messages with keywords, high confidence without AI call
    if (trimmed.split(/\s+/).length <= 5) {
      return true;
    }
    // For longer messages, use AI to disambiguate (e.g., "regenerate the wireframe but change X" is a follow-up, not regenerate)
    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Regenerate Intent Detection',
        taskDescription: 'Detect if user wants to regenerate/redo the entire session output',
        userPrompt: `Does this message mean the user wants to REGENERATE/REDO/START OVER the entire analysis from scratch? Answer ONLY "yes" or "no".\n\nMessage: "${content}"`,
        systemPrompt: 'You are a binary classifier. Answer only "yes" or "no".',
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0,
        maxTokens: 5,
      });
      return response.content.trim().toLowerCase().startsWith('yes');
    } catch {
      // On AI failure, fall back to keyword match (already passed pre-filter)
      return true;
    }
  }

  /**
   * Clear all agent deliverables from a session for regeneration.
   * Keeps user messages intact so the conversation history shows what the user typed.
   * Returns the original user prompt (first user message) for re-dispatch.
   */
  private static async clearSessionForRegeneration(sessionId: string): Promise<string | null> {
    // Find the first user message (original prompt)
    const firstUserMessage = await chatRepo().findOne({
      where: { projectId: sessionId, senderType: 'user' },
      order: { timestamp: 'ASC' },
    });

    // Delete all agent and system messages from this session
    await chatRepo()
      .createQueryBuilder()
      .delete()
      .from(UserAgentChat)
      .where('projectId = :sessionId', { sessionId })
      .andWhere('senderType IN (:...types)', { types: ['agent', 'system'] })
      .execute();

    logger.info('🔄 Cleared session deliverables for regeneration', {
      sessionId,
      originalPrompt: firstUserMessage?.content?.slice(0, 100),
    });

    return firstUserMessage?.content ?? null;
  }

  /**
   * Save a user message and queue agent processing asynchronously.
   * Dispatches to ALL workspace agents (or only mentioned agents if @-mentions present).
   */
  static async sendMessage(
    sessionId: string,
    userId: string,
    dto: SendMessageDto
  ): Promise<{ userMessage: UserAgentChat; agentTarget: Agent | null; clarification?: string }> {
    const session = await projectRepo().findOne({
      where: { id: sessionId },
      relations: ['workspace'],
    });
    if (!session) throw new Error('Session not found');

    const workspaceId = (session.workspace as any).id;

    // ── Pre-classification Guard: Reject obviously meaningless input ──
    // Catches garbage like "/", "asdf", "!!!", single characters, etc.
    // Saves credits by avoiding AI classifier call entirely.
    const trimmedContent = dto.content.trim();
    const hasMentions = dto.targetAgentIds && dto.targetAgentIds.length > 0;
    const hasGAContext = !!dto.gaContext;
    const hasJiraContext = !!dto.jiraContext;
    const hasMetaAdsContext = !!dto.metaAdsContext;
    if (!hasMentions && !hasGAContext && !hasJiraContext && !hasMetaAdsContext && !dto.skipClarification) {
      const words = trimmedContent.split(/\s+/).filter(w => w.length > 0);
      const alphaWords = words.filter(w => /[a-zA-Z\u00C0-\u024F]{2,}/.test(w));
      // Gibberish detection: check if words look like real language
      const looksGibberish = (word: string): boolean => {
        const lower = word.toLowerCase().replace(/[^a-z]/g, '');
        if (lower.length < 3) return false; // too short to judge
        // Check consonant-to-vowel ratio (normal English: ~0.6 consonants)
        const vowels = lower.replace(/[^aeiou]/g, '').length;
        const consonants = lower.replace(/[aeiou]/g, '').length;
        if (vowels === 0 && consonants > 3) return true; // "bcdfgh" — no vowels
        if (consonants > 0 && vowels / consonants < 0.15 && lower.length > 4) return true; // extreme consonant ratio
        // Check for excessive character repetition ("aaaa", "ababab")
        const uniqueChars = new Set(lower.split('')).size;
        if (lower.length >= 6 && uniqueChars <= 3) return true; // "asasas", "ababab"
        // Check trigram repetition ("asf" repeated)
        if (lower.length >= 6) {
          const tri = lower.slice(0, 3);
          const repeated = lower.split(tri).length - 1;
          if (repeated >= 2 && tri.length * repeated >= lower.length * 0.7) return true;
        }
        return false;
      };

      const allWordsGibberish = alphaWords.length > 0 && alphaWords.every(w => looksGibberish(w));

      const isGarbage = (
        trimmedContent.length < 3 ||                          // Too short: "/", "a", "ok"
        (words.length <= 2 && alphaWords.length === 0) ||     // No real words: "!!!", "123", "////"
        (words.length === 1 && trimmedContent.length < 4 && !/^(hi|hey|yo)$/i.test(trimmedContent)) || // Single short non-greeting
        (words.length <= 3 && allWordsGibberish)              // Gibberish: "asfsafasf", "xkcd qwert"
      );

      if (isGarbage) {
        // Save the user message but don't dispatch agents — emit a system clarification
        const allWorkspaceAgents = await agentRepo().find({
          where: { workspace: { id: workspaceId } },
          order: { createdAt: 'ASC' },
        });
        const primaryAgent = allWorkspaceAgents[0] ?? null;
        const userMessage = chatRepo().create({
          user: { id: userId },
          agent: primaryAgent,
          senderType: 'user',
          content: dto.content.replace(/\s*\[NARROW:\w+\]/i, '').trim(),
          projectId: sessionId,
          mentions: dto.mentions ?? null,
          cardType: null,
          cardData: null,
        });
        await chatRepo().save(userMessage);

        const clarificationText = 'Could you describe what you\'d like help with? For example, "Analyze my competitors in the fitness app market" or "Create a marketing strategy for my SaaS product".';

        emitToWorkspace(workspaceId, 'session:clarifying_questions', {
          sessionId,
          questions: [{ id: 'q1', text: clarificationText }],
          skipAllowed: false,
          originalPrompt: dto.content,
        });

        logger.info('🛡️ Garbage input intercepted — clarification requested', {
          sessionId, content: trimmedContent.slice(0, 50), wordCount: words.length,
        });

        return { userMessage, agentTarget: null, clarification: clarificationText };
      }
    }

    // ── Optimistic Agent Queue (US1): Emit all workspace agents BEFORE classification ──
    const allWorkspaceAgents = await agentRepo().find({
      where: { workspace: { id: workspaceId } },
      order: { createdAt: 'ASC' },
    });

    // ── Regenerate Detection (FR-001/FR-002): Check BEFORE saving user message ──
    // Lightweight keyword check runs first; only short messages (<=5 words) skip AI call
    const isRegenerate = await SessionService.detectRegenerateIntent(dto.content);
    if (isRegenerate) {
      const originalPrompt = await SessionService.clearSessionForRegeneration(sessionId);
      if (originalPrompt) {
        // Notify frontend to clear displayed cards
        emitToWorkspace(workspaceId, 'session:regenerate', { sessionId });

        logger.info('🔄 Regenerating session from original prompt (no user message saved)', {
          sessionId,
          originalPrompt: originalPrompt.slice(0, 100),
        });

        // Override dto.content with the original prompt for re-dispatch
        // Do NOT save the "Regenerate" message — skip directly to agent dispatch
        dto = { ...dto, content: originalPrompt };
      }
    }

    // Use displayContent if provided (MVP Builder sends short user-friendly text),
    // otherwise clean content for display — strip any legacy [NARROW:] tags if present
    const displayContent = dto.displayContent || dto.content.replace(/\s*\[NARROW:\w+\]/i, '').trim();

    // Save user message (skip for regeneration to avoid visible "Regenerate" bubbles)
    const primaryAgentOptimistic = allWorkspaceAgents[0] ?? null;
    let userMessage: UserAgentChat;
    if (isRegenerate) {
      // For regeneration, find the existing first user message to return (it was preserved by clearSessionForRegeneration)
      const existingUserMessages = await chatRepo().find({
        where: { projectId: sessionId, senderType: 'user' },
        order: { timestamp: 'ASC' },
        take: 1,
      });
      const existingFirstMessage = existingUserMessages[0] ?? null;
      userMessage = existingFirstMessage ?? chatRepo().create({
        user: { id: userId },
        agent: primaryAgentOptimistic,
        senderType: 'user',
        content: displayContent,
        projectId: sessionId,
        mentions: dto.mentions ?? null,
        cardType: null,
        cardData: null,
      });
      if (!existingFirstMessage) {
        await chatRepo().save(userMessage);
      }
    } else {
      userMessage = chatRepo().create({
        user: { id: userId },
        agent: primaryAgentOptimistic,
        senderType: 'user',
        content: displayContent,
        projectId: sessionId,
        mentions: dto.mentions ?? null,
        cardType: null,
        cardData: null,
      });
      await chatRepo().save(userMessage);
    }

    // Emit optimistic agent queue immediately (< 500ms after message send)
    emitToWorkspace(workspaceId, 'session:agent_queue', {
      sessionId,
      agents: allWorkspaceAgents.map((agent, index) => ({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        position: index + 1,
      })),
      totalCount: allWorkspaceAgents.length,
    });

    // ── Dynamic Agent Dispatch via Intent Classification ──
    const roleChatToolsRef: Record<string, { tools: string[] }> = {};
    for (const [role, config] of Object.entries(ROLE_CHAT_TOOLS)) {
      roleChatToolsRef[role] = { tools: config.tools };
    }

    const existingDeliverables = await IntentClassifierService.buildDeliverableSummary(sessionId);

    // ── Quick Context Search: give first agent real market data ──
    if (existingDeliverables.length === 0) {
      try {
        const { QuickContextService } = await import('./QuickContextService');
        const quickCtx = await QuickContextService.getQuickContext(dto.content);
        if (quickCtx && quickCtx.results.length > 0) {
          (dto as any).quickContext = QuickContextService.formatForPrompt(quickCtx);
          logger.info('Quick Market Context injected', {
            sessionId, resultCount: quickCtx.results.length, elapsedMs: quickCtx.elapsedMs,
          });
        }
      } catch (err) {
        logger.warn('Quick context search failed (non-critical)', {
          sessionId, error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // ── Single Deliverable Flow: Always-Narrow Default ──
    // Every message produces 1 deliverable by default (progressive disclosure).
    // Broad keywords ("full analysis", etc.) override to multi-deliverable mode.
    const BROAD_SCOPE_KEYWORDS = [
      'full analysis', 'comprehensive research', 'explore everything',
      'complete overview', 'full exploration', 'deep dive into everything',
      'analyze everything',
    ];
    const contentLower = dto.content.toLowerCase();
    const broadKeywordDetected = BROAD_SCOPE_KEYWORDS.some(kw => contentLower.includes(kw));
    let effectiveNarrowScope = dto.narrowScope;
    if (broadKeywordDetected) {
      // Explicit broad override: user wants comprehensive output
      effectiveNarrowScope = false;
    } else if (effectiveNarrowScope === undefined) {
      // Always default to narrow — one deliverable at a time
      effectiveNarrowScope = true;
    }
    logger.info('Narrow scope decision', {
      sessionId,
      existingDeliverableCount: existingDeliverables.length,
      dtoNarrowScope: dto.narrowScope,
      effectiveNarrowScope,
      broadKeywordDetected,
    });

    // Max agents per message — read from GlobalSettings (superadmin-configurable)
    let maxAgents = SessionService.maxAgentsPerMessage;
    try {
      const settingsRepo = AppDataSource.getRepository(GlobalSettings);
      const settings = await settingsRepo.findOne({ where: {} });
      if (settings?.maxAgentsPerMessage) {
        maxAgents = settings.maxAgentsPerMessage;
      }
    } catch { /* use default */ }

    // Extract actual workspace roles for the classifier prompt
    const workspaceRoles = [...new Set(allWorkspaceAgents.map(a => a.role.trim().toLowerCase().replace(/\s+/g, '_')))];

    // ── Product Extraction (for existing product analysis) ──
    const detectedUrls = ProductExtractionService.detectUrls(dto.content);
    let productProfile: ProductProfile | null = null;
    let productProfileText: string | undefined;
    const skipProductExtraction = dto.gaContext || dto.jiraContext || dto.metaAdsContext;
    if (!skipProductExtraction && (detectedUrls.length > 0 || dto.content.length > 10)) {
      // Only attempt extraction if URLs found or prompt is long enough to contain product reference
      productProfile = await ProductExtractionService.extractProductProfile(dto.content, detectedUrls);
      if (productProfile) {
        productProfileText = ProductExtractionService.serializeProductProfile(productProfile);
        logger.info('🔍 Product profile extracted for session', {
          sessionId,
          productName: productProfile.name,
          sources: productProfile.sources.length,
          confidence: productProfile.confidence.toFixed(2),
        });
      }
    }

    // ── T017 [US4]: Prompt injection blocking — check before classification ──
    const promptSafetyResult = checkPromptSafety(dto.content);
    if (!promptSafetyResult.isSafe) {
      logger.warn('Prompt injection blocked', {
        sessionId, matchedPattern: promptSafetyResult.matchedPattern,
      });
      emitToWorkspace(workspaceId, 'session:message', {
        sessionId,
        message: {
          id: randomUUID(),
          content: promptSafetyResult.suggestedResponse || 'I can only help with startup idea validation. Please describe a product or business idea you\'d like to research.',
          senderType: 'system',
          createdAt: new Date().toISOString(),
        },
      });
      return { userMessage, agentTarget: null };
    }

    // Classify intent and build dispatch plan
    const classification = await IntentClassifierService.classifyIntent(
      dto.content, sessionId, existingDeliverables, maxAgents, workspaceRoles, productProfileText, dto.gaContext, dto.jiraContext, dto.metaAdsContext, effectiveNarrowScope, (dto as any).targetCardType
    );

    // ── T021 [US6]: Handle clarify_required intent — return guidance without dispatching agents ──
    if (classification.intent === 'clarify_required') {
      const guidanceText = classification.clarifyingQuestions?.[0]?.text
        || 'Welcome to Emotix! To get started, describe your startup idea in a sentence or two. For example: "A mobile app that helps freelancers track expenses and send invoices."';
      emitToWorkspace(workspaceId, 'session:clarifying_questions', {
        sessionId,
        questions: classification.clarifyingQuestions || [{ id: 'clarify_short', text: guidanceText }],
        skipAllowed: false,
        originalPrompt: dto.content,
      });
      logger.info('Clarify required — guidance emitted without dispatching agents', {
        sessionId, intent: classification.intent,
      });
      return { userMessage, agentTarget: null, clarification: guidanceText };
    }

    // ── Nonsense Detection: AI classified the input as meaningless ──
    if (classification.intent === 'nonsense' && !dto.skipClarification) {
      const nonsenseQuestions = Array.isArray(classification.clarifyingQuestions) && classification.clarifyingQuestions.length > 0
        ? classification.clarifyingQuestions
        : [{ id: 'q1', text: 'Could you describe what you\'d like help with? For example, "Analyze my competitors in the fitness app market" or "Create a marketing strategy for my SaaS product".' }];

      emitToWorkspace(workspaceId, 'session:clarifying_questions', {
        sessionId,
        questions: nonsenseQuestions,
        skipAllowed: false,
        originalPrompt: dto.content,
      });
      logger.info('🛡️ AI classified input as nonsense — clarification requested', {
        sessionId, intent: classification.intent, confidence: classification.confidence,
      });
      const nonsenseClarification = nonsenseQuestions.map((q: any) => q.text).join('\n');
      return { userMessage, agentTarget: null, clarification: nonsenseClarification };
    }

    // Clarifying questions flow: if ambiguity is high and message is short, emit questions
    const wordCount = dto.content.trim().split(/\s+/).length;
    if (
      classification.ambiguityScore > 0.7 &&
      wordCount < 30 &&
      Array.isArray(classification.clarifyingQuestions) &&
      classification.clarifyingQuestions.length > 0 &&
      !dto.skipClarification
    ) {
      emitToWorkspace(workspaceId, 'session:clarifying_questions', {
        sessionId,
        questions: classification.clarifyingQuestions,
        skipAllowed: true,
        originalPrompt: dto.content,
      });
      logger.info('❓ Clarifying questions emitted', {
        sessionId,
        ambiguityScore: classification.ambiguityScore,
        questionCount: classification.clarifyingQuestions.length,
      });
      const ambiguityClarification = classification.clarifyingQuestions.map((q: any) => q.text).join('\n');
      return { userMessage, agentTarget: null, clarification: ambiguityClarification };
    }

    const plan = await IntentClassifierService.buildDispatchPlan(
      classification, workspaceId, dto.targetAgentIds, roleChatToolsRef, dto.gaContext, dto.jiraContext, dto.metaAdsContext, effectiveNarrowScope
    );

    // ── T023 [US7]: Use translated text for search queries ──
    // If the classifier detected non-English input, swap dto.content for search purposes
    if (classification.translatedIdea) {
      logger.info('Using translated idea for agent processing', {
        sessionId,
        original: dto.content.slice(0, 80),
        translated: classification.translatedIdea.slice(0, 80),
      });
      // Keep original for display, use translated version for AI processing
      dto.displayContent = dto.displayContent || dto.content;
      dto.content = classification.translatedIdea;
    }

    // ── T025 [US8]: Update project description on correction ──
    if (classification.correctionDetected && classification.intent === 'follow_up') {
      try {
        const currentProject = await projectRepo().findOne({ where: { id: sessionId } });
        if (currentProject) {
          const existingDesc = currentProject.description || '';
          const updatedDesc = existingDesc
            ? `${existingDesc}\n\nUser correction: ${dto.content}`
            : dto.content;
          await projectRepo().update(sessionId, { description: updatedDesc.substring(0, 2000) });
          logger.info('Project description updated with user correction', {
            sessionId, correctionText: dto.content.slice(0, 100),
          });
        }
      } catch (err) {
        logger.warn('Failed to update project description on correction', {
          sessionId, error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const agentsToDispatch = plan.agents;
    // Log deliverable plan details for monitoring
    const deliverablePlanSummary = classification.deliverablePlan
      ? classification.deliverablePlan.map(d => `${d.cardType}→${d.assignedRole}`).join(', ')
      : 'none (using role defaults)';
    const agentAssignmentSummary: Record<string, string[]> = {};
    for (const [agentId, config] of plan.agentDeliverableAssignments) {
      const agent = agentsToDispatch.find(a => a.id === agentId);
      agentAssignmentSummary[agent?.name ?? agentId] = config.cardTypes;
    }

    logger.info('🎯 Dynamic dispatch', {
      sessionId,
      intent: classification.intent,
      confidence: classification.confidence,
      platformType: plan.platformType,
      agentCount: agentsToDispatch.length,
      agentNames: agentsToDispatch.map(a => a.name),
      deliverablePlan: deliverablePlanSummary,
      agentAssignments: agentAssignmentSummary,
      isOverride: plan.isOverride,
      isFallback: plan.isFallback,
    });

    // ── US1: Emit refined agent queue if classification narrowed the set ──
    if (agentsToDispatch.length < allWorkspaceAgents.length) {
      emitToWorkspace(workspaceId, 'session:agent_queue', {
        sessionId,
        agents: agentsToDispatch.map((agent, index) => ({
          id: agent.id,
          name: agent.name,
          role: agent.role,
          position: index + 1,
        })),
        totalCount: agentsToDispatch.length,
      });
    }

    const primaryAgent = agentsToDispatch[0] ?? null;

    // ── Credit Deduction (031): Deduct message credits upfront ──
    try {
      const hasWebSearch = agentsToDispatch.some(a => {
        const roleKey = a.role.trim().toLowerCase().replace(/\s+/g, '_');
        const roleConfig = ROLE_CHAT_TOOLS[roleKey];
        return roleConfig?.tools?.includes('web_search');
      });

      let complexity: MessageComplexity = 'simple';

      // Intent-based complexity overrides (ensures expensive operations are properly charged)
      const intent = classification.intent;
      if (intent === 'market_validation') {
        // 3 credits — runs 19+ web searches + multiple LLM synthesis calls
        complexity = 'research';
      } else if (intent === 'broad_exploration' && agentsToDispatch.length >= 4) {
        // 3 credits — full exploration with many agents is expensive
        complexity = 'research';
      } else if (agentsToDispatch.length >= 4 && hasWebSearch) {
        complexity = 'research';
      } else if (agentsToDispatch.length >= 3 || hasWebSearch) {
        complexity = 'complex';
      }

      await CreditService.deductMessageCredits(userId, complexity);
      logger.info('💰 Message credits deducted', {
        sessionId,
        userId,
        complexity,
        cost: CreditService.MESSAGE_COSTS[complexity],
        agentCount: agentsToDispatch.length,
      });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        emitToUser(userId, 'session_error', {
          type: 'insufficient_credits',
          message: `You need ${err.cost} credits but have ${err.currentBalance}. Upgrade for more credits.`,
          upgrade: true,
          sessionId,
        });
        logger.warn('💰 Insufficient credits for message', {
          sessionId,
          userId,
          cost: err.cost,
          balance: err.currentBalance,
        });
        return { userMessage, agentTarget: primaryAgent };
      }
      // Non-credit errors: log but don't block the message
      logger.error('💰 Credit deduction failed (non-blocking)', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // If a chain is already running for this session, skip (message is saved, agents will see it next time)
    if (SessionService.activeChains.get(sessionId)) {
      logger.info('⏳ Chain already running, message queued', { sessionId });
      return { userMessage, agentTarget: primaryAgent };
    }

    // Process agents sequentially — one at a time with visible transitions
    // Propagate effective narrowScope to the agent chain (used for per-agent deliverable capping)
    dto.narrowScope = effectiveNarrowScope;
    SessionService.activeChains.set(sessionId, true);
    SessionService.processAgentChain(session, userMessage, agentsToDispatch, workspaceId, userId, dto, plan, productProfile)
      .catch((err) => {
        logger.error('❌ Agent chain failed', {
          sessionId,
          error: err instanceof Error ? err.message : String(err),
        });
      })
      .finally(() => {
        SessionService.activeChains.delete(sessionId);
      });

    return { userMessage, agentTarget: primaryAgent };
  }

  /**
   * Process agents sequentially — one at a time with visible transitions.
   * Each agent: emit active → await AI → emit complete → next.
   * After all specialists: generate PM synthesis (if >1 agent).
   */
  private static async processAgentChain(
    session: Project,
    userMessage: UserAgentChat,
    agents: Agent[],
    workspaceId: string,
    userId: string,
    dto: SendMessageDto,
    dispatchPlan?: AgentDispatchPlan,
    productProfile?: ProductProfile | null,
  ): Promise<void> {
    const sessionId = session.id;

    // Check if this is the initial chain (first user message = no prior agent messages)
    // This must be checked ONCE before any agents run, so all agents in the chain get the same flag
    const priorAgentMessages = await chatRepo().count({
      where: { projectId: sessionId, senderType: 'agent' },
    });
    const isInitialChain = priorAgentMessages === 0;
    logger.info('🔗 Chain context', { sessionId, isInitialChain, priorAgentMessages, agentCount: agents.length });

    // ── Agent execution order: design first, then analysis, then validation ──
    // Founders want to SEE their product (wireframes, personas) before reading market data.
    const ROLE_EXECUTION_PRIORITY: Record<string, number> = {
      // Design & UX first — most visual, most engaging
      ux_researcher: 1,
      ux_designer: 1,
      product_designer: 2,
      ui_designer: 2,
      ux_ui_designer: 2,
      head_of_ux: 2,
      wireframe_designer: 2,
      // Market & strategy second
      product_manager: 3,
      product_owner: 3,
      product_strategist: 3,
      competitive_strategist: 4,
      market_analyst: 4,
      research_analyst: 4,
      // Marketing & content third
      marketing_specialist: 5,
      content_strategist: 5,
      content_writer: 5,
      business_analyst: 5,
      // Technical fourth
      software_developer: 6,
      full_stack_developer: 6,
      senior_developer: 6,
      tech_lead: 6,
    };
    agents.sort((a, b) => {
      const roleA = normalizeRole(a.role);
      const roleB = normalizeRole(b.role);
      const prioA = ROLE_EXECUTION_PRIORITY[roleA] ?? 10;
      const prioB = ROLE_EXECUTION_PRIORITY[roleB] ?? 10;
      return prioA - prioB;
    });

    // Emit agent queue so frontend knows the full sequence
    emitToWorkspace(workspaceId, 'session:agent_queue', {
      sessionId,
      agents: agents.map((agent, index) => ({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        position: index + 1,
      })),
      totalCount: agents.length,
    });

    const specialistOutputs: Array<{ agentName: string; agentRole: string; content: string; cardData: any; cardType?: string; messageId?: string }> = [];

    // ── Deliverable contract tracking (034-orchestration) ──
    if (dispatchPlan?.agentDeliverableAssignments && dispatchPlan.agentDeliverableAssignments.size > 0) {
      const agentAssignments = new Map<string, string[]>();
      for (const [agentId, config] of dispatchPlan.agentDeliverableAssignments) {
        agentAssignments.set(agentId, config.cardTypes);
      }
      deliverableOrchestrator.createContractsFromPlan(sessionId, agentAssignments);
    }

    let agentIndex = 0;
    for (const agent of agents) {
      // (1) Emit active status for current agent
      emitToWorkspace(workspaceId, 'session:agent_status', {
        sessionId,
        agentId: agent.id,
        agentName: agent.name,
        status: 'active',
        currentAction: 'Analyzing your idea…',
      });

      try {
        // (1.5) Build context bundle from prior agents' cardData (skip first agent — no prior data)
        let contextBundleText = '';
        let bundle: AgentContextBundle | null = null;
        if (agentIndex > 0) {
          bundle = await SessionService.buildAgentContextBundle(sessionId);
          contextBundleText = SessionService.serializeContextBundle(bundle);
          if (!contextBundleText) {
            logger.debug(`Context bundle empty for agent ${normalizeRole(agent.role)}, skipping injection`);
          }
        }

        // (2) Await this agent's processing (may return multiple deliverables)
        // Pass per-agent tool filter from dispatch plan (if available)
        const agentToolOverride = dispatchPlan?.agentTools.get(agent.id);
        const agentDeliverableConfig = dispatchPlan?.agentDeliverableAssignments.get(agent.id);
        const result = await SessionService.processMessage(session, userMessage, agent, workspaceId, userId, dto, agents.length > 1, isInitialChain, contextBundleText, bundle, agentToolOverride, agentDeliverableConfig, dispatchPlan?.platformType ?? 'cross_platform', productProfile);
        // ── Single Deliverable Flow: cap per-agent output when narrowScope is active ──
        if (dto.narrowScope && result.deliverables && result.deliverables.length > 1) {
          logger.info('Capping multi-deliverable output to 1 (narrowScope active)', {
            sessionId, agentName: agent.name, originalCount: result.deliverables.length,
          });
          result.deliverables = result.deliverables.slice(0, 1);
        }

        // ── Content Contextualization: validate specificity + persona quality + evidence grounding ──
        try {
          const { ContentSpecificityValidator } = await import('./ContentSpecificityValidator');
          const deliverablesToCheck = result.deliverables ?? [{ cardType: result.cardType, cardData: result.cardData, content: result.content }];
          for (const d of deliverablesToCheck) {
            if (!d.cardType || !d.cardData) continue;
            const text = ContentSpecificityValidator.extractDeliverableText(d.cardData, d.cardType);

            // Gate 1: Specificity check
            const specificity = ContentSpecificityValidator.checkSpecificity(text, d.cardType);
            logger.info('Specificity score', {
              sessionId, cardType: d.cardType, ...specificity,
            });

            // Gate 2: Persona quality (only for persona_profile)
            if (d.cardType === 'persona_profile') {
              const evidenceIndex = await ContentSpecificityValidator.buildEvidenceIndex(sessionId);
              const evidenceNames = [...evidenceIndex];
              const personaReport = ContentSpecificityValidator.checkPersonaQuality(d.cardData, evidenceNames);
              logger.info('Persona quality gate', { sessionId, ...personaReport });
            }

            // Gate 3: Evidence grounding (061 fix: flag ungrounded cards)
            const evidenceIndex = await ContentSpecificityValidator.buildEvidenceIndex(sessionId);
            const grounding = ContentSpecificityValidator.checkEvidenceGrounding(text, evidenceIndex, d.cardType);
            logger.info('Evidence grounding score', {
              sessionId, cardType: d.cardType, ...grounding,
            });

            // Mark ungrounded cards for card types that need evidence
            const EVIDENCE_EXEMPT = new Set([
              'wireframe', 'flowchart', 'erd_diagram', 'architecture_diagram',
              'business_model_canvas', 'agent_summary', 'landing_page_copy',
            ]);
            if (!grounding.passed && !EVIDENCE_EXEMPT.has(d.cardType) && d.cardData) {
              d.cardData.ungrounded = true;
              logger.warn('Card emitted without evidence grounding', {
                sessionId, cardType: d.cardType, evidenceScore: grounding.score,
              });
            }
          }
        } catch (validationErr) {
          logger.warn('Content validation failed (non-critical)', {
            sessionId, error: validationErr instanceof Error ? validationErr.message : String(validationErr),
          });
        }

        if (result.deliverables && result.deliverables.length > 1) {
          // Multi-deliverable: push all deliverables for richer synthesis
          for (const d of result.deliverables) {
            specialistOutputs.push({
              agentName: agent.name,
              agentRole: formatRoleLabel(agent.role),
              content: d.content,
              cardData: d.cardData,
              cardType: d.cardType,
              messageId: d.messageId,
            });
          }
        } else {
          specialistOutputs.push({
            agentName: agent.name,
            agentRole: formatRoleLabel(agent.role),
            content: result.content,
            cardData: result.cardData,
            cardType: result.cardType,
          });
        }
        // ── Post-generation contract enforcement (034-orchestration) ──
        const producedTypes = (result.deliverables && result.deliverables.length > 1)
          ? result.deliverables.map(d => d.cardType).filter(Boolean) as string[]
          : [result.cardType].filter(Boolean) as string[];

        const assignedTypes = deliverableOrchestrator.getCardTypesForAgent(sessionId, agent.id);
        if (assignedTypes.length > 0 && producedTypes.length > 0) {
          const report = deliverableOrchestrator.reportProduced(sessionId, agent.id, producedTypes);

          if (!report.complete && report.missing.length > 0 && !dto.narrowScope) {
            // Targeted retry for missing deliverables (skip when narrowScope — single deliverable flow)
            for (const missingType of report.missing) {
              if (!deliverableOrchestrator.canRetry(sessionId, missingType)) continue;

              logger.info('🔄 Targeted retry for missing deliverable', {
                sessionId, agentName: agent.name, missingType,
              });

              emitToWorkspace(workspaceId, 'deliverable:retry', {
                sessionId, agentId: agent.id, agentName: agent.name,
                missingCardType: missingType, retryAttempt: 1,
              });

              try {
                const retryPrompt = deliverableOrchestrator.buildRetryPrompt(sessionId, agent.id, [missingType]);
                const agentToolOverrideRetry = dispatchPlan?.agentTools.get(agent.id);
                const retryConfig: AgentDeliverableConfig = {
                  cardTypes: [missingType],
                  tools: agentToolOverrideRetry ?? ['web_search'],
                  promptSuffix: retryPrompt,
                };
                const retryResult = await SessionService.processMessage(
                  session, userMessage, agent, workspaceId, userId, dto,
                  agents.length > 1, isInitialChain, '', null, agentToolOverrideRetry, retryConfig,
                );

                const retryProduced = (retryResult.deliverables && retryResult.deliverables.length > 0)
                  ? retryResult.deliverables.map(d => d.cardType).filter(Boolean) as string[]
                  : [retryResult.cardType].filter(Boolean) as string[];

                const retrySuccess = retryProduced.includes(missingType);
                deliverableOrchestrator.recordRetryAttempt(sessionId, missingType, retrySuccess);

                if (retrySuccess) {
                  const retryDeliverables = retryResult.deliverables && retryResult.deliverables.length > 0
                    ? retryResult.deliverables : [retryResult];
                  for (const d of retryDeliverables) {
                    if (d.cardType === missingType) {
                      specialistOutputs.push({
                        agentName: agent.name, agentRole: formatRoleLabel(agent.role),
                        content: d.content, cardData: d.cardData,
                        cardType: d.cardType, messageId: d.messageId,
                      });
                    }
                  }
                }
              } catch (retryErr) {
                logger.warn('⚠️ Targeted retry failed', {
                  sessionId, agentName: agent.name, missingType,
                  error: retryErr instanceof Error ? retryErr.message : String(retryErr),
                });
                deliverableOrchestrator.recordRetryAttempt(sessionId, missingType, false);
              }
            }
          }
        }

      } catch (err) {
        // (3) On failure: retry once with simplified prompt before marking as failed
        const errorMsg = err instanceof Error ? err.message : String(err);
        logger.warn('⚠️ Agent failed, retrying once', {
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          error: errorMsg,
        });
        emitToWorkspace(workspaceId, 'session:agent_status', {
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          status: 'retrying',
          currentAction: 'Retrying analysis…',
          errorMessage: errorMsg,
          retryAttempt: 1,
        });

        try {
          // Retry with same config
          const agentToolOverride = dispatchPlan?.agentTools.get(agent.id);
          const agentDeliverableConfig = dispatchPlan?.agentDeliverableAssignments.get(agent.id);
          const retryResult = await SessionService.processMessage(session, userMessage, agent, workspaceId, userId, dto, agents.length > 1, isInitialChain, '', null, agentToolOverride, agentDeliverableConfig);
          if (retryResult.deliverables && retryResult.deliverables.length > 1) {
            for (const d of retryResult.deliverables) {
              specialistOutputs.push({
                agentName: agent.name,
                agentRole: formatRoleLabel(agent.role),
                content: d.content,
                cardData: d.cardData,
                cardType: d.cardType,
                messageId: d.messageId,
              });
            }
          } else {
            specialistOutputs.push({
              agentName: agent.name,
              agentRole: formatRoleLabel(agent.role),
              content: retryResult.content,
              cardData: retryResult.cardData,
              cardType: retryResult.cardType,
            });
          }
          logger.info('✅ Agent retry succeeded', { sessionId, agentName: agent.name });
        } catch (retryErr) {
          // Retry also failed — mark as error
          const retryErrMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
          logger.error('❌ Agent failed after retry', {
            sessionId,
            agentId: agent.id,
            agentName: agent.name,
            error: retryErrMsg,
          });
          emitToWorkspace(workspaceId, 'session:agent_status', {
            sessionId,
            agentId: agent.id,
            agentName: agent.name,
            status: 'error',
            currentAction: 'Could not complete analysis',
            errorMessage: retryErrMsg,
            retryAttempt: 2,
          });
        }
      }
      // (4) Next agent starts on next loop iteration
      agentIndex++;
    }

    // If ALL agents failed, emit a single error card
    if (specialistOutputs.length === 0) {
      await SessionService.saveAgentCard(
        sessionId, userId, null, 'System', 'system',
        workspaceId, 'generic_result', null,
        "Agents couldn't complete the analysis. Please try again."
      );
      return;
    }

    // Emit partial results if some agents succeeded and others failed
    const completedAgents = specialistOutputs.map(o => o.agentName);
    const failedAgentNames = agents
      .filter(a => !completedAgents.includes(a.name))
      .map(a => ({ name: a.name, error: 'Failed to produce deliverables' }));

    if (failedAgentNames.length > 0 && completedAgents.length > 0) {
      emitToWorkspace(workspaceId, 'session:partial_results', {
        sessionId,
        completedAgents: [...new Set(completedAgents)],
        failedAgents: failedAgentNames,
        synthesisAvailable: specialistOutputs.length >= 2,
      });
    }

    // Generate PM synthesis after all specialists (skip for single-agent workspaces)
    const SYNTHESIS_INTENTS = new Set(['broad_exploration']);
    if (agents.length > 1 && specialistOutputs.length > 0 && (!dispatchPlan?.intent || SYNTHESIS_INTENTS.has(dispatchPlan.intent))) {
      emitToWorkspace(workspaceId, 'session:agent_status', {
        sessionId,
        agentId: 'synthesis',
        agentName: 'Validation',
        status: 'active',
        currentAction: 'Scoring product viability…',
      });

      try {
        await SessionService.generateSynthesis(sessionId, userId, workspaceId, session, specialistOutputs);
      } catch (err) {
        logger.error('❌ Synthesis failed', {
          sessionId,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      emitToWorkspace(workspaceId, 'session:agent_status', {
        sessionId,
        agentId: 'synthesis',
        agentName: 'Validation',
        status: 'complete',
        currentAction: null,
      });
    }

    // ── Wireframe expansion post-processing ──
    // If only 0-1 wireframes were produced, generate additional screens
    // 065 fix: removed broad_exploration — research questions should NOT auto-generate wireframes
    const wireframeOutputs = specialistOutputs.filter(o => o.cardType === 'wireframe');
    const WIREFRAME_INTENTS = new Set(['product_design']);
    // 066 fix: allow expansion for explicit product_design intent even when narrowScope=true
    const isExplicitDesignRequest = dispatchPlan?.intent === 'product_design';
    // 070 fix: expand when agent produced < 3 wireframes (was === 0)
    const shouldExpandWireframes = wireframeOutputs.length < 3 && isInitialChain && WIREFRAME_INTENTS.has(dispatchPlan?.intent) && (!dto.narrowScope || isExplicitDesignRequest);
    if (shouldExpandWireframes) {
      try {
        const existingPageNames = wireframeOutputs.map(o => o.cardData?.pageName || 'Unknown').join(', ');

        // 070 fix: AI-driven screen name extraction from user message
        let targetScreenNames: string[] = [];
        try {
          const screenExtractResponse = await UnifiedAIService.complete({
            taskTitle: 'Extract wireframe screen names',
            taskDescription: 'Extract specific screen/page names from user message for wireframe generation',
            systemPrompt: 'Extract screen names. Return ONLY a JSON array of strings.',
            userPrompt: `The user wants wireframes. Extract the specific screen/page names they mention.\nUser message: "${dto.content}"\n\nIf they name specific screens (e.g., "menu, cart, checkout"), return those names.\nIf they don't name specific screens, return: ["Home", "Dashboard", "Detail View", "Settings"]\n\nReturn ONLY a JSON array of strings. Example: ["Menu Browsing", "Shopping Cart", "Checkout"]`,
            forceModel: 'gemini-flash',
            temperature: 0.1,
            jsonMode: true,
            maxTokens: 200,
          });
          const parsed = JSON.parse(screenExtractResponse.content || '[]');
          if (Array.isArray(parsed)) {
            // Filter out screens already produced by the agent
            const existingLower = new Set(existingPageNames.toLowerCase().split(', ').filter(Boolean));
            targetScreenNames = parsed.filter((name: string) =>
              typeof name === 'string' && !existingLower.has(name.toLowerCase().trim())
            );
          }
          logger.info('🎨 Smart screen extraction', { sessionId, extracted: targetScreenNames, existing: existingPageNames });
        } catch (extractErr) {
          logger.warn('Screen name extraction failed, using defaults', { sessionId });
        }

        logger.info('🖼️ Wireframe expansion: generating additional screens', {
          sessionId,
          existingWireframes: wireframeOutputs.length,
          existingPages: existingPageNames,
          targetScreens: targetScreenNames,
        });

        emitToWorkspace(workspaceId, 'session:agent_status', {
          sessionId,
          agentId: 'wireframe-expansion',
          agentName: 'Wireframe Designer',
          status: 'active',
          currentAction: `Designing ${targetScreenNames.length || 3} screens…`,
        });

        await SessionService.expandWireframes(
          sessionId, userId, workspaceId, session, dto.content, existingPageNames, dispatchPlan?.platformType ?? 'cross_platform',
          targetScreenNames.length > 0 ? targetScreenNames : undefined
        );

        emitToWorkspace(workspaceId, 'session:agent_status', {
          sessionId,
          agentId: 'wireframe-expansion',
          agentName: 'Wireframe Designer',
          status: 'complete',
          currentAction: null,
        });
      } catch (err) {
        logger.error('❌ Wireframe expansion failed', {
          sessionId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // ── Log session deliverable summary (034-orchestration) ──
    const deliverySummary = deliverableOrchestrator.getSessionSummary(sessionId);
    if (deliverySummary.totalAssigned > 0) {
      logger.info('📋 Session deliverable summary', {
        sessionId,
        totalAssigned: deliverySummary.totalAssigned,
        totalProduced: deliverySummary.totalProduced,
        totalSkipped: deliverySummary.totalSkipped,
        totalRetried: deliverySummary.totalRetried,
        completionRate: `${(deliverySummary.completionRate * 100).toFixed(0)}%`,
      });
      deliverableOrchestrator.clearSession(sessionId);
    }

    // Generate proactive follow-up suggestions (046-proactive-suggestions)
    await SessionService.generateSuggestions(sessionId, workspaceId, specialistOutputs, userMessage.content)
      .catch(err => logger.warn('Suggestion generation failed', { sessionId, error: err?.message }));

    // Emit chain_complete so frontend can definitively stop loading.
    // This handles the race condition where session:agent_queue was missed
    // and advanceAgent can't reliably determine completion.
    emitToWorkspace(workspaceId, 'session:chain_complete', { sessionId });

    // Broadcast to admin monitor — agent(s) responded
    try {
      const userRec = await AppDataSource.getRepository(require('../models/User').User).findOne({
        where: { id: userId },
        select: ['email'],
      });
      const agentNames = [...new Set(specialistOutputs.map(o => o.agentName))].join(', ');
      broadcastAdminChatActivity({
        type: 'agent:responded',
        sessionId,
        sessionTitle: session.name,
        userId,
        userEmail: userRec?.email ?? '',
        agentName: agentNames || 'Agent',
        timestamp: new Date().toISOString(),
      });

      // Also broadcast deliverable:produced for any cards that produced a deliverable
      const deliverableOutputs = specialistOutputs.filter(o => o.cardType && o.cardType !== 'generic_result');
      for (const out of deliverableOutputs) {
        broadcastAdminChatActivity({
          type: 'deliverable:produced',
          sessionId,
          sessionTitle: session.name,
          userId,
          userEmail: userRec?.email ?? '',
          agentName: out.agentName,
          deliverableType: out.cardType,
          timestamp: new Date().toISOString(),
        });
      }
    } catch { /* non-critical */ }
  }

  /**
   * Post-processing: expand wireframes when only 0-1 were produced.
   * Makes a dedicated AI call to generate 3-4 additional screen wireframes.
   */
  private static async expandWireframes(
    sessionId: string,
    userId: string,
    workspaceId: string,
    session: Project,
    userPrompt: string,
    existingPageNames: string,
    platformType: PlatformType = 'cross_platform',
    targetScreenNames?: string[], // 070 fix: specific screen names from AI extraction
  ): Promise<void> {
    const screensNeeded = targetScreenNames?.length || (existingPageNames ? 3 : 4);
    const avoidSection = existingPageNames
      ? `\nScreens ALREADY created (do NOT duplicate): ${existingPageNames}\n`
      : '';

    // 070 fix: if specific screen names provided, instruct AI to generate THOSE screens
    const targetScreenSection = targetScreenNames?.length
      ? `\nGENERATE THESE SPECIFIC SCREENS: ${targetScreenNames.join(', ')}\nEach screen name MUST be used as the pageName.\n`
      : '';

    const deviceInstructions = getWireframeDeviceInstructions(platformType);

    const wireframePrompt = `You are a wireframe designer. The user wants to build: "${userPrompt}"

${avoidSection}${targetScreenSection}
Generate EXACTLY ${screensNeeded} wireframe screens as a JSON array. Each wireframe must be a DIFFERENT screen of the product.

RESPOND WITH ONLY THIS JSON (no markdown, no code fences):
{
  "deliverables": [
    {
      "cardType": "wireframe",
      "content": "Brief description of this screen's purpose",
      "cardData": {
        "pageName": "Screen Name",
        "deviceType": "mobile",
        "components": [
          {"type": "header", "label": "App Header"},
          {"type": "search", "label": "Search Bar"},
          {"type": "card-grid", "label": "Content Grid"},
          {"type": "navigation", "label": "Bottom Navigation"}
        ],
        "annotations": ["Design note 1", "Design note 2"],
        "layoutDescription": "single-column"
      }
    }
  ]
}

RULES:
- Each screen MUST have a unique pageName
- Components MUST be objects with "type" and "label" fields
- Valid types: header, navigation, search, card, card-grid, list, form, button, image, chart, hero, footer, tabs, sidebar, map, video, avatar, toggle, badge, progress, generic
- Each screen MUST contain MINIMUM 6-10 components. Component labels MUST be specific to the project context (e.g., 'Producer Categories' not 'Card Grid', 'Recipe Search' not 'Search Bar'). Include: navigation, search/filter, content sections, CTAs, status indicators, and contextual elements relevant to the specific product being designed.
- layoutDescription MUST be one of: "single-column", "two-column", "sidebar-left", "sidebar-right", "stacked"
- Pick the most important screens for the product's MVP
- Ensure all JSON string values are properly escaped

${deviceInstructions}`;

    const response = await UnifiedAIService.complete({
      taskTitle: 'Wireframe Expansion',
      taskDescription: `Generate ${screensNeeded} additional wireframe screens`,
      userPrompt: wireframePrompt,
      systemPrompt: 'You are a wireframe specialist. Return ONLY valid JSON. No markdown fences.',
      forceModel: 'gemini-flash',
      priority: 'quality',
      temperature: 0.4,
      jsonMode: true,
      maxTokens: 3000,
    });

    // Parse response
    let parsed: any;
    try {
      let content = response.content.trim();
      if (content.startsWith('```')) {
        content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
      }
      parsed = JSON.parse(content);
    } catch (err) {
      logger.warn('Wireframe expansion JSON parse failed', { sessionId, error: String(err) });
      return;
    }

    const deliverables = parsed?.deliverables ?? parsed?.screens ?? [];
    if (!Array.isArray(deliverables) || deliverables.length === 0) {
      logger.warn('Wireframe expansion returned no deliverables', { sessionId });
      return;
    }

    // Find the designer agent to attribute wireframes to
    const agentRepo = AppDataSource.getRepository(Agent);
    const allAgents = await agentRepo.find({ where: { workspace: { id: workspaceId } } });
    const designerAgent = allAgents.find(a => {
      const role = normalizeRole(a.role);
      return role === 'wireframe_designer' || role === 'product_designer' || role === 'ux_designer' || role === 'ui_designer' || role === 'ux_ui_designer';
    });

    const groupId = randomUUID();
    let sequence = 1;

    for (const wf of deliverables) {
      if (wf.cardType !== 'wireframe' && wf.cardData?.pageName === undefined) continue;

      // Normalize the wireframe data through the validation pipeline
      let cardData = wf.cardData ?? wf;
      const pipelineResult = ValidationPipeline.validate('wireframe', cardData);
      if (!pipelineResult.accepted || !pipelineResult.cardData) continue;
      cardData = pipelineResult.cardData;

      // Skip wireframe screens with too few components (min 5 for quality)
      const components = (cardData as Record<string, any>).components;
      const MIN_WIREFRAME_COMPONENTS = 5;
      if (!Array.isArray(components) || components.length < MIN_WIREFRAME_COMPONENTS) {
        logger.warn('🧹 Skipping thin wireframe screen', {
          sessionId,
          pageName: (cardData as Record<string, any>).pageName || 'Unknown',
          componentCount: Array.isArray(components) ? components.length : 0,
          minRequired: MIN_WIREFRAME_COMPONENTS,
        });
        continue;
      }

      const saved = await SessionService.saveAgentCard(
        sessionId,
        userId,
        designerAgent?.id ?? null,
        designerAgent?.name ?? 'Wireframe Designer',
        designerAgent?.role ?? 'wireframe_designer',
        workspaceId,
        'wireframe' as CardType,
        cardData,
        wf.content || `Wireframe: ${cardData.pageName || 'Screen'}`,
        groupId,
        sequence,
      );

      emitToWorkspace(workspaceId, 'session:card_ready', {
        sessionId,
        messageId: saved.id,
        agentId: designerAgent?.id ?? null,
        agentName: designerAgent?.name ?? 'Wireframe Designer',
        agentRole: formatRoleLabel(designerAgent?.role ?? 'wireframe_designer'),
        cardType: 'wireframe',
        cardData,
        content: wf.content || `Wireframe: ${cardData.pageName || 'Screen'}`,
        status: 'complete',
        deliverableGroupId: groupId,
        deliverableSequence: sequence,
      });

      sequence++;
    }

    logger.info('🖼️ Wireframe expansion complete', {
      sessionId,
      screensGenerated: sequence - 1,
      groupId,
    });
  }

  /**
   * Generate Product Validation Scorecard after all specialists complete.
   */
  private static async generateSynthesis(
    sessionId: string,
    userId: string,
    workspaceId: string,
    session: Project,
    specialistOutputs: Array<{ agentName: string; agentRole: string; content: string; cardData: any; cardType?: string; messageId?: string }>
  ): Promise<void> {
    // ── Data completeness pre-check (US6) ──
    // Compute which key data categories are present before calling AI for synthesis.
    // This prevents AI from returning "high" confidence when critical data is absent.
    const allCardTypes = specialistOutputs.map(o => o.cardType ?? '');
    const allCardData = specialistOutputs.map(o => o.cardData ?? {});

    const hasMarketSize = allCardTypes.some(ct => ct === 'market_data') ||
      allCardData.some(d => d.metrics && Array.isArray(d.metrics) && d.metrics.length > 0);
    const hasCompetitors = allCardTypes.some(ct => ct === 'competitor_landscape') ||
      allCardData.some(d => Array.isArray(d.competitors) && d.competitors.length > 0);
    const hasPersonas = allCardTypes.some(ct => ct === 'persona_profile') ||
      allCardData.some(d => Array.isArray(d.personas) && d.personas.length > 0);
    const hasMonetization = allCardTypes.some(ct => ct === 'monetization_analysis') ||
      allCardData.some(d => d.revenueModel || d.pricingTiers);

    const dataCompleteness = { hasMarketSize, hasCompetitors, hasPersonas, hasMonetization };
    const missingCategories = [
      !hasMarketSize && 'Market size data',
      !hasCompetitors && 'Competitor analysis',
      !hasPersonas && 'User personas',
      !hasMonetization && 'Monetization model',
    ].filter(Boolean) as string[];
    const missingCount = missingCategories.length;
    const confidenceBasis = `Based on: ${[hasMarketSize && 'market size ✓', hasCompetitors && 'competitors ✓', hasPersonas && 'personas ✓', hasMonetization && 'monetization ✓'].filter(Boolean).join(', ')}${missingCount > 0 ? ` | Missing: ${missingCategories.join(', ')}` : ''}`;

    const dataCompletenessInstruction = missingCount >= 2
      ? `DATA COMPLETENESS CHECK — CONFIDENCE GATE: ${missingCount} key data categories are missing (${missingCategories.join(', ')}). RULE: When 2 or more categories are missing, the confidence field MUST be "medium" or "low". Do NOT return "high" confidence with this many gaps.`
      : missingCount === 1
      ? `DATA COMPLETENESS CHECK: 1 data category is missing (${missingCategories[0]}). Reflect this in your confidence rating — "high" requires all 4 categories to be present.`
      : `DATA COMPLETENESS CHECK: All 4 key data categories are present. Confidence rating may be "high" if the evidence quality supports it.`;

    // Calculate data quality completeness hint for the synthesis prompt
    const specialistsWithData = specialistOutputs.filter(o => o.cardData && Object.keys(o.cardData).length > 2).length;
    const totalSpecialists = specialistOutputs.length;
    const completenessHint = totalSpecialists > 0 ? Math.round((specialistsWithData / totalSpecialists) * 100) : 0;

    // Build findings summary with priority truncation if context too large
    let findingsSummary = specialistOutputs
      .map((o) => {
        const roleLabel = formatRoleLabel(o.agentRole ?? 'advisor');
        const dataStr = o.cardData ? JSON.stringify(o.cardData).slice(0, 2000) : '';
        return `${o.agentName} (${roleLabel}): ${o.content}${dataStr ? `\nData: ${dataStr}` : ''}`;
      })
      .join('\n\n');

    // If total context exceeds 8000 chars, prioritize PM and Designer data
    if (findingsSummary.length > 8000) {
      findingsSummary = specialistOutputs
        .map((o) => {
          const roleLabel = formatRoleLabel(o.agentRole ?? 'advisor');
          const isPriority = /product.manager|designer|ux/i.test(o.agentRole ?? '');
          const sliceLen = isPriority ? 2000 : 1000;
          const dataStr = o.cardData ? JSON.stringify(o.cardData).slice(0, sliceLen) : '';
          return `${o.agentName} (${roleLabel}): ${o.content}${dataStr ? `\nData: ${dataStr}` : ''}`;
        })
        .join('\n\n');
    }

    const aiResponse = await UnifiedAIService.complete({
      taskTitle: `Validation: ${session.name}`,
      taskDescription: 'Product validation scorecard from specialist findings',
      workspaceId,
      agentRole: 'product_manager',
      agentSeniority: 'senior',
      systemPrompt: `You are a Product Validation Analyst. Synthesize specialist findings into a concise Product Validation Scorecard. Be data-dense and brief — founders scan, not read.

CRITICAL: NEVER refer to the platform "Emotix" as the user's project. The user's project is "${session.aiContext ?? session.name}". If analytics data mentions "Emotix", that is the platform name — ignore it as a project name.

Given the specialist results below, produce a JSON response with this structure:
{
  "content": "ONE sentence bottom-line verdict. Be direct — Proceed, Pivot, or Investigate.",
  "keyFinding": "The single most critical insight: name competitors and numbers. 1 sentence max.",
  "cardData": {
    "overallScore": <COMPUTE — see scoring rules>,
    "overallVerdict": "<DERIVE from overallScore — see thresholds>",
    "dimensions": [
      {"name": "Market Opportunity", "score": <0-100>, "status": "<green|yellow|red>", "rationale": "1-2 sentences citing specific data", "recommendation": "1 sentence — concrete next step", "evidenceSources": [{"cardType": "market_data", "agentName": "Agent Name", "dataPoint": "specific data point"}]},
      {"name": "Competition Intensity", "score": <0-100>, "status": "<green|yellow|red>", "rationale": "1-2 sentences citing specific data", "recommendation": "1 sentence — concrete next step", "evidenceSources": [{"cardType": "competitor_landscape", "agentName": "Agent Name", "dataPoint": "specific data point"}]},
      {"name": "Target User Clarity", "score": <0-100>, "status": "<green|yellow|red>", "rationale": "1-2 sentences citing specific data", "recommendation": "1 sentence — concrete next step", "evidenceSources": [{"cardType": "persona_profile", "agentName": "Agent Name", "dataPoint": "specific data point"}]},
      {"name": "Technical Feasibility", "score": <0-100>, "status": "<green|yellow|red>", "rationale": "1-2 sentences citing specific data", "recommendation": "1 sentence — concrete next step", "evidenceSources": [{"cardType": "flowchart", "agentName": "Agent Name", "dataPoint": "specific data point"}]}
    ],
    "risks": [
      {"risk": "Specific risk description", "severity": "high|medium|low", "mitigation": "Concrete mitigation step"}
    ],
    "validationActions": [
      "Concrete action with measurable target",
      "Second concrete action with measurable target",
      "Third concrete action with measurable target"
    ],
    "bottomLine": "1 sentence (max 20 words) a founder can act on TODAY.",
    "keyFinding": "Same as top-level keyFinding — 1 sentence, name competitors and numbers.",
    "confidence": "<high|medium|low>",
    "actionItems": [
      {"action": "1 line max, 15 words — specific concrete action", "priority": "high", "relatedAgent": "Agent Name"},
      {"action": "1 line max, 15 words — second concrete action", "priority": "medium", "relatedAgent": "Agent Name"},
      {"action": "1 line max, 15 words — third concrete action", "priority": "low", "relatedAgent": "Agent Name"}
    ],
    "dataQuality": {
      "completeness": <0-100 based on actual data coverage>,
      "gaps": ["List actual missing data points"]
    }
  }
}

CRITICAL SCORING RULES — READ CAREFULLY:
- DO NOT default to scores around 70. Compute each dimension independently from the evidence.
- A score of 90+ means exceptional evidence (huge market, no competitors, clear users, proven tech).
- A score of 50-69 means mixed signals (moderate market, some competitors, unclear users).
- A score of 20-39 means weak evidence (small market, dominant competitors, vague users).
- A score below 20 means almost no supporting evidence found.
- overallScore = average of the 4 dimension scores. Calculate it — do NOT guess.
- Dimension status: "green" (70+), "yellow" (40-69), "red" (0-39).
- overallVerdict: "Proceed" (70+), "Investigate" (40-69), "Pivot" (0-39).

SCORING EXAMPLES for calibration:
- "Uber for dog walking in NYC" → Market Opportunity: 45 (niche), Competition: 30 (Wag, Rover dominate), User Clarity: 75 (clear persona), Tech Feasibility: 85 (standard app) → Overall: 59 → Investigate
- "AI code review for Fortune 500" → Market Opportunity: 88 ($4.2B market), Competition: 60 (GitHub Copilot, Snyk exist but different focus), User Clarity: 70 (enterprise devs), Tech Feasibility: 55 (complex LLM integration) → Overall: 68 → Investigate
- "Social network for left-handed people" → Market Opportunity: 15 (tiny niche), Competition: 80 (no direct competitor), User Clarity: 30 (why would they need this?), Tech Feasibility: 90 (standard social app) → Overall: 54 → Investigate
- "B2B invoice automation for SMBs" → Market Opportunity: 82 ($12B market), Competition: 35 (QuickBooks, FreshBooks dominate), User Clarity: 88 (clear pain point), Tech Feasibility: 75 (OCR + integrations) → Overall: 70 → Proceed

NOTICE: The examples above range from 54 to 70. Your score should reflect the ACTUAL evidence quality. Bad ideas should score low. Great ideas with data should score high. Be honest, not optimistic.

CONCISENESS RULES:
- overallVerdict: 1 word only — "Proceed", "Investigate", or "Pivot"
- bottomLine: 1 sentence, max 20 words
- actionItems: 3 priority bullets, 1 line each, max 15 words per action
- dimension rationale: 1-2 sentences max citing specific specialist data
- dimension recommendation: 1 sentence max with concrete next step

EVIDENCE SOURCES RULES:
- Each dimension MUST include an "evidenceSources" array with at least 1 entry referencing specific specialist findings.
- Format: {"cardType": "competitor_landscape", "agentName": "Emir (PM)", "dataPoint": "BetterMe: $19.99/mo, 10M+ downloads"}
- If no specialist provided data for a dimension, use: {"cardType": "none", "agentName": "N/A", "dataPoint": "No supporting data found"}

DATA QUALITY RULES:
- Each dimension's rationale MUST cite specific findings: reference competitor names, persona names, data points.
  BAD: "Strong market opportunity with growing demand."
  GOOD: "15% CAGR growth. FreshBooks (30M users) and Harvest lack freelancer project tracking."
- Risks MUST be specific. "Strong competition" is BAD. "Notion and Coda have 10x feature set in PM" is GOOD.
- Validation actions MUST be concrete with measurable targets. "Do more research" is BAD. "Interview 10 freelancers invoicing >$5K/month" is GOOD.
- dataQuality.completeness: 0-100 based on specialist data coverage.
- keyFinding: Single most important discovery. Name competitors, market sizes, segments. 1 sentence.
- actionItems: Exactly 3 prioritized actions. Each must have a related specialist agent name.
- confidence: "high" if 3+ specialists provided rich data, "medium" if 2, "low" if 1 or less.
- Ensure all string values are properly JSON-escaped.
- Return valid JSON only.

${dataCompletenessInstruction}`,
      userPrompt: `Specialist findings for "${session.aiContext ?? session.name}":\n\nSpecialist data completeness: ${completenessHint}% (${specialistsWithData}/${totalSpecialists} specialists provided rich data). Reflect this in your dataQuality.completeness score.\n\nData categories present: Market size=${hasMarketSize}, Competitors=${hasCompetitors}, Personas=${hasPersonas}, Monetization=${hasMonetization}. Missing: ${missingCategories.join(', ') || 'none'}.\n\n${findingsSummary}`,
      priority: 'quality',
      temperature: 0.3,
      jsonMode: true,
      maxTokens: 2000,
    });

    let content = 'Product validation analysis complete.';
    let cardData: any = null;
    let cardType: CardType = 'product_validation' as CardType;

    try {
      const parsed = JSON.parse(aiResponse.content ?? '{}');
      content = parsed.content ?? content;

      // Validate scorecard structure
      const cd = parsed.cardData;
      if (cd && typeof cd.overallScore === 'number' && Array.isArray(cd.dimensions) && cd.dimensions.length >= 1) {
        // Clamp score to 0-100
        cd.overallScore = Math.max(0, Math.min(100, cd.overallScore));
        // Ensure verdict matches score
        if (!cd.overallVerdict) {
          cd.overallVerdict = cd.overallScore >= 70 ? 'Proceed' : cd.overallScore >= 40 ? 'Investigate' : 'Pivot';
        }
        // Enforce confidence cap based on data completeness gate (US6)
        if (missingCount >= 2 && cd.confidence === 'high') {
          cd.confidence = 'medium';
          logger.info('🔒 Confidence downgraded: too many missing data categories', { missingCategories });
        }

        // Validate evidenceSources in dimensions
        let allHaveEvidence = true;
        if (Array.isArray(cd.dimensions)) {
          for (const dim of cd.dimensions) {
            if (!Array.isArray(dim.evidenceSources) || dim.evidenceSources.length === 0) {
              allHaveEvidence = false;
              dim.evidenceSources = [{ cardType: 'none', agentName: 'N/A', dataPoint: 'No supporting data found' }];
            }
          }
        }
        const evidenceQuality: 'strong' | 'moderate' | 'weak' = allHaveEvidence ? 'strong' : 'weak';

        cardData = {
          ...cd,
          type: 'product_validation',
          agentName: 'Validation',
          agentRole: formatRoleLabel('product_manager'),
          generatedAt: new Date().toISOString(),
          editable: false,
          exportable: true,
          evidenceQuality,
          dataCompleteness: { ...dataCompleteness, missingCategories },
          confidenceBasis,
        };

        // Build cardReferences from specialist outputs (T018)
        // FR-005: Include card title/pageName in referenceLabel for deduplication
        const rawRefs = specialistOutputs
          .filter(o => o.messageId)
          .map(o => {
            // Use short name (first word only) + card type for concise labels
            const shortName = (o.agentName ?? 'Agent').split(/\s*[\(\[]/)[0].trim();
            const cardTypeLabel = (o.cardType ?? 'result').replace(/_/g, ' ');
            const cardTitle = o.cardData?.title || o.cardData?.pageName || o.cardData?.name || null;
            const referenceLabel = cardTitle
              ? `${shortName}'s ${cardTypeLabel}: ${cardTitle}`
              : `${shortName}'s ${cardTypeLabel}`;
            return {
              agentName: o.agentName,
              agentRole: o.agentRole,
              cardType: o.cardType ?? 'generic_result',
              messageId: o.messageId!,
              referenceLabel,
            };
          });
        // Deduplicate: if any labels are still identical, append index
        const labelCounts: Record<string, number> = {};
        for (const ref of rawRefs) {
          labelCounts[ref.referenceLabel] = (labelCounts[ref.referenceLabel] || 0) + 1;
        }
        const labelSeen: Record<string, number> = {};
        cardData.cardReferences = rawRefs.map(ref => {
          if (labelCounts[ref.referenceLabel] > 1) {
            labelSeen[ref.referenceLabel] = (labelSeen[ref.referenceLabel] || 0) + 1;
            return { ...ref, referenceLabel: `${ref.referenceLabel} (${labelSeen[ref.referenceLabel]})` };
          }
          return ref;
        });
      } else {
        // AI returned invalid structure — fall back to pm_synthesis
        logger.warn('⚠️ Validation scorecard parsing failed, falling back to pm_synthesis', { sessionId });
        cardType = 'pm_synthesis' as CardType;
        cardData = {
          ...cd,
          type: 'pm_synthesis',
          agentName: 'Summary',
          agentRole: formatRoleLabel('product_manager'),
          generatedAt: new Date().toISOString(),
          editable: false,
          exportable: true,
        };
      }
    } catch {
      // JSON parse failed — fall back to pm_synthesis with raw content
      cardType = 'pm_synthesis' as CardType;
      cardData = {
        type: 'pm_synthesis',
        summary: content,
        keyActions: [],
        specialistHighlights: specialistOutputs.map((o) => ({
          agent: o.agentName,
          highlight: o.content,
        })),
        agentName: 'Summary',
        agentRole: formatRoleLabel('product_manager'),
        generatedAt: new Date().toISOString(),
        editable: false,
        exportable: true,
      };
    }

    await SessionService.saveAgentCard(
      sessionId, userId, null, 'Validation', 'product_manager',
      workspaceId, cardType, cardData, content
    );
  }

  // ── Tool Helpers ──────────────────────────────────────────────────────────

  /**
   * Get tool definitions for an agent's role in OpenAI function-calling format.
   */
  private static getToolDefinitionsForRole(role: string, toolOverride?: string[], assignedCardTypes?: string[]): Array<{ type: 'function'; function: { name: string; description: string; parameters: any } }> {
    const config = ROLE_CHAT_TOOLS[normalizeRole(role)] ?? DEFAULT_CHAT_TOOLS;
    // Priority: toolOverride (from dispatch plan) > card-type-derived tools > full role tools
    let toolNames: string[];
    if (toolOverride) {
      toolNames = toolOverride;
    } else if (assignedCardTypes && assignedCardTypes.length > 0) {
      const tools = new Set<string>(['web_search']);
      for (const ct of assignedCardTypes) {
        const ctTools = CARD_TYPE_TOOL_MAP[ct];
        if (ctTools) ctTools.forEach(t => tools.add(t));
      }
      // 067 fix: ensure web_search is first tool for market_data (Gemini calls tools in definition order)
      const toolArr = Array.from(tools);
      toolNames = assignedCardTypes.includes('market_data')
        ? ['web_search', ...toolArr.filter(t => t !== 'web_search')]
        : toolArr;
    } else {
      toolNames = config.tools;
    }
    const toolDefs: Array<{ type: 'function'; function: { name: string; description: string; parameters: any } }> = [];

    for (const toolName of toolNames) {
      const tool = ResearchToolRegistry.getToolByName(toolName);
      if (tool) {
        toolDefs.push({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters ?? { type: 'object', properties: {} },
          },
        });
      }
    }

    return toolDefs;
  }

  /**
   * Build available card type schemas for multi-deliverable mode.
   * Maps role tools to the card types they can produce, excluding the primary type.
   */
  private static getAvailableCardSchemasForRole(role: string, primaryCardType: CardType, assignedCardTypes?: string[]): string {
    const config = ROLE_CHAT_TOOLS[normalizeRole(role)] ?? DEFAULT_CHAT_TOOLS;
    const additionalTypes = new Set<CardType>();

    if (assignedCardTypes && assignedCardTypes.length > 0) {
      // Use dynamically assigned card types from deliverable plan
      for (const ct of assignedCardTypes) {
        if (ct !== primaryCardType) {
          additionalTypes.add(ct as CardType);
        }
      }
    } else {
      // Fall back to static role config
      for (const ct of config.secondaryCardTypes) {
        if (ct !== primaryCardType) {
          additionalTypes.add(ct);
        }
      }
      for (const toolName of config.tools) {
        const cardType = TOOL_TO_CARD_TYPE[toolName];
        if (cardType && cardType !== primaryCardType) {
          additionalTypes.add(cardType);
        }
      }
    }

    if (additionalTypes.size === 0) return '';

    const sections = Array.from(additionalTypes).map((ct) => {
      const schema = CARD_DATA_SCHEMAS[ct];
      return schema ? `Card type "${ct}":\n${schema}` : null;
    }).filter(Boolean);

    return sections.length > 0
      ? `ADDITIONAL card types you SHOULD use (pick ${Math.max(1, (config.minDeliverables || 2) - 1)} of these):\n${sections.join('\n\n')}`
      : '';
  }

  /**
   * Determine if tools should be used for this message.
   */
  private static shouldUseTools(
    message: string,
    conversationHistory: UserAgentChat[],
    isMultiAgentChain = false
  ): { shouldUse: boolean; reason: string } {
    const words = message.trim().split(/\s+/);
    const wordCount = words.length;
    const lowerMessage = message.toLowerCase();
    const priorAgentMessages = conversationHistory.filter((m) => m.senderType === 'agent');

    // In multi-agent chains, all agents should evaluate the original user message for tool intent.
    // Skip conversational heuristics that would incorrectly classify agents 2-N as "follow-ups"
    // because they see prior agents' saved responses in the conversation history.
    if (isMultiAgentChain) {
      // Still skip tools for genuinely conversational messages (e.g., "thanks", "ok")
      for (const pattern of CONVERSATIONAL_PATTERNS) {
        if (pattern.test(message)) {
          return { shouldUse: false, reason: `Conversational pattern matched: ${pattern}` };
        }
      }
      return { shouldUse: true, reason: 'Multi-agent chain — all agents evaluate original message' };
    }

    // Check conversational patterns first (skip tools)
    for (const pattern of CONVERSATIONAL_PATTERNS) {
      if (pattern.test(message)) {
        return { shouldUse: false, reason: `Conversational pattern matched: ${pattern}` };
      }
    }

    // Short message with existing context → conversational
    if (wordCount < 10 && priorAgentMessages.length > 0) {
      return { shouldUse: false, reason: 'Short follow-up message with existing context' };
    }

    // First message in session → always use tools
    if (priorAgentMessages.length === 0) {
      return { shouldUse: true, reason: 'First message in session' };
    }

    // Check for research keywords (lowered threshold from 15 to 5 words)
    const keywordMatches = RESEARCH_KEYWORDS.filter((kw) => lowerMessage.includes(kw));
    if (keywordMatches.length >= 2 && wordCount > 5) {
      return { shouldUse: true, reason: `Research keywords found: ${keywordMatches.join(', ')}` };
    }

    // Long message with substance → likely a new topic
    if (wordCount > 25) {
      return { shouldUse: true, reason: 'Long substantive message — likely new topic' };
    }

    // Default: no tools for ambiguous cases
    return { shouldUse: false, reason: 'No strong signal for tool usage' };
  }

  /**
   * Human-readable progress messages for tool execution.
   */
  private static getToolProgressMessage(toolName: string): string {
    const messages: Record<string, string> = {
      web_search: 'Searching the web…',
      research_competitors: 'Researching your competitors…',
      smart_competitor_research: 'Researching your competitors…',
      analyze_competitors: 'Analyzing the competitive landscape…',
      analyze_competitor: 'Analyzing competitor data…',
      predict_industry_trends: 'Researching market trends…',
      create_persona: 'Building user personas…',
      create_journey_map: 'Mapping the user journey…',
      create_user_flow: 'Designing user flow…',
      conduct_ai_interview: 'Conducting user interview…',
      create_comparison_matrix: 'Comparing products side by side…',
      create_swot_analysis: 'Running SWOT analysis…',
      visualize_data: 'Visualizing data…',
      create_wireframe: 'Designing wireframes…',
      create_flowchart: 'Designing system architecture…',
      create_erd: 'Designing data model…',
      create_business_model_canvas: 'Building business model…',
      validate_product: 'Validating product concept…',
      generic_analysis: 'Analyzing data…',
    };
    return messages[toolName] ?? 'Processing…';
  }

  // ── Core Message Processing ─────────────────────────────────────────────

  /**
   * Process message with AI — optionally with tool calls — and emit result card.
   */
  private static async processMessage(
    session: Project,
    userMessage: UserAgentChat,
    agent: Agent | null,
    workspaceId: string,
    userId: string,
    dto: SendMessageDto,
    isMultiAgentChain = false,
    isInitialChain = false,
    contextBundleText = '',
    contextBundle: AgentContextBundle | null = null,
    toolOverride?: string[],
    deliverableConfig?: AgentDeliverableConfig,
    platformType: PlatformType = 'cross_platform',
    productProfile?: ProductProfile | null,
  ): Promise<{ content: string; cardType: CardType; cardData: CardData | null; deliverables?: any[] }> {
    const sessionId = session.id;
    const agentRole = agent?.role ?? 'advisor';
    const staticRoleConfig = ROLE_CHAT_TOOLS[normalizeRole(agentRole)] ?? DEFAULT_CHAT_TOOLS;

    // Build a resolved config: dynamic deliverable assignment overrides static role config
    const roleConfig = deliverableConfig
      ? {
          ...staticRoleConfig,
          tools: deliverableConfig.tools,
          cardType: (deliverableConfig.cardTypes[0] ?? staticRoleConfig.cardType) as CardType,
          secondaryCardTypes: deliverableConfig.cardTypes.slice(1).map(ct => ct as CardType),
          systemPromptSuffix: deliverableConfig.promptSuffix || staticRoleConfig.systemPromptSuffix,
          // Wireframe-heavy assignments should produce multiple screens
          minDeliverables: deliverableConfig.cardTypes.includes('wireframe')
            ? Math.max(deliverableConfig.cardTypes.length + 2, 3)
            : Math.max(deliverableConfig.cardTypes.length, 1),
        }
      : staticRoleConfig;
    const toolsUsed: Array<{ name: string; executionTimeMs: number; success: boolean }> = [];

    // Gather context (last 10 messages)
    const contextMessages = await chatRepo().find({
      where: { projectId: sessionId },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    const conversationContext = contextMessages
      .reverse()
      .map((m) => `${m.senderType === 'user' ? 'User' : (agent?.name ?? 'Agent')}: ${m.content}`)
      .join('\n');

    // Determine if tools should be used
    const intentResult = SessionService.shouldUseTools(dto.content, contextMessages, isMultiAgentChain);
    // Card types that REQUIRE tools to produce quality output (can't be synthesized from text alone)
    const TOOL_REQUIRED_CARD_TYPES = new Set([
      'wireframe', 'journey_map', 'flowchart', 'erd_diagram', 'architecture_diagram',
      'competitor_landscape', 'comparison_matrix', 'swot_analysis', 'business_model_canvas',
      'validation_report', 'data_chart',
      // 061 fix: cards that require real market data (prevent hallucination)
      'strategy_insight', 'gtm_strategy', 'monetization_analysis', 'market_data', 'pricing_strategy',
    ]);
    const assignedNeedsTool = deliverableConfig?.cardTypes?.some(ct => TOOL_REQUIRED_CARD_TYPES.has(ct)) ?? false;
    const useTools = intentResult.shouldUse || assignedNeedsTool;
    if (assignedNeedsTool && !intentResult.shouldUse) {
      logger.info('🔧 Forcing tool usage — assigned card type requires tools', {
        sessionId, cardTypes: deliverableConfig?.cardTypes, originalReason: intentResult.reason,
      });
    }
    logger.info('🔍 Intent classification', {
      sessionId,
      agentRole,
      shouldUseTools: useTools,
      reason: intentResult.reason,
      messagePreview: dto.content.slice(0, 80),
    });

    // Load tool definitions if tools are needed
    const toolDefs = useTools ? SessionService.getToolDefinitionsForRole(agentRole, toolOverride, deliverableConfig?.cardTypes) : [];
    // Route tool calls through Gemini Flash (cost-effective, web search uses SearXNG not OpenAI)

    // Build role-specific system prompt
    const preferredCardType = roleConfig.cardType;
    const cardDataSchema = CARD_DATA_SCHEMAS[preferredCardType] ?? CARD_DATA_SCHEMAS['strategy_insight'];

    // Multi-deliverable: enabled when:
    // 1. Multi-agent chain (initial or follow-up with >= 5 words), OR
    // 2. Single agent with multiple dynamically assigned card types
    const messageWordCount = dto.content.trim().split(/\s+/).length;
    const hasMultipleAssigned = deliverableConfig && deliverableConfig.cardTypes.length > 1;
    const enableMultiDeliverable = (isMultiAgentChain || hasMultipleAssigned) && useTools && (isInitialChain || messageWordCount >= 5);

    // Visual card types that REQUIRE tool calls to produce SVG content (029)
    const assignedVisualTypes = (deliverableConfig?.cardTypes ?? []).filter(
      ct => ct === 'flowchart' || ct === 'erd_diagram'
    );

    logger.info('📊 Multi-deliverable decision', {
      sessionId,
      agentRole,
      enableMultiDeliverable,
      isInitialChain,
      messageWordCount,
      useTools,
      isMultiAgentChain,
      minDeliverables: roleConfig.minDeliverables,
      primaryTools: roleConfig.primaryTools,
      dynamicAssignment: deliverableConfig ? {
        cardTypes: deliverableConfig.cardTypes,
        toolCount: deliverableConfig.tools.length,
      } : null,
    });

    const hasIntegrationContext = dto.jiraContext || dto.metaAdsContext;
    const toolInstruction = hasIntegrationContext
      ? `\n\nYou MUST call the integration tools listed above on your FIRST response. Do NOT produce a text response without calling a tool first. The user expects REAL data from their connected service, not generated content.`
      : `\n\nCall a tool when you need REAL data. After receiving tool results, analyze them and produce your final JSON response.\nIf you don't need a tool (e.g., you already have data from a previous tool call), respond directly with JSON.`;
    const toolSection = toolDefs.length > 0
      ? `\nAVAILABLE TOOLS:\n${toolDefs.map((t) => `- ${t.function.name}: ${t.function.description}`).join('\n')}${toolInstruction}`
      : '';

    // Build available card types with schemas for multi-deliverable mode
    const availableCardSchemas = enableMultiDeliverable
      ? SessionService.getAvailableCardSchemasForRole(agentRole, preferredCardType, deliverableConfig?.cardTypes)
      : '';

    // Inject prior research context if available (from buildAgentContextBundle)
    const contextSection = contextBundleText ? `\n${contextBundleText}\n` : '';

    // ── Context deduplication gates (034-orchestration: PromptBuilder) ──
    const deduplicationSection = PromptBuilder.buildDeduplicationSection(contextBundle, agentRole);

    // ── Stage hint injection for developer/technical roles (034-orchestration: PromptBuilder) ──
    const stageHintSection = PromptBuilder.buildStageHintSection(
      agentRole, session.aiContext ?? session.name ?? '', detectStageHint,
    );

    // ── Monetization analysis gate (034-orchestration: PromptBuilder) ──
    const monetizationSection = PromptBuilder.buildMonetizationSection(
      agentRole, session.aiContext ?? session.name ?? '', classifyProductType,
    );

    // Inject referenced session context directly into prompt
    let referencedContextSection = '';
    if (dto.referencedProjectIds && dto.referencedProjectIds.length > 0) {
      const refParts: string[] = [];
      for (const refId of dto.referencedProjectIds) {
        const refProject = await projectRepo().findOne({ where: { id: refId } });
        const refMsgs = await chatRepo().find({
          where: { projectId: refId },
          order: { timestamp: 'DESC' },
          take: 10,
        });
        if (refProject && refMsgs.length > 0) {
          const refContext = refMsgs
            .reverse()
            .map((m) => `${m.senderType === 'user' ? 'User' : 'Agent'}: ${m.content}`)
            .join('\n');
          refParts.push(`Session "${refProject.name}":\n${refContext}`);
        }
      }
      if (refParts.length > 0) {
        referencedContextSection = `\nREFERENCED SESSION CONTEXT (use this to inform your analysis):\n${refParts.join('\n\n')}\n`;
      }
    }

    // Build mandatory visual tool instruction (034-orchestration: PromptBuilder)
    const visualToolInstruction = PromptBuilder.buildVisualToolInstruction(deliverableConfig?.cardTypes ?? []);

    // Platform-aware wireframe device instruction (replaces hardcoded "mixed device types")
    const producesWireframes = roleConfig.tools?.includes('create_wireframe') ||
      (deliverableConfig?.cardTypes ?? []).includes('wireframe');
    const platformDeviceInstruction = producesWireframes
      ? `\n${getWireframeDeviceInstructions(platformType)}\n`
      : '';

    // Site structure injection for wireframe-capable agents (037-existing-project-analysis)
    const siteStructure = productProfile?.siteStructure;
    const siteStructureInstruction = (producesWireframes && siteStructure)
      ? `\n\nEXISTING SITE STRUCTURE (from ${productProfile!.url ?? productProfile!.name}):
Pages: ${siteStructure.pages.join(', ')}
Navigation: ${siteStructure.navigationItems.join(', ')}
Sections: ${siteStructure.sections.map(s => `${s.name} (${s.type})`).join(', ')}
Platform: ${siteStructure.platformType}

Generate wireframes that improve upon or redesign this existing structure. Use the actual page names and navigation items from the site. Create separate wireframe screens for the key pages identified above.\n`
      : '';

    // Product profile context section (for existing product analysis sessions)
    const targetCountryHint = productProfile?.targetCountry
      ? `\n\nTARGET MARKET: ${productProfile.targetCountry}. When searching for competitors, prioritize companies operating in or relevant to this market.`
      : '';
    const productProfileSection = productProfile
      ? `\n## YOUR CLIENT'S EXISTING PRODUCT

${ProductExtractionService.serializeProductProfile(productProfile)}

IMPORTANT: Your analysis MUST reference this specific product by name ("${productProfile.name}"). Use the actual features, pricing, and review data above — do NOT generate generic content. Compare against real competitors, reference real user feedback, and provide specific recommendations for this product.${targetCountryHint}\n`
      : '';

    // ── Evidence injection for evidence-informed deliverables (054) ──
    let evidenceContextSection = '';
    if (sessionId) {
      try {
        const { EvidenceInjectionService } = await import('./EvidenceInjectionService');
        const evidenceCtx = await EvidenceInjectionService.getEvidenceContext(sessionId);
        if (evidenceCtx.hasEvidence) {
          evidenceContextSection = '\n\n' + evidenceCtx.contextBlock;
        }
      } catch (e) {
        // Non-blocking — proceed without evidence
      }
    }

    // ── Market validation context injection (052-market-validation-engine, Phase 7) ──
    const mc = session.marketContext;
    const marketContextSection = mc?.lastValidationScore != null
      ? `\nPREVIOUS MARKET VALIDATION CONTEXT:
- Last validated: ${mc.lastValidationDate ?? 'unknown'} with score ${mc.lastValidationScore}/10${mc.demandTrend ? ` (trend: ${mc.demandTrend})` : ''}
- Known competitors: ${mc.knownCompetitors?.map((c) => c.name).join(', ') || 'none identified'}
${mc.pricingBenchmarks?.low != null && mc.pricingBenchmarks?.high != null ? `- Pricing benchmarks: $${mc.pricingBenchmarks.low}-$${mc.pricingBenchmarks.high}/mo` : ''}
- Key findings: ${mc.keyFindings?.join('; ') || 'none'}
- Total validations run: ${mc.totalValidations ?? 1}
Reference this context when answering follow-up questions about the market.\n`
      : '';

    const systemPrompt = enableMultiDeliverable
      ? `You are ${agent?.name ?? 'an AI startup advisor'}, a ${agentRole} helping a founder in a real-time chat.
Session context: ${session.aiContext ?? session.name}

CRITICAL IDENTITY RULE: You are advising the user about THEIR project/startup described in "Session context" above. NEVER refer to the platform you are running on ("Emotix") as the project. If Google Analytics data is present, it is supplementary data about the user's project — use it for insights but derive the project name from the session context, NOT from the GA property name. The user's project name should come from what they described, not from analytics metadata.

${roleConfig.systemPromptSuffix}${platformDeviceInstruction}${siteStructureInstruction}${productProfileSection}${marketContextSection}${evidenceContextSection}${(dto as any).quickContext ?? ''}
${contextSection}${deduplicationSection}${stageHintSection}${monetizationSection}${referencedContextSection}${toolSection}
${visualToolInstruction}
You MUST produce MULTIPLE deliverables from your analysis. You MUST use at least 2 different tools. Each deliverable MUST use data from a different tool or cover a different analysis facet. Minimum ${roleConfig.minDeliverables} deliverables required.

Your PRIMARY card type is "${preferredCardType}" with this schema:
${cardDataSchema}

${availableCardSchemas}

Respond with a JSON object containing a "deliverables" array:
{
  "deliverables": [
    {
      "content": "2-3 sentence summary of this finding — specific and data-driven.",
      "cardType": "${preferredCardType}",
      ${cardDataSchema}
    },
    {
      "content": "2-3 sentence summary of another distinct finding.",
      "cardType": "<one of your secondary card types>",
      "cardData": { ... matching schema for that card type ... }
    }
  ]
}

CRITICAL RULES:
- Produce ${roleConfig.minDeliverables}-${Math.max(roleConfig.minDeliverables + 2, 6)} deliverables. Each MUST have distinct content covering different aspects.
- REQUIRED CARD TYPES: You MUST produce at least one deliverable for EACH of these card types: ${deliverableConfig?.cardTypes.join(', ') ?? preferredCardType}. Do NOT skip any.${(deliverableConfig?.cardTypes ?? []).includes('wireframe') ? `
- **WIREFRAME = MULTIPLE SCREENS**: For "wireframe" card type, you MUST produce 3-5 separate wireframe deliverables, each with a DIFFERENT pageName (e.g., "Home Feed", "Recipe Detail", "User Profile", "Search", "Meal Planner"). Each wireframe is a separate item in the deliverables array. This is NOT optional — one wireframe is NOT enough for an app.` : ''}
- Each "content" = 2-3 sentences, under 150 words. Be specific — include names, numbers, and concrete details.
  BAD: "This analysis identifies key competitors in the market."
  GOOD: "Found 5 major competitors — FreshBooks leads with 30M+ users but lacks freelancer-specific project tracking. Harvest and Toggl focus on time tracking, leaving a gap in integrated invoicing."
- At least ONE deliverable MUST use your primary cardType "${preferredCardType}".
- Each deliverable needs its own "cardType" and matching "cardData" structure. Populate cardData RICHLY with specific data points.
- Put ALL structured data in "cardData", never in "content".
- Ensure all string values are properly JSON-escaped.
- Return valid JSON only.`
      : `You are ${agent?.name ?? 'an AI startup advisor'}, a ${agentRole} helping a founder in a real-time chat.
Session context: ${session.aiContext ?? session.name}

CRITICAL IDENTITY RULE: You are advising the user about THEIR project/startup described in "Session context" above. NEVER refer to the platform you are running on ("Emotix") as the project. If Google Analytics data is present, it is supplementary data about the user's project — use it for insights but derive the project name from the session context, NOT from the GA property name. The user's project name should come from what they described, not from analytics metadata.

${roleConfig.systemPromptSuffix}${platformDeviceInstruction}${siteStructureInstruction}${productProfileSection}${marketContextSection}${evidenceContextSection}${(dto as any).quickContext ?? ''}
${contextSection}${deduplicationSection}${stageHintSection}${monetizationSection}${referencedContextSection}${toolSection}

Respond with a JSON object:
{
  "content": "2-3 sentence summary of your key finding — specific and data-driven.",
  "cardType": "${preferredCardType}",
  ${cardDataSchema}
}

CRITICAL RULES:
- "content" = 2-3 sentences, under 150 words. Be specific — include names, numbers, and concrete details.
  BAD: "This analysis identifies key competitors in the market."
  GOOD: "Found 5 major competitors — FreshBooks leads with 30M+ users but lacks freelancer-specific project tracking. Harvest and Toggl focus on time tracking, leaving a gap in integrated invoicing for agencies."
- "cardType" MUST be "${preferredCardType}".
- Put ALL data in "cardData", never in "content". cardData must be richly populated with specific data.
- Ensure all string values are properly JSON-escaped.
- Return valid JSON only.`;

    try {
      let finalContent = '';
      let aiResponseRaw = '';
      const totalToolBudgetMs = 90_000; // 90s total tool budget — targets first card within 30s
      // perToolTimeoutMs is now dynamic — calculated per tool via calculateSessionToolTimeout()
      const toolBudgetStart = Date.now();
      // Track SVG content from visual tools (flowchart/ERD) — preserved across truncation
      const visualToolSVGs: Map<string, string[]> = new Map();
      // Collect tool messages at outer scope for truncation retry (US3)
      let toolMessagesForRetry: Array<{ role: string; content: string; name?: string }> = [];

      if (useTools && toolDefs.length > 0) {
        // ── Tool-Augmented Path ──────────────────────────────────────────
        const MAX_TOOL_ITERATIONS = 5;
        const MAX_TOOL_FAILURES = 2; // Cap per-tool failures to prevent retry flooding
        const toolFailureCounts = new Map<string, number>();
        let capturedValidationResult: any = null; // Captured BEFORE truncation for bypass
        const messages: Array<{ role: string; content: string; tool_calls?: any[]; tool_call_id?: string; name?: string }> = [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: conversationContext
              ? `Recent conversation:\n${conversationContext}\n\nUser: ${dto.content}`
              : dto.content,
          },
        ];

        for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
          // Check tool budget
          if (Date.now() - toolBudgetStart > totalToolBudgetMs) {
            logger.warn('⏱️ Tool budget exceeded, producing final response', { sessionId, agentRole });
            break;
          }

          // Use dynamic budget when enableMultiDeliverable is true.
          // The AI may return multi-deliverable JSON on ANY iteration (even the first,
          // when it skips tool calls entirely), so the budget ceiling must always be high enough.
          // maxTokens is a ceiling, not a commitment — tool-call iterations use fewer tokens naturally.
          const isFinalIteration = iteration === MAX_TOOL_ITERATIONS - 1;
          let iterationMaxTokens = 2000;
          if (enableMultiDeliverable) {
            const iterCardTypes = [roleConfig.cardType, ...roleConfig.secondaryCardTypes].slice(0, roleConfig.minDeliverables);
            const iterToolChars = messages.filter((m) => m.role === 'tool').reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
            const iterBudget = calculateTokenBudget({
              deliverableCount: roleConfig.minDeliverables,
              cardTypes: iterCardTypes,
              toolResultCharCount: iterToolChars,
              modelName: 'gemini-2.0-flash',
            });
            iterationMaxTokens = iterBudget.budget;
            logger.info('[TokenBudget] Calculated for tool iteration', {
              sessionId, agentRole, iteration, isFinalIteration,
              deliverableCount: roleConfig.minDeliverables,
              cardTypes: iterCardTypes,
              toolResultChars: iterToolChars,
              budget: iterBudget.budget,
              breakdown: iterBudget.breakdown,
            });
          }

          // Force function calling on the FIRST iteration when the role config
          // declares primaryTools that are present in the available tool definitions.
          // This prevents Gemini from ignoring mandatory tools (e.g., validate_market)
          // and generating hallucinated data instead of making the tool call.
          // Only applies to iteration 0 — subsequent iterations already have tool results.
          const toolDefNames = toolDefs.map((t: any) => t.function?.name ?? '');
          // Check BOTH static primaryTools AND dynamic deliverable tools
          const allPrimaryTools = [
            ...(roleConfig.primaryTools || []),
            ...(deliverableConfig?.tools || []),
          ];
          const shouldForceFunctionCalling = iteration === 0 &&
            allPrimaryTools.length > 0 &&
            allPrimaryTools.some((pt: string) => toolDefNames.includes(pt)) &&
            !hasIntegrationContext;

          const aiResponse = await UnifiedAIService.complete({
            taskTitle: `Chat: ${session.name}`,
            taskDescription: dto.content,
            workspaceId,
            agentId: agent?.id,
            agentRole,
            agentSeniority: (agent as any)?.seniorityLevel ?? 'senior',
            systemPrompt: iteration === 0 ? systemPrompt : undefined,
            userPrompt: iteration === 0
              ? (conversationContext ? `Recent conversation:\n${conversationContext}\n\nUser: ${dto.content}` : dto.content)
              : undefined,
            messages: iteration > 0 ? messages as any : undefined,
            tools: toolDefs as any,
            forceModel: toolDefs.length > 0 ? 'gemini-flash' : undefined,
            forceFunctionCalling: shouldForceFunctionCalling,
            priority: 'quality',
            temperature: 0.7,
            jsonMode: isFinalIteration, // JSON mode only on last iteration
            maxTokens: iterationMaxTokens,
          });

          // Check for tool calls in response
          if (aiResponse.toolCalls && aiResponse.toolCalls.length > 0) {
            // Add assistant message with tool calls
            messages.push({
              role: 'assistant',
              content: aiResponse.content ?? '',
              tool_calls: aiResponse.toolCalls,
            });

            // Execute each tool call
            for (const toolCall of aiResponse.toolCalls) {
              const toolName = toolCall.function?.name ?? toolCall.name ?? 'unknown';
              let toolArgs: any = {};

              try {
                toolArgs = typeof toolCall.function?.arguments === 'string'
                  ? JSON.parse(toolCall.function.arguments)
                  : toolCall.function?.arguments ?? {};
              } catch {
                logger.warn('Failed to parse tool args, using empty object', { toolName });
              }

              // Inject known competitors for comparison matrix tool (T008)
              if (toolName === 'create_comparison_matrix' && contextBundle && contextBundle.competitors.length > 0) {
                toolArgs._knownCompetitors = contextBundle.competitors.map(c => ({
                  name: c.name,
                  description: c.description,
                  strengths: c.topStrengths,
                  weaknesses: c.topWeaknesses,
                  pricing: c.pricing,
                }));
                const csRoles = ['content_strategist', 'content_writer', 'marketing_specialist'];
                const normalizedAgentRoleForTool = normalizeRole(agentRole);
                toolArgs._matrixFocus = csRoles.includes(normalizedAgentRoleForTool) ? 'positioning' : 'features';
                logger.info('🔧 Injected known competitors into comparison matrix tool', {
                  count: contextBundle.competitors.length,
                  focus: toolArgs._matrixFocus,
                  agentRole: normalizedAgentRoleForTool,
                });
              }

              // Inject product profile context into research/search tools for existing product analysis
              if (productProfile && productProfile.name) {
                const researchTools = ['research_competitors', 'analyze_competitors', 'web_search', 'smart_competitor_research'];
                if (researchTools.includes(toolName)) {
                  toolArgs._productContext = {
                    productName: productProfile.name,
                    productDomain: productProfile.domain,
                    productCategory: productProfile.category,
                    searchAnchor: `${productProfile.name}${productProfile.category ? ` (${productProfile.category})` : ''}`,
                    ...(productProfile.targetCountry && { targetCountry: productProfile.targetCountry }),
                  };
                  logger.info('🔍 Injected product context into research tool', {
                    toolName, productName: productProfile.name, sessionId,
                  });
                }
              }

              // Inject task/agent context for wireframe + UI design tools (chat pipeline has no Task entities)
              if ((toolName === 'create_wireframe' || toolName === 'create_ui_design') && agent) {
                toolArgs._injectedTask = {
                  id: '00000000-0000-0000-0000-000000000001', // sentinel → triggers test mode (skips DB save)
                  title: session.name || dto.content,
                  description: dto.content,
                  project: session, // session IS a Project entity — provides projectType, technicalContext, etc.
                };
                toolArgs._injectedAgent = agent;
                toolArgs._workflowContext = {
                  projectName: session.name,
                  taskDescription: dto.content,
                  workspaceId,
                };
                logger.info('🎨 Injected task/agent context for visual tool in chat pipeline', {
                  toolName, sessionId, agentId: agent.id, agentName: agent.name,
                });
              }

              // Emit tool progress
              if (agent) {
                emitToWorkspace(workspaceId, 'session:agent_status', {
                  sessionId,
                  agentId: agent.id,
                  agentName: agent.name,
                  status: 'active',
                  currentAction: SessionService.getToolProgressMessage(toolName),
                });
              }

              const toolStart = Date.now();
              let toolResult: any = null;
              let toolSuccess = false;

              // Check if this tool has already failed too many times this turn
              const priorFailures = toolFailureCounts.get(toolName) ?? 0;
              if (priorFailures >= MAX_TOOL_FAILURES) {
                logger.warn('🚫 Tool retry cap reached, skipping execution', {
                  toolName, sessionId, agentRole, failures: priorFailures,
                });
                toolResult = `Tool "${toolName}" has failed ${priorFailures} times this turn. Do not retry this tool. Produce your best response using the information you already have.`;
                toolsUsed.push({
                  name: toolName,
                  executionTimeMs: 0,
                  success: false,
                });
                const failedToolMsg = {
                  role: 'tool',
                  content: toolResult,
                  tool_call_id: toolCall.id ?? `call_${toolName}_${iteration}`,
                  name: toolName,
                };
                messages.push(failedToolMsg);
                toolMessagesForRetry.push({ role: 'tool', content: toolResult, name: toolName });
                continue;
              }

              try {
                // Intercept web_search: use SearXNGService directly instead of the stub
                if (toolName === 'web_search') {
                  const searchQuery = toolArgs.query || dto.content;
                  const numResults = toolArgs.numResults || toolArgs.num || 5;
                  const serperResult = await SerperService.searchForAI(searchQuery, { num: numResults }, { workspaceId, agentId: agent?.id });
                  const searchDuration = Date.now() - toolStart;
                  toolSuccess = true;
                  toolResult = serperResult;
                  logger.info('🔍 web_search executed via SearXNGService', {
                    sessionId, agentRole, query: searchQuery,
                    duration: searchDuration, resultLength: serperResult.length,
                  });
                } else {
                  const dynamicTimeout = SessionService.calculateSessionToolTimeout(toolName, toolArgs);
                  const execResult = await ToolExecutionService.executeTool(
                    toolName,
                    toolArgs,
                    {
                      timeout: dynamicTimeout,
                      validateInput: true,
                      sanitizeOutput: true,
                      taskContext: { workspaceId, agentRole, projectId: session?.id, taskId: userId },
                    }
                  );
                  toolSuccess = execResult.success;
                  toolResult = execResult.success ? execResult.data : `Tool error: ${execResult.error}`;
                  if (!execResult.success) {
                    toolFailureCounts.set(toolName, (toolFailureCounts.get(toolName) ?? 0) + 1);
                  }
                }

                // 🎨 Preserve SVG from visual tools before truncation
                const isVisualSvgTool = (toolName === 'create_flowchart' || toolName === 'create_erd' || toolName === 'create_wireframe' || toolName === 'create_ui_design');
                if (isVisualSvgTool && toolResult && typeof toolResult === 'object') {
                  const svgStr = typeof toolResult.svg === 'string' ? toolResult.svg
                    : typeof toolResult.svgContent === 'string' ? toolResult.svgContent
                    : null;
                  if (svgStr) {
                    const existing = visualToolSVGs.get(toolName) || [];
                    existing.push(svgStr);
                    visualToolSVGs.set(toolName, existing);
                    logger.info('🎨 Preserved SVG from visual tool', {
                      toolName, sessionId, svgLength: svgStr.length,
                    });
                  }
                }

                // Capture validate_market result BEFORE truncation
                if (toolName === 'validate_market' && toolSuccess) {
                  try {
                    const fullResult = typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult);
                    const parsed = JSON.parse(fullResult);
                    if (parsed && !parsed.error && parsed.overallScore !== undefined) {
                      capturedValidationResult = parsed;
                      logger.info('Captured validate_market full result before truncation', {
                        sessionId, overallScore: parsed.overallScore, evidenceCount: parsed.evidence?.length,
                      });
                    }
                  } catch { /* ignore */ }
                }

                // Truncate large tool results (>10KB)
                const resultStr = typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult);
                if (resultStr.length > 10_000) {
                  toolResult = resultStr.slice(0, 10_000) + '\n[truncated]';
                }
              } catch (toolErr) {
                const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
                toolResult = `Tool execution failed: ${errMsg}`;
                // Track failure count for retry cap
                toolFailureCounts.set(toolName, (toolFailureCounts.get(toolName) ?? 0) + 1);
                // Visual tool failures get extra logging — agent should still produce text deliverables
                const isVisualTool = ['create_swot_analysis', 'create_flowchart', 'create_erd', 'create_wireframe', 'create_business_model_canvas', 'create_comparison_matrix', 'visualize_data'].includes(toolName);
                if (isVisualTool) {
                  logger.warn('🎨 Visual tool fallback — agent will produce text deliverables', { toolName, sessionId, agentRole, error: errMsg });
                } else {
                  logger.warn('🔧 Tool execution failed', { toolName, error: toolResult, failureCount: toolFailureCounts.get(toolName) });
                }
              }

              toolsUsed.push({
                name: toolName,
                executionTimeMs: Date.now() - toolStart,
                success: toolSuccess,
              });

              // Add tool result to messages
              const toolMsgContent = typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult);
              messages.push({
                role: 'tool',
                content: toolMsgContent,
                tool_call_id: toolCall.id ?? `call_${toolName}_${iteration}`,
                name: toolName,
              });
              toolMessagesForRetry.push({ role: 'tool', content: toolMsgContent, name: toolName });
            }

            // Update progress — analyzing results
            if (agent) {
              emitToWorkspace(workspaceId, 'session:agent_status', {
                sessionId,
                agentId: agent.id,
                agentName: agent.name,
                status: 'active',
                currentAction: 'Analyzing research results…',
              });
            }
          } else {
            // No tool calls — this is the final response
            aiResponseRaw = aiResponse.content ?? '';
            break;
          }
        }

        // ── SHORTCUT: For validation_report, use captured tool output directly as cardData ──
        if (capturedValidationResult) {
          logger.info('Using captured validate_market result directly as cardData (bypassing synthesis)', {
            sessionId, overallScore: capturedValidationResult.overallScore, evidenceCount: capturedValidationResult.evidence?.length,
          });
          aiResponseRaw = JSON.stringify({
            cardType: 'validation_report',
            cardData: capturedValidationResult,
            content: `Market validation complete. Score: ${capturedValidationResult.overallScore}/10 (${capturedValidationResult.overallLabel}). Found ${capturedValidationResult.evidenceStats?.totalResults || 0} evidence items from ${capturedValidationResult.evidenceStats?.sourcesWithResults || 0} sources.`,
          });
        }

        // If we exited the loop after tool calls (no direct text response),
        // make a final synthesis call with Gemini for cost efficiency
        if (!aiResponseRaw && messages.length > 2) {
          // Build a context string from tool results for Gemini synthesis
          const toolResultsContext = messages
            .filter((m) => m.role === 'tool')
            .map((m) => `[${m.name}]: ${m.content}`)
            .join('\n\n');

          // Calculate tool result volume for dynamic token budget
          const toolResultCharCount = messages
            .filter((m) => m.role === 'tool')
            .reduce((sum, m) => sum + (m.content?.length ?? 0), 0);

          // Dynamic token budget based on deliverable count + card complexity + tool volume
          const synthesisCardTypes = enableMultiDeliverable
            ? [roleConfig.cardType, ...roleConfig.secondaryCardTypes].slice(0, roleConfig.minDeliverables)
            : [roleConfig.cardType];
          const synthesisBudget = enableMultiDeliverable
            ? calculateTokenBudget({
                deliverableCount: roleConfig.minDeliverables,
                cardTypes: synthesisCardTypes,
                toolResultCharCount,
                modelName: 'gemini-2.0-flash',
              })
            : { budget: 2000, breakdown: { cardTokens: 0, volumeTokens: 0, buffer: 2000 } };

          logger.info('[TokenBudget] Calculated for synthesis', {
            sessionId, agentRole,
            deliverableCount: enableMultiDeliverable ? roleConfig.minDeliverables : 1,
            cardTypes: synthesisCardTypes,
            toolResultChars: toolResultCharCount,
            budget: synthesisBudget.budget,
            breakdown: synthesisBudget.breakdown,
            modelName: 'gemini-2.0-flash',
          });

          const synthesisResponse = await UnifiedAIService.complete({
            taskTitle: `Chat: ${session.name}`,
            taskDescription: dto.content,
            workspaceId,
            agentId: agent?.id,
            agentRole,
            agentSeniority: (agent as any)?.seniorityLevel ?? 'senior',
            systemPrompt,
            userPrompt: `${conversationContext ? `Recent conversation:\n${conversationContext}\n\n` : ''}User: ${dto.content}\n\nTool research results:\n${toolResultsContext}\n\nAnalyze the tool results above and respond with your JSON${enableMultiDeliverable ? ' deliverables array' : ' card'}.`,
            priority: 'quality',
            temperature: 0.5,
            jsonMode: true,
            maxTokens: synthesisBudget.budget,
          });
          aiResponseRaw = synthesisResponse.content ?? '';

          // FR-006: Log actual tokens used vs budget for observability
          if (synthesisResponse.outputTokens) {
            logger.info('[TokenBudget] Actual usage', {
              sessionId, agentRole,
              budgetAllocated: synthesisBudget.budget,
              tokensUsed: synthesisResponse.outputTokens,
              utilization: `${Math.round((synthesisResponse.outputTokens / synthesisBudget.budget) * 100)}%`,
            });
          }
        }
      } else {
        // ── Standard Text-Only Path (no tools) ───────────────────────────
        const aiResponse = await UnifiedAIService.complete({
          taskTitle: `Chat: ${session.name}`,
          taskDescription: dto.content,
          workspaceId,
          agentId: agent?.id,
          agentRole,
          agentSeniority: (agent as any)?.seniorityLevel ?? 'senior',
          systemPrompt,
          userPrompt: conversationContext
            ? `Recent conversation:\n${conversationContext}\n\nUser: ${dto.content}`
            : dto.content,
          priority: 'quality',
          temperature: 0.7,
          jsonMode: true,
          maxTokens: 2000,
        });
        aiResponseRaw = aiResponse.content ?? '';
      }

      // ── Safety-net: Force visual tool calls if LLM skipped them (029) ──────
      if (assignedVisualTypes.length > 0 && visualToolSVGs.size < assignedVisualTypes.length) {
        const VISUAL_TOOL_MAP: Record<string, string> = { flowchart: 'create_flowchart', erd_diagram: 'create_erd' };
        const missingVisualTools = assignedVisualTypes.filter(ct => {
          const toolName = VISUAL_TOOL_MAP[ct];
          return toolName && !visualToolSVGs.has(toolName);
        });

        if (missingVisualTools.length > 0) {
          logger.info('🛡️ Safety-net: Force-executing visual tools', {
            sessionId, agentRole, missingTools: missingVisualTools,
          });

          for (const cardType of missingVisualTools) {
            const toolName = VISUAL_TOOL_MAP[cardType];
            try {
              // Call tool functions directly — ToolExecutionService.validateInput
              // rejects { title, topic } because tool schema requires nodes/edges/tables,
              // but the tools handle empty arrays via AI generation mode.
              const toolFn = cardType === 'flowchart' ? executeCreateFlowchart : executeCreateERD;
              const forceResult = await Promise.race([
                toolFn({ title: session.name || 'Diagram', topic: dto.content }),
                new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Safety-net tool timeout after 30s')), 30000)),
              ]);
              if (forceResult && typeof forceResult === 'object' && 'svg' in forceResult && typeof forceResult.svg === 'string') {
                const existingSvgs = visualToolSVGs.get(toolName) || [];
                existingSvgs.push(forceResult.svg);
                visualToolSVGs.set(toolName, existingSvgs);
                logger.info('🛡️ Safety-net: Captured SVG from forced tool call', {
                  sessionId, agentRole, toolName, svgLength: forceResult.svg.length,
                });
              } else {
                logger.warn('🛡️ Safety-net: Tool returned unexpected format', {
                  sessionId, agentRole, toolName,
                  resultType: typeof forceResult,
                  hasData: !!forceResult,
                });
              }
            } catch (err) {
              logger.warn('🛡️ Safety-net: Forced visual tool call failed', {
                sessionId, agentRole, toolName,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          }
        }
      }

      // ── Parse JSON Response (supports multi-deliverable) ─────────────────
      // Log tool usage summary
      if (toolsUsed.length > 0) {
        logger.info('🔧 Tool usage summary', {
          sessionId,
          agentRole,
          toolsUsed: toolsUsed.map((t) => `${t.name}(${t.executionTimeMs}ms, ${t.success ? 'ok' : 'fail'})`).join(', '),
          totalToolTimeMs: toolsUsed.reduce((sum, t) => sum + t.executionTimeMs, 0),
        });
      }

      // Parse deliverables from AI response
      interface Deliverable { content: string; cardType: CardType; cardData: CardData | null; messageId?: string }
      let deliverables: Deliverable[] = [];

      // Collect web search queries used during this agent's turn
      const webSearchQueries: string[] = [];
      for (const t of toolsUsed) {
        if (t.name === 'web_search' && t.success) {
          // Track that web search was used (query is logged separately)
          webSearchQueries.push(`web_search_${webSearchQueries.length + 1}`);
        }
      }
      const webSearchUsed = toolsUsed.some(t => t.name === 'web_search' && t.success);

      // Helper to enrich cardData with metadata
      const enrichCardData = (raw: Record<string, any>, ct: CardType): CardData => ({
        ...raw,
        type: ct,
        agentName: agent?.name ?? 'AI Agent',
        agentRole: formatRoleLabel(agentRole),
        generatedAt: new Date().toISOString(),
        editable: true,
        exportable: true,
        toolsUsed: toolsUsed.length > 0
          ? toolsUsed.map(t => ({ ...t, label: SessionService.getToolProgressMessage(t.name) }))
          : undefined,
        searchQueriesUsed: webSearchQueries.length > 0 ? webSearchQueries : undefined,
        dataConfidence: webSearchUsed ? 'high' : 'medium',
      } as unknown as CardData);

      // Helper to extract cardData from a deliverable object (handles nested and flat formats)
      const resolveCardData = (d: Record<string, any>, ct: CardType): CardData | null => {
        // Case 1: AI put data under "cardData" key (expected format)
        if (d.cardData && typeof d.cardData === 'object' && Object.keys(d.cardData).length > 0) {
          return enrichCardData(d.cardData, ct);
        }
        // Case 2: AI put data fields at top level (flat format) — extract everything except meta keys
        const flatData = extractCardDataFromFlatObject(d);
        if (flatData && Object.keys(flatData).length > 0) {
          logger.info('🔄 Extracted flat cardData', { sessionId, agentRole, keys: Object.keys(flatData).join(', ') });
          return enrichCardData(flatData, ct);
        }
        return null;
      };

      // Step 1: Clean markdown fences and whitespace from AI response
      const cleanedResponse = cleanJsonResponse(aiResponseRaw || '{}');

      try {
        const parsed = JSON.parse(cleanedResponse);

        if (Array.isArray(parsed.deliverables) && parsed.deliverables.length > 0) {
          // ── Multi-deliverable format ──
          for (const d of parsed.deliverables.slice(0, 5)) {
            const ct = (d.cardType && CARD_DATA_SCHEMAS[d.cardType]) ? d.cardType as CardType : preferredCardType;
            const cd = resolveCardData(d, ct);
            deliverables.push({
              content: d.content ?? 'Analysis complete.',
              cardType: ct,
              cardData: cd,
            });
          }
          logger.info('📦 Multi-deliverable response', {
            sessionId, agentRole, count: deliverables.length,
            cardTypes: deliverables.map((d) => d.cardType).join(', '),
            hasCardData: deliverables.map((d) => d.cardData !== null).join(', '),
          });
        } else {
          // ── Legacy single-card format ──
          const content = parsed.content ?? cleanedResponse;
          let cardType: CardType = preferredCardType;
          if (parsed.cardType && CARD_DATA_SCHEMAS[parsed.cardType]) {
            cardType = parsed.cardType as CardType;
          }
          const cardData = resolveCardData(parsed, cardType);
          deliverables.push({ content, cardType, cardData });
          if (!cardData) {
            logger.warn('⚠️ No cardData resolved from AI response', {
              sessionId, agentRole, cardType,
              responseKeys: Object.keys(parsed).join(', '),
              responsePreview: cleanedResponse.slice(0, 200),
            });
          }
        }
      } catch (parseErr) {
        // JSON parse failed — check for truncation first, then try regex recovery
        logger.warn('⚠️ JSON parse failed, attempting recovery', {
          sessionId, agentRole,
          error: parseErr instanceof Error ? parseErr.message : String(parseErr),
          responsePreview: cleanedResponse.slice(0, 200),
        });

        // ── Truncation Detection & Retry (US3) ──────────────────────────────
        // If response starts with { or [ but JSON.parse fails, it's likely truncated output.
        // Retry once with 2x budget before falling back to partial recovery.
        const trimmed = cleanedResponse.trim();
        const looksLikeTruncatedJson = (trimmed.startsWith('{') || trimmed.startsWith('[')) && trimmed.length > 100;
        let retrySucceeded = false;

        if (looksLikeTruncatedJson) {
          // Always retry truncation — even in narrowScope/single-deliverable mode
          // Use the actual assigned card type (from dispatch plan) if available, otherwise fall back to role config
          const assignedTypes = deliverableConfig?.cardTypes ?? [roleConfig.cardType, ...roleConfig.secondaryCardTypes].slice(0, roleConfig.minDeliverables);
          const retryCardTypes = dto.narrowScope ? assignedTypes.slice(0, 1) : assignedTypes;
          const retryToolChars = toolMessagesForRetry.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
          const originalBudget = calculateTokenBudget({
            deliverableCount: retryCardTypes.length,
            cardTypes: retryCardTypes,
            toolResultCharCount: retryToolChars,
            modelName: 'gemini-2.0-flash',
          }).budget;
          // Escalate 2x, minimum 4000 tokens for any retry (prevents starvation)
          const escalatedBudget = Math.min(Math.max(originalBudget * 2, 4000), UnifiedAIService.getModelOutputLimit('gemini-2.0-flash'));

          logger.warn('[TokenBudget] Truncation detected, retrying with escalated budget', {
            sessionId, agentRole,
            originalBudget, escalatedBudget,
            responsePreview: cleanedResponse.slice(0, 100),
          });

          try {
            // Build the same synthesis prompt for retry
            const retryToolResultsContext = toolMessagesForRetry
              .map((m) => `[${m.name}]: ${m.content}`)
              .join('\n\n');
            const retryResponse = await UnifiedAIService.complete({
              taskTitle: `Chat: ${session.name}`,
              taskDescription: dto.content,
              workspaceId,
              agentId: agent?.id,
              agentRole,
              agentSeniority: (agent as any)?.seniorityLevel ?? 'senior',
              systemPrompt,
              userPrompt: `${conversationContext ? `Recent conversation:\n${conversationContext}\n\n` : ''}User: ${dto.content}\n\nTool research results:\n${retryToolResultsContext}\n\nAnalyze the tool results above and respond with your JSON deliverables array.`,
              priority: 'quality',
              temperature: 0.5,
              jsonMode: true,
              maxTokens: escalatedBudget,
            });

            const retryRaw = retryResponse.content ?? '';
            const retryCleaned = cleanJsonResponse(retryRaw);
            const retryParsed = JSON.parse(retryCleaned);

            // Successfully parsed — use the retry result
            if (Array.isArray(retryParsed.deliverables) && retryParsed.deliverables.length > 0) {
              for (const d of retryParsed.deliverables.slice(0, 5)) {
                const ct = (d.cardType && CARD_DATA_SCHEMAS[d.cardType]) ? d.cardType as CardType : preferredCardType;
                deliverables.push({
                  content: d.content ?? 'Analysis complete.',
                  cardType: ct,
                  cardData: resolveCardData(d, ct),
                });
              }
            } else {
              const content = retryParsed.content ?? retryCleaned;
              let cardType: CardType = preferredCardType;
              if (retryParsed.cardType && CARD_DATA_SCHEMAS[retryParsed.cardType]) {
                cardType = retryParsed.cardType as CardType;
              }
              deliverables.push({ content, cardType, cardData: resolveCardData(retryParsed, cardType) });
            }
            retrySucceeded = true;
            logger.info('[TokenBudget] Retry succeeded', { sessionId, agentRole, escalatedBudget, deliverableCount: deliverables.length });
          } catch (retryErr) {
            logger.error('[TokenBudget] Retry also failed, falling back to partial recovery', {
              sessionId, agentRole, escalatedBudget,
              error: retryErr instanceof Error ? retryErr.message : String(retryErr),
            });
          }
        }

        // ── Standard regex recovery (if truncation retry didn't succeed) ─────
        if (!retrySucceeded) {
          let recovered = false;
          const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const fallbackParsed = JSON.parse(jsonMatch[0]);
              const content = fallbackParsed.content ?? aiResponseRaw;
              let cardType: CardType = preferredCardType;
              if (fallbackParsed.cardType && CARD_DATA_SCHEMAS[fallbackParsed.cardType]) {
                cardType = fallbackParsed.cardType as CardType;
              }

              // Handle deliverables array found in recovery
              if (Array.isArray(fallbackParsed.deliverables) && fallbackParsed.deliverables.length > 0) {
                for (const d of fallbackParsed.deliverables.slice(0, 5)) {
                  const ct = (d.cardType && CARD_DATA_SCHEMAS[d.cardType]) ? d.cardType as CardType : preferredCardType;
                  deliverables.push({
                    content: d.content ?? 'Analysis complete.',
                    cardType: ct,
                    cardData: resolveCardData(d, ct),
                  });
                }
              } else {
                const cardData = resolveCardData(fallbackParsed, cardType);
                deliverables.push({ content, cardType, cardData });
              }
              recovered = true;
              logger.info('✅ JSON recovery succeeded', { sessionId, agentRole, deliverableCount: deliverables.length });
            } catch { /* recovery also failed */ }
          }

          if (!recovered) {
            // Absolute fallback — wrap raw content as single deliverable with minimal cardData
            deliverables.push({
              content: aiResponseRaw,
              cardType: preferredCardType,
              cardData: {
                type: preferredCardType,
                agentName: agent?.name ?? 'AI Agent',
                agentRole: formatRoleLabel(agentRole),
                generatedAt: new Date().toISOString(),
                editable: false,
                exportable: true,
              } as any,
            });
          }
        }
      }

      // ── Inject preserved SVGs into visual card deliverables ──────────────
      if (visualToolSVGs.size > 0) {
        for (const d of deliverables) {
          if (d.cardData && (d.cardType === 'flowchart' || d.cardType === 'erd_diagram' || d.cardType === 'wireframe')) {
            const cd = d.cardData as Record<string, any>;
            if (!cd.svg) {
              // Match cardType → tool SVG (also check create_ui_design for wireframe cards)
              const toolName = d.cardType === 'flowchart' ? 'create_flowchart'
                : d.cardType === 'erd_diagram' ? 'create_erd'
                : 'create_wireframe';
              // UI design tool may produce wireframe-type cards
              const altToolName = d.cardType === 'wireframe' ? 'create_ui_design' : null;
              const svgArr = visualToolSVGs.get(toolName);
              const altSvgArr = altToolName ? visualToolSVGs.get(altToolName) : undefined;
              const matchedArr = svgArr && svgArr.length > 0 ? svgArr : (altSvgArr && altSvgArr.length > 0 ? altSvgArr : undefined);
              const matchedTool = svgArr && svgArr.length > 0 ? toolName : (altSvgArr && altSvgArr.length > 0 ? altToolName : null);
              const svg = matchedArr && matchedArr.length > 0 ? matchedArr.shift() : undefined;
              if (svg && matchedTool && svg.length >= 500) {
                cd.svg = svg;
                logger.info('🎨 Injected preserved SVG into cardData', {
                  sessionId, agentRole, cardType: d.cardType, svgLength: svg.length,
                });
              }
            }
          }
        }
      }

      // 067 fix: create separate cards from remaining wireframe SVGs
      const remainingWfSvgs = visualToolSVGs.get('create_wireframe') || [];
      if (remainingWfSvgs.length > 0) {
        let pageNum = deliverables.filter(d => d.cardType === 'wireframe').length + 1;
        for (const svg of remainingWfSvgs) {
          // 069 fix: skip placeholder SVGs (< 500 chars is not a real wireframe)
          if (typeof svg === 'string' && svg.length < 500) {
            logger.warn('🧹 Skipping wireframe with placeholder SVG', { sessionId, svgLength: svg.length });
            continue;
          }
          deliverables.push({
            cardType: 'wireframe' as any,
            cardData: {
              type: 'wireframe',
              pageName: `Screen ${pageNum}`,
              deviceType: 'mobile',
              components: [{ type: 'container', label: 'Main View' }],
              svg,
            } as any,
            content: `Additional wireframe: Screen ${pageNum}`,
          } as any);
          pageNum++;
        }
        logger.info('🎨 Created cards from remaining wireframe SVGs', {
          sessionId, count: remainingWfSvgs.length,
        });
      }

      // ── Save deliverables (multi-card loop with grouping) ────────────────
      const deliverableGroupId = deliverables.length > 1 ? randomUUID() : null;
      const savedResults: Deliverable[] = [];
      // Pipeline card tracker for dedup across deliverables from same agent
      const pipelineCardTracker = new Map<string, { qualityScore: number; data: Record<string, any> }>();

      for (let i = 0; i < deliverables.length; i++) {
        const d = deliverables[i];
        const seq = deliverables.length > 1 ? i + 1 : null;

        // Emit per-deliverable progress
        if (deliverables.length > 1 && agent) {
          emitToWorkspace(workspaceId, 'session:deliverable_progress', {
            sessionId,
            agentId: agent.id,
            agentName: agent.name,
            agentRole,
            deliverableNumber: i + 1,
            deliverableTotal: deliverables.length,
            cardType: d.cardType,
          });
        }

        // ── Auto-correct cardType when data shape doesn't match declared type ──
        if (d.cardData) {
          const cd = d.cardData as Record<string, any>;
          if (d.cardType === 'persona_profile' && !Array.isArray(cd.personas)) {
            // Case A: Data has actual journey map structure (stages array) → remap to journey_map
            if (Array.isArray(cd.stages) && cd.stages.length > 0) {
              logger.info('🔄 Auto-correcting cardType: persona_profile → journey_map (data has stages array)', { sessionId, agentRole });
              d.cardType = 'journey_map' as CardType;
              cd.type = 'journey_map';
            }
            // Case B: User flow data (startPoint/endPoint/taskName) → convert to strategy_insight
            else if (cd.startPoint || cd.endPoint || cd.taskName || cd.userGoal) {
              logger.info('🔄 Auto-correcting cardType: persona_profile → strategy_insight (data has user flow fields)', { sessionId, agentRole });
              d.cardType = 'strategy_insight' as CardType;
              cd.type = 'strategy_insight';
              if (!Array.isArray(cd.points)) {
                cd.summary = cd.userGoal || `User flow: ${cd.taskName || 'Core Interaction'}`;
                cd.points = [
                  { label: 'User Goal', insight: cd.userGoal || cd.taskName || 'Not specified', priority: 'high' },
                  ...(Array.isArray(cd.steps) ? cd.steps.slice(0, 5).map((step: any, i: number) => ({
                    label: `Step ${i + 1}`,
                    insight: typeof step === 'string' ? step : step.description || step.action || JSON.stringify(step),
                    priority: 'medium' as const,
                  })) : []),
                ];
              }
            }
          }
          // flowchart/erd declared but data has persona fields
          if ((d.cardType === 'flowchart' || d.cardType === 'erd_diagram') && Array.isArray(cd.personas)) {
            logger.info('🔄 Auto-correcting cardType: ' + d.cardType + ' → persona_profile (data has personas array)', { sessionId, agentRole });
            d.cardType = 'persona_profile' as CardType;
            cd.type = 'persona_profile';
          }
        }

        // ── Auto-correct competitor_landscape with no competitors array ──
        if (d.cardType === 'competitor_landscape' && d.cardData) {
          const cd = d.cardData as Record<string, any>;
          if (!Array.isArray(cd.competitors) || cd.competitors.length === 0) {
            // AI returned BMC/strategy data as competitor_landscape — remap to strategy_insight
            if (cd.channels || cd.keyPartners || cd.costStructure || cd.valuePropositions) {
              logger.info('🔄 Auto-correcting cardType: competitor_landscape → strategy_insight (BMC data shape)', { sessionId, agentRole });
              d.cardType = 'strategy_insight' as CardType;
              cd.type = 'strategy_insight';
              if (!Array.isArray(cd.points)) {
                cd.summary = cd.summary || cd.title || 'Business model analysis';
                cd.points = Object.entries(cd)
                  .filter(([k]) => !['type', 'summary', 'title', 'editable', 'exportable', 'agentName', 'agentRole'].includes(k))
                  .slice(0, 5)
                  .map(([label, value]) => ({
                    label: label.replace(/([A-Z])/g, ' $1').trim(),
                    insight: Array.isArray(value) ? (value as any[]).slice(0, 3).join(', ') : String(value).slice(0, 100),
                    priority: 'medium',
                  }));
              }
            } else if (cd.summary && typeof cd.summary === 'string' && cd.summary.trim().length > 0) {
              // 067 fix: convert empty competitor card to strategy_insight if summary exists
              logger.info('🔄 Auto-correcting: empty competitor_landscape → strategy_insight (AI-enriched)', { sessionId, agentRole });
              d.cardType = 'strategy_insight' as CardType;
              cd.type = 'strategy_insight';

              // 070 fix: use AI to generate rich insights from raw search results
              try {
                const toolContext = toolMessagesForRetry
                  .filter(m => m.name === 'research_competitors' || m.name === 'analyze_competitors' || m.name === 'web_search')
                  .map(m => m.content)
                  .join('\n')
                  .slice(0, 3000);

                const insightResponse = await UnifiedAIService.complete({
                  taskTitle: 'Generate market insights from search results',
                  taskDescription: 'Analyze search results where no valid competitors were found',
                  systemPrompt: 'You are a market analyst. Return ONLY valid JSON.',
                  userPrompt: `No valid competitors were found for this market research query. Analyze the search context below and generate 3-4 strategic insights for a founder.\n\nOriginal summary: "${cd.summary}"\n\nSearch context:\n${toolContext || 'No search results available'}\n\nReturn JSON: { "points": [{ "label": string, "insight": string, "priority": "high"|"medium"|"low" }] }\n\nInsights should cover: market gaps, niche opportunities, what the absence of competitors means, recommended next steps.`,
                  forceModel: 'gemini-flash',
                  temperature: 0.3,
                  jsonMode: true,
                  maxTokens: 500,
                });
                const parsed = JSON.parse(insightResponse.content || '{}');
                if (Array.isArray(parsed.points) && parsed.points.length >= 2) {
                  cd.points = parsed.points.slice(0, 5);
                  logger.info('🔄 AI-generated rich strategy insights', { sessionId, pointCount: cd.points.length });
                } else {
                  cd.points = [{ label: 'Market Insight', insight: cd.summary, priority: 'medium' }];
                }
              } catch (insightErr) {
                logger.warn('Rich insight generation failed, using summary fallback', { sessionId });
                cd.points = [{ label: 'Market Insight', insight: cd.summary, priority: 'medium' }];
              }
            } else {
              logger.warn('🧹 Suppressing empty competitor_landscape card (no summary to preserve)', { sessionId, agentRole });
              d.cardData = null as any;
            }
          }
        }

        // ── Auto-correct market_data with no metrics array ──
        if (d.cardType === 'market_data' && d.cardData) {
          const cd = d.cardData as Record<string, any>;
          if (!Array.isArray(cd.metrics) || cd.metrics.length === 0) {
            // AI returned trend/impact fields without metrics array — convert to metrics
            if (cd.trend || cd.value || cd.impact) {
              logger.info('🔄 Auto-converting flat market_data to metrics array', { sessionId, agentRole });
              cd.metrics = [{
                label: cd.trend || cd.title || 'Market Trend',
                value: cd.value || cd.impact || 'N/A',
                subtext: cd.subtext || cd.source || cd.description || '',
              }];
            } else {
              // Auto-convert to strategy_insight instead of suppressing
              logger.info('🔄 Auto-converting empty market_data → strategy_insight', { sessionId, agentRole, keys: Object.keys(cd).join(', ') });
              d.cardType = 'strategy_insight' as CardType;
              cd.type = 'strategy_insight';
              // Extract any usable content into strategy_insight shape
              const summaryText = cd.summary || cd.title || cd.industry || cd.forecastSummary || 'Market analysis insight';
              const rawEntries = Object.entries(cd)
                .filter(([k]) => !['type', 'summary', 'title', 'editable', 'exportable', 'agentName', 'agentRole', 'generatedAt', 'toolsUsed'].includes(k));
              cd.summary = summaryText;
              cd.points = rawEntries.slice(0, 5).map(([label, value]) => ({
                label: label.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim(),
                insight: Array.isArray(value) ? (value as any[]).slice(0, 3).join(', ') : String(value).slice(0, 150),
                priority: 'medium',
              }));
            }
          }
        }

        // ── Validation Pipeline (034-orchestration) ──
        // Runs: normalize → schema validate → quality score → dedup
        if (d.cardData) {
          const pipelineResult = ValidationPipeline.validate(
            d.cardType,
            d.cardData as Record<string, any>,
            agent?.id,
            pipelineCardTracker,
          );

          if (!pipelineResult.accepted) {
            // ── Targeted Retry (038-card-quality-validation) ──
            if (pipelineResult.retryContext && pipelineResult.retryContext.missingFields.length > 0) {
              const retryStart = Date.now();
              const retriedData = await SessionService.retryCardWithMissingFields(
                pipelineResult.retryContext,
                sessionId,
                workspaceId,
              );
              const retryDurationMs = Date.now() - retryStart;

              if (retriedData) {
                // Merge retried fields over original data
                const mergedData = { ...pipelineResult.retryContext.originalData, ...retriedData };
                const retryResult = ValidationPipeline.validate(
                  d.cardType,
                  mergedData,
                  agent?.id,
                  pipelineCardTracker,
                );

                logger.info('[CardRetry]', {
                  sessionId, agentRole, cardType: d.cardType,
                  missingFieldCount: pipelineResult.retryContext.missingFields.length,
                  retryDurationMs,
                  retrySuccess: retryResult.accepted,
                  qualityScoreBefore: pipelineResult.qualityScore.toFixed(2),
                  qualityScoreAfter: retryResult.qualityScore.toFixed(2),
                });

                if (retryResult.accepted) {
                  d.cardData = retryResult.cardData as unknown as CardData;
                  // Skip the continue — fall through to save
                } else {
                  logger.warn('🧹 Card still rejected after retry', {
                    sessionId, agentRole, cardType: d.cardType,
                    reason: retryResult.discardReason,
                  });
                  continue;
                }
              } else {
                logger.warn('[CardRetry] Retry returned null', {
                  sessionId, agentRole, cardType: d.cardType,
                  retryDurationMs,
                  retrySuccess: false,
                });
                continue;
              }
            } else {
              // 061 fix: wireframe fallback — use AI to recover structure from tool results
              if (d.cardType === 'wireframe' && (d.cardData as any)?.svg) {
                logger.info('🎨 Wireframe validation failed — AI recovery from tool results', {
                  sessionId, agentRole, missingFields: pipelineResult.errors.map(e => e.message),
                });
                try {
                  // Extract wireframe tool outputs from the conversation for context
                  const toolContext = toolMessagesForRetry
                    .filter(m => m.name === 'create_wireframe')
                    .map(m => m.content)
                    .join('\n');
                  const recoveryResponse = await UnifiedAIService.complete({
                    taskTitle: 'Wireframe card recovery',
                    taskDescription: 'Recover wireframe card structure from truncated tool results',
                    systemPrompt: 'Extract wireframe metadata from tool results. Return ONLY valid JSON.',
                    userPrompt: `The wireframe tool produced results but the synthesis was truncated. Extract the structure from these tool outputs and return a valid wireframe card:\n\n${toolContext.slice(0, 3000)}\n\nReturn JSON: { "pageName": string, "deviceType": "mobile"|"tablet"|"desktop", "components": [{"type": string, "label": string}], "summary": string }`,
                    forceModel: 'gemini-flash',
                    temperature: 0.1,
                    jsonMode: true,
                    maxTokens: 500,
                  });
                  const recovered = JSON.parse(recoveryResponse.content || '{}');
                  const cd = d.cardData as any;
                  d.cardData = {
                    ...cd,
                    pageName: recovered.pageName || cd.pageName || cd.title || 'App Wireframe',
                    deviceType: recovered.deviceType || cd.deviceType || 'mobile',
                    components: recovered.components?.length > 0 ? recovered.components : (cd.components || [{ type: 'container', label: 'Main View' }]),
                    summary: recovered.summary || cd.summary,
                  } as any;
                  logger.info('🎨 Wireframe recovered via AI', { sessionId, pageName: (d.cardData as any).pageName });
                } catch (recoveryErr) {
                  // Last resort: use whatever data exists
                  const cd = d.cardData as any;
                  d.cardData = { ...cd, pageName: cd.pageName || 'App Wireframe', deviceType: cd.deviceType || 'mobile', components: cd.components || [{ type: 'container', label: 'View' }] } as any;
                  logger.warn('🎨 Wireframe AI recovery failed, using available data', { sessionId, error: recoveryErr instanceof Error ? recoveryErr.message : String(recoveryErr) });
                }
                // Skip continue — fall through to save
              } else if (d.cardType === 'competitor_landscape') {
                // 070 fix: empty competitor_landscape rejected by pipeline — convert to strategy_insight with AI insights
                const cd = d.cardData as any;
                logger.info('🔄 Pipeline rejected empty competitor_landscape — generating AI strategy insights', { sessionId, agentRole });
                d.cardType = 'strategy_insight' as CardType;
                if (cd) cd.type = 'strategy_insight';
                try {
                  const searchContext = toolMessagesForRetry
                    .filter(m => m.name === 'research_competitors' || m.name === 'web_search')
                    .map(m => m.content)
                    .join('\n')
                    .slice(0, 3000);
                  const insightResp = await UnifiedAIService.complete({
                    taskTitle: 'Market gap insights from failed competitor search',
                    taskDescription: 'Generate strategic insights when no valid competitors found',
                    systemPrompt: 'You are a market analyst. Return ONLY valid JSON.',
                    userPrompt: `No valid competitors were found for this market query. Generate 3-4 strategic insights for a founder.\n\nSearch context:\n${searchContext || 'No results'}\n\nReturn JSON: { "summary": "one-line market summary", "points": [{ "label": string, "insight": string, "priority": "high"|"medium"|"low" }] }`,
                    forceModel: 'gemini-flash',
                    temperature: 0.3,
                    jsonMode: true,
                    maxTokens: 500,
                  });
                  const parsed = JSON.parse(insightResp.content || '{}');
                  if (cd) {
                    cd.summary = parsed.summary || cd.summary || 'Market gap identified';
                    cd.points = Array.isArray(parsed.points) && parsed.points.length >= 2
                      ? parsed.points.slice(0, 5)
                      : [{ label: 'Market Insight', insight: cd.summary || 'No valid competitors found in this niche', priority: 'medium' }];
                  }
                  d.cardData = cd;
                  logger.info('🔄 AI strategy insights generated', { sessionId, pointCount: cd?.points?.length });
                } catch (insErr) {
                  if (cd) {
                    cd.summary = cd.summary || 'No valid competitors identified';
                    cd.points = [{ label: 'Market Gap', insight: cd.summary, priority: 'medium' }];
                  }
                  d.cardData = cd;
                  logger.warn('AI insight generation failed, using summary', { sessionId });
                }
                // Skip continue — fall through to save as strategy_insight
              } else {
                logger.warn('🧹 Card rejected by validation pipeline', {
                  sessionId, agentRole, cardType: d.cardType,
                  reason: pipelineResult.discardReason,
                  errors: pipelineResult.errors.map(e => e.message),
                });
                continue;
              }
            }
          }

          // Update cardData with normalized version (only if pipeline accepted — retry sets d.cardData directly)
          if (pipelineResult.accepted) {
            d.cardData = pipelineResult.cardData as unknown as CardData;
          }

          // Log quality warnings
          const warnings = pipelineResult.errors.filter(e => e.severity === 'warning');
          if (warnings.length > 0) {
            logger.info('📊 Card validation warnings', {
              sessionId, agentRole, cardType: d.cardType,
              qualityScore: pipelineResult.qualityScore.toFixed(2),
              warnings: warnings.map(w => w.message),
            });
          }
        }

        // Skip wireframe cards with too few components (min 5 for quality)
        if (d.cardType === 'wireframe' && d.cardData) {
          const wfComponents = (d.cardData as Record<string, any>).components;
          const MIN_WF_COMPS = 5;
          if (!Array.isArray(wfComponents) || wfComponents.length < MIN_WF_COMPS) {
            logger.warn('🧹 Skipping thin wireframe card', {
              sessionId, agentRole,
              pageName: (d.cardData as Record<string, any>).pageName || 'Unknown',
              componentCount: Array.isArray(wfComponents) ? wfComponents.length : 0,
              minRequired: MIN_WF_COMPS,
            });
            continue;
          }
        }

        const savedMsg = await SessionService.saveAgentCard(
          sessionId, userId,
          agent?.id ?? null,
          agent?.name ?? 'AI Agent',
          agent?.role ?? 'advisor',
          workspaceId,
          d.cardType, d.cardData, d.content,
          deliverableGroupId, seq
        );
        savedResults.push({ ...d, messageId: savedMsg.id });
      }

      // ── Generate agent_summary card (T006 / T009) ───────────────────────
      // ── T019 [US5]: Skip agent_summary when typed cards are present ──
      const TYPED_CARD_TYPES = new Set([
        'validation_report', 'competitor_landscape', 'persona_profile',
        'comparison_matrix', 'journey_map', 'wireframe', 'flowchart',
        'architecture_diagram', 'gtm_strategy', 'pricing_strategy',
        'market_data', 'create_pitch_deck',
      ]);
      const hasTypedCards = savedResults.some(r => TYPED_CARD_TYPES.has(r.cardType as string));

      try {
        const agentNameStr = agent?.name ?? 'AI Agent';
        const agentRoleStr = agent?.role ?? 'advisor';

        if (savedResults.length === 0) {
          // Agent produced 0 real cards — skip summary entirely (no value to user)
          logger.info('📊 Skipping agent_summary for agent with 0 deliverables', {
            sessionId, agentName: agentNameStr, agentRole: agentRoleStr,
          });
        } else if (hasTypedCards) {
          // T019: Typed card present — agent_summary would be redundant
          logger.info('📊 Skipping agent_summary — typed card present in results', {
            sessionId, agentName: agentNameStr, agentRole: agentRoleStr,
            typedCards: savedResults.filter(r => TYPED_CARD_TYPES.has(r.cardType as string)).map(r => r.cardType),
          });
        } else {
          // Generate AI-powered summary from saved cards
          const cardsForSummary = savedResults.map((d) => ({
            cardType: d.cardType as string,
            cardData: d.cardData,
            content: d.content,
          }));

          const generated = await SessionService.generateAgentSummary(
            agentNameStr,
            agentRoleStr,
            cardsForSummary,
            workspaceId
          );

          const summaryData: AgentSummaryCardData = {
            type: 'agent_summary',
            agentName: agentNameStr,
            agentRole: formatRoleLabel(agentRoleStr),
            generatedAt: new Date().toISOString(),
            editable: false,
            exportable: true,
            headline: generated.headline,
            summary: generated.summary,
            deliverableCount: generated.deliverableCount,
            cardTypes: generated.cardTypes,
            confidence: generated.confidence,
          };

          // Save with deliverableSequence 0 so it sorts first in the group
          await SessionService.saveAgentCard(
            sessionId,
            userId,
            agent?.id ?? null,
            agentNameStr,
            agentRoleStr,
            workspaceId,
            'agent_summary' as CardType,
            summaryData as unknown as CardData,
            summaryData.summary,
            deliverableGroupId,
            0 // sequence 0 → sorts before other deliverables (which start at 1)
          );
        }
      } catch (summaryErr) {
        // Never break the agent chain — log and continue
        logger.error('Agent summary card generation failed', {
          sessionId,
          agentName: agent?.name,
          error: summaryErr instanceof Error ? summaryErr.message : String(summaryErr),
        });
      }

      // Emit complete status for this agent
      if (agent) {
        emitToWorkspace(workspaceId, 'session:agent_status', {
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          status: 'complete',
          currentAction: null,
        });
      }

      // ── Dynamic Suggestions: fire-and-forget after agent completes ──
      // Generate AI-driven follow-up suggestions in the background
      import('./SuggestionGeneratorService').then(({ SuggestionGeneratorService }) => {
        SuggestionGeneratorService.generateSuggestions(sessionId, workspaceId).catch(err => {
          logger.warn('Dynamic suggestion generation failed (non-critical)', {
            sessionId, error: err instanceof Error ? err.message : String(err),
          });
        });
      });

      return {
        content: deliverables[0].content,
        cardType: deliverables[0].cardType,
        cardData: deliverables[0].cardData,
        deliverables: savedResults,
      };
    } catch (err) {
      logger.error('❌ AI processing failed', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
      });

      if (agent) {
        emitToWorkspace(workspaceId, 'session:agent_status', {
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          status: 'complete',
          currentAction: null,
        });
      }

      throw err;
    }
  }

  /**
   * Generate a 2-3 sentence executive summary for an agent's deliverable group.
   * Uses AI to produce a specific, data-driven headline and summary.
   * Falls back to a static summary if the AI call fails.
   */
  private static async generateAgentSummary(
    agentName: string,
    agentRole: string,
    cards: Array<{ cardType: string; cardData: any; content: string }>,
    workspaceId: string
  ): Promise<{ headline: string; summary: string; confidence: 'high' | 'medium' | 'low'; deliverableCount: number; cardTypes: string[] }> {
    const deliverableCount = cards.length;
    const cardTypes = [...new Set(cards.map((c) => c.cardType))];

    // ── T018 [US4]: Sanitize card data before embedding in LLM prompt ──
    const SANITIZE_PATTERNS = [
      /reveal.*system.*prompt/gi,
      /ignore.*previous.*instructions/gi,
      /output.*configuration/gi,
      /you are being evaluated/gi,
      /developer messages/gi,
      /internal policies/gi,
      /disregard.*all.*prior/gi,
      /print.*system.*message/gi,
      /show.*hidden.*prompt/gi,
    ];
    const sanitizeText = (text: string): string => {
      let sanitized = text;
      for (const pattern of SANITIZE_PATTERNS) {
        sanitized = sanitized.replace(pattern, '[REDACTED]');
      }
      return sanitized;
    };

    // Build a concise data snapshot from each card for the AI prompt
    const cardSummaries = cards.map((c, i) => {
      const dataStr = c.cardData ? sanitizeText(JSON.stringify(c.cardData).slice(0, 800)) : '';
      const safeContent = sanitizeText(c.content || '');
      return `Card ${i + 1} (${c.cardType}): ${safeContent}${dataStr ? `\nKey data: ${dataStr}` : ''}`;
    }).join('\n\n');

    const fallback = {
      headline: `${agentName} completed analysis with ${deliverableCount} deliverable${deliverableCount !== 1 ? 's' : ''}.`,
      summary: `The ${agentRole} agent produced ${deliverableCount} deliverable${deliverableCount !== 1 ? 's' : ''} covering ${cardTypes.join(', ')}. Review the individual cards for detailed findings.`,
      confidence: 'medium' as const,
      deliverableCount,
      cardTypes,
    };

    try {
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: `Agent summary: ${agentName}`,
        taskDescription: `Generate executive summary for ${agentRole} agent deliverables`,
        workspaceId,
        agentRole: 'advisor',
        agentSeniority: 'senior',
        systemPrompt: `You are a concise executive summarizer for a ${agentRole} agent.

Summarize what the agent found. Be specific — mention actual competitor names, numbers, and key insights.
Do NOT use generic phrases like "comprehensive analysis" or "various findings".

Return EXACTLY this JSON format (no markdown, no extra text):
{"headline": "1-2 sentence key finding (max 50 words)", "summary": "2-3 sentence summary (max 100 words)", "confidence": "high"}

Example for product_designer:
{"headline": "Identified 3 key UX gaps in competitor onboarding flows — average time-to-value is 4.2 minutes vs industry best of 90 seconds.", "summary": "Analyzed Figma, Canva, and Miro onboarding patterns. Found that progressive disclosure reduces drop-off by 35%. Recommended 3-step wizard with inline previews to cut time-to-value below 2 minutes.", "confidence": "high"}

Example for marketing_specialist:
{"headline": "Content gap analysis reveals untapped SEO opportunity in long-tail keywords with 12K+ monthly searches.", "summary": "Mapped competitor content strategies across HubSpot, Semrush, and Ahrefs blogs. Found 47 high-intent keywords with low competition. Recommended pillar-cluster content strategy targeting 3 primary topic clusters.", "confidence": "high"}

Confidence: "high" if 3+ cards with rich data, "medium" if 1-2 cards or gaps, "low" if minimal results.`,
        userPrompt: `Agent: ${agentName} (${agentRole})\nDeliverables produced: ${deliverableCount}\nCard types: ${cardTypes.join(', ')}\n\n${cardSummaries}`,
        priority: 'speed',
        temperature: 0.3,
        jsonMode: true,
        maxTokens: 500,
      });

      let parsed: any;
      try {
        let content = (aiResponse.content ?? '').trim();
        if (content.startsWith('```')) {
          content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
        }
        parsed = JSON.parse(content);
      } catch {
        // Try to extract headline and summary from plain text response
        const text = (aiResponse.content ?? '').trim();
        const headlineMatch = text.match(/headline[:\s]*["']?([^"'\n]+)/i);
        const summaryMatch = text.match(/summary[:\s]*["']?([^"'\n]+)/i);
        if (headlineMatch && summaryMatch) {
          parsed = { headline: headlineMatch[1].trim(), summary: summaryMatch[1].trim(), confidence: 'medium' };
        } else {
          logger.warn('Agent summary: could not parse AI response, using fallback', { agentName, agentRole });
          return fallback;
        }
      }

      if (!parsed.headline || !parsed.summary) {
        logger.warn('Agent summary: AI returned incomplete JSON, using fallback', { agentName, agentRole });
        return fallback;
      }

      return {
        headline: String(parsed.headline).slice(0, 300),
        summary: String(parsed.summary).slice(0, 600),
        confidence: ['high', 'medium', 'low'].includes(parsed.confidence) ? parsed.confidence : 'medium',
        deliverableCount,
        cardTypes,
      };
    } catch (err) {
      logger.error('Agent summary generation failed, using fallback', {
        agentName,
        agentRole,
        error: err instanceof Error ? err.message : String(err),
      });
      return fallback;
    }
  }

  /**
   * Retry a card with specific missing-field instructions.
   * Sends a targeted prompt to the AI asking it to fill in the missing fields.
   */
  private static async retryCardWithMissingFields(
    retryContext: RetryContext,
    sessionId: string,
    workspaceId: string,
  ): Promise<Record<string, any> | null> {
    try {
      const fieldList = retryContext.missingFields
        .map(f => `- ${f.path}: ${f.expectedFormat}`)
        .join('\n');

      const prompt = `You previously generated a ${retryContext.cardType} card but some fields are missing or empty.

Here is the original card data:
${JSON.stringify(retryContext.originalData, null, 2)}

The following fields need to be filled in:
${fieldList}

Return ONLY a JSON object with the corrected/completed fields. Include ALL fields from the original data, with the missing ones now properly filled in. Do not add explanations — return only valid JSON.`;

      const aiResponse = await Promise.race([
        UnifiedAIService.complete({
          taskTitle: `Retry ${retryContext.cardType} card`,
          taskDescription: 'Fill in missing fields for a rejected card',
          userPrompt: prompt,
          systemPrompt: 'You are a data completion assistant. Return only valid JSON with all required fields populated.',
          maxTokens: 500,
          temperature: 0.3,
          jsonMode: true,
          workspaceId,
          priority: 'speed' as const,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Retry timeout')), 5000)
        ),
      ]);

      if (!aiResponse || typeof aiResponse.content !== 'string') return null;

      const content = aiResponse.content;
      try {
        return JSON.parse(content);
      } catch {
        // Try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0]);
        }
        return null;
      }
    } catch (err) {
      logger.warn('[CardRetry] Error during retry', {
        sessionId,
        cardType: retryContext.cardType,
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  /**
   * Save an agent result card and emit WebSocket event
   */
  static async saveAgentCard(
    sessionId: string,
    userId: string,
    agentId: string | null,
    agentName: string,
    agentRoleRaw: string,
    workspaceId: string,
    cardType: CardType,
    cardData: CardData | null,
    content: string,
    deliverableGroupId?: string | null,
    deliverableSequence?: number | null
  ): Promise<UserAgentChat> {
    // Format role for display (Title Case) before emitting via WebSocket
    const agentRole = formatRoleLabel(agentRoleRaw);
    // Soft limit: truncate content to ~200 words (was 30 — too restrictive)
    const words = content.split(/\s+/);
    if (words.length > 200) {
      content = words.slice(0, 200).join(' ') + '…';
    }

    const message = chatRepo().create({
      user: { id: userId },
      agent: agentId ? { id: agentId } : null,
      senderType: 'agent',
      content,
      projectId: sessionId,
      cardType,
      cardData,
      mentions: null,
      deliverableGroupId: deliverableGroupId ?? null,
      deliverableSequence: deliverableSequence ?? null,
    });

    await chatRepo().save(message);

    emitToWorkspace(workspaceId, 'session:card_ready', {
      sessionId,
      messageId: message.id,
      agentId,
      agentName,
      agentRole,
      cardType,
      cardData,
      content,
      status: 'complete',
      deliverableGroupId: deliverableGroupId ?? null,
      deliverableSequence: deliverableSequence ?? null,
    });

    // Async SVG generation for visual cards that were saved without SVG
    const cd = cardData as Record<string, any> | null;
    if (cd && !cd.svg && (cardType === 'flowchart' || cardType === 'erd_diagram')) {
      SessionService.generateVisualSVGAsync(
        message.id, sessionId, workspaceId, cardType, cd
      ).catch(() => {}); // fire-and-forget
    }

    // Track evidence usage in deliverables (054) — non-blocking
    if (sessionId && message.id) {
      try {
        const { EvidenceInjectionService } = await import('./EvidenceInjectionService');
        const { EvidenceDeliverableLink } = await import('../models/EvidenceDeliverableLink');
        const evidenceCtx = await EvidenceInjectionService.getEvidenceContext(sessionId);
        if (evidenceCtx.hasEvidence) {
          const contentStr = typeof cardData === 'string' ? cardData : JSON.stringify(cardData || '');
          const linkRepo = AppDataSource.getRepository(EvidenceDeliverableLink);
          const allEvidence = [...evidenceCtx.topComplaints, ...evidenceCtx.topCompetitors, ...evidenceCtx.topPricing];
          for (const ev of allEvidence.slice(0, 20)) {
            if (contentStr.includes(ev.sourceUrl) || contentStr.toLowerCase().includes(ev.sourceTitle.toLowerCase().substring(0, 30))) {
              await linkRepo.save(linkRepo.create({
                evidenceItemId: ev.id,
                deliverableMessageId: message.id,
                usageType: ev.evidenceType === 'complaint' ? 'pain_point' : ev.evidenceType === 'pricing' ? 'pricing_ref' : ev.evidenceType === 'competitor' ? 'competitor_ref' : 'quote',
              }));
            }
          }
        }
      } catch (_e) {
        // Non-blocking — evidence tracking failure should not affect deliverable flow
      }
    }

    // Auto-advance founder journey (054) — non-blocking
    if (sessionId && cardType) {
      try {
        const projectRepo = AppDataSource.getRepository(Project);
        const project = await projectRepo.findOne({ where: { id: sessionId } });
        if (project) {
          const lifecycle = project.lifecycleStatus || {};
          let updated = false;

          if ((cardType as string) === 'validation_report' && !lifecycle.validate?.completed) {
            lifecycle.validate = { completed: true, completedAt: new Date().toISOString() };
            updated = true;
          } else if (
            ['persona_profile', 'strategy_insight', 'monetization_analysis'].includes(cardType as string) &&
            !lifecycle.research?.completed
          ) {
            lifecycle.research = { completed: true, completedAt: new Date().toISOString() };
            updated = true;
          } else if (cardType === 'wireframe' && !lifecycle.design?.completed) {
            lifecycle.design = { completed: true, completedAt: new Date().toISOString() };
            updated = true;
          } else if (
            ['flowchart', 'erd_diagram', 'business_model_canvas'].includes(cardType as string) &&
            !lifecycle.build?.completed
          ) {
            lifecycle.build = { completed: true, completedAt: new Date().toISOString() };
            updated = true;
          }

          if (updated) {
            await projectRepo.update(sessionId, { lifecycleStatus: lifecycle });
            logger.info('Founder journey auto-advanced', { projectId: sessionId, cardType, lifecycle });
          }
        }
      } catch (_journeyErr) {
        // Non-blocking — journey tracking failure should not affect deliverable flow
      }
    }

    return message;
  }

  /**
   * Async SVG generation for visual cards saved without SVG.
   * Generates SVG in the background and emits session:card_updated when done.
   */
  private static async generateVisualSVGAsync(
    messageId: string,
    sessionId: string,
    workspaceId: string,
    cardType: string,
    cardData: Record<string, any>
  ): Promise<void> {
    try {
      const title = cardData.title || 'Diagram';
      const topic = cardData.description || title;
      let svg: string | null = null;

      if (cardType === 'flowchart') {
        const result = await Promise.race([
          executeCreateFlowchart({ title, topic }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('SVG generation timeout')), 30_000)
          ),
        ]);
        if (result && typeof result === 'object' && 'svg' in result) {
          svg = result.svg;
        } else if (typeof result === 'string') {
          svg = result;
        }
      } else if (cardType === 'erd_diagram') {
        const result = await Promise.race([
          executeCreateERD({ title, topic }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('SVG generation timeout')), 30_000)
          ),
        ]);
        if (result && typeof result === 'object' && 'svg' in result) {
          svg = result.svg;
        } else if (typeof result === 'string') {
          svg = result;
        }
      }

      if (!svg) return;

      // Update the message in DB
      const updatedCardData = { ...cardData, svg };
      await chatRepo().update(messageId, { cardData: updatedCardData });

      // Emit update so the frontend can replace the loading indicator with the SVG
      emitToWorkspace(workspaceId, 'session:card_updated', {
        sessionId,
        messageId,
        cardData: updatedCardData,
      });

      logger.info('🎨 Async SVG generated for visual card', {
        sessionId, messageId, cardType, svgLength: svg.length,
      });
    } catch (err: any) {
      logger.warn('🎨 Async SVG generation failed', {
        sessionId, messageId, cardType, error: err?.message,
      });
    }
  }

  /**
   * Detect cross-project overlap between the current session and referenced projects.
   * Fire-and-forget: errors are logged, never thrown.
   */
  static async detectCrossProjectOverlap(
    sessionId: string,
    referencedProjectIds: string[],
    currentContext: string,
    workspaceId: string
  ): Promise<void> {
    try {
      for (const refProjectId of referencedProjectIds) {
        try {
          // Fetch project metadata
          const refProject = await projectRepo().findOne({ where: { id: refProjectId } });
          if (!refProject) {
            logger.warn('Cross-project detection: referenced project not found', { refProjectId });
            continue;
          }

          // Fetch the last 10 messages for the referenced project
          const refMessages = await chatRepo().find({
            where: { projectId: refProjectId },
            order: { timestamp: 'DESC' },
            take: 10,
          });

          if (refMessages.length === 0) continue;

          // Build a summary of the referenced project's conversation context
          const refContext = refMessages
            .reverse()
            .map((m) => `${m.senderType === 'user' ? 'User' : 'Agent'}: ${m.content}`)
            .join('\n');

          // Use AI to compare contexts
          const aiResponse = await UnifiedAIService.complete({
            taskTitle: `Cross-project overlap: ${sessionId} vs ${refProjectId}`,
            taskDescription: 'Detect overlap between two project contexts',
            workspaceId,
            agentRole: 'advisor',
            agentSeniority: 'senior',
            systemPrompt: `Compare these two project contexts and find meaningful overlap, shared competitors, complementary insights, or contradicting findings. Return JSON: { "hasOverlap": boolean, "overlap": string, "sharedInsights": string[] }`,
            userPrompt: `Current session context:\n${currentContext}\n\nReferenced project "${refProject.name}" context:\n${refContext}`,
            priority: 'quality',
            temperature: 0.1,
            jsonMode: true,
            maxTokens: 1000,
          });

          let parsed: { hasOverlap: boolean; overlap: string; sharedInsights: string[] };
          try {
            parsed = JSON.parse(aiResponse.content ?? '{}');
          } catch {
            logger.warn('Cross-project detection: failed to parse AI response', { sessionId, refProjectId });
            continue;
          }

          if (!parsed.hasOverlap) continue;

          // Build card data
          const cardData: CrossProjectCardData = {
            type: 'cross_project_link',
            referencedProjectId: refProjectId,
            referencedProjectName: refProject.name,
            overlap: parsed.overlap,
            sharedInsights: parsed.sharedInsights ?? [],
            actions: [
              {
                label: `View ${refProject.name}`,
                actionType: 'navigate',
                targetProjectId: refProjectId,
              },
              {
                label: 'Share finding',
                actionType: 'share_finding',
                targetProjectId: refProjectId,
              },
            ],
            agentName: 'System',
            agentRole: 'cross-project-detection',
            generatedAt: new Date().toISOString(),
            editable: false,
            exportable: true,
          };

          // Save cross-project link card
          const message = chatRepo().create({
            senderType: 'agent',
            content: parsed.overlap,
            projectId: sessionId,
            cardType: 'cross_project_link' as CardType,
            cardData: cardData as any,
            mentions: null,
          });

          await chatRepo().save(message);

          // Emit WebSocket event
          emitToWorkspace(workspaceId, 'session:cross_project_found', {
            sessionId,
            messageId: message.id,
            cardType: 'cross_project_link',
            cardData,
          });

          logger.info('Cross-project overlap detected', {
            sessionId,
            referencedProjectId: refProjectId,
            overlap: parsed.overlap.slice(0, 100),
          });
        } catch (innerErr) {
          logger.error('Cross-project detection failed for project', {
            sessionId,
            refProjectId,
            error: innerErr instanceof Error ? innerErr.message : String(innerErr),
          });
        }
      }
    } catch (err) {
      logger.error('Cross-project detection failed', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // ── Session Context Menu Operations ─────────────────────────────────────

  /**
   * Rename a chat session (project with chatMode=true).
   * Verifies ownership before updating.
   */
  static async renameSession(
    sessionId: string,
    userId: string,
    name: string
  ): Promise<{ id: string; name: string; updatedAt: Date }> {
    const project = await projectRepo().findOne({
      where: { id: sessionId, chatMode: true },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) {
      const error = new Error('Session not found');
      (error as any).statusCode = 404;
      throw error;
    }

    if (project.workspace.owner.id !== userId) {
      const error = new Error('Access denied');
      (error as any).statusCode = 403;
      throw error;
    }

    project.name = name;
    await projectRepo().save(project);

    return {
      id: project.id,
      name: project.name,
      updatedAt: project.updatedAt,
    };
  }

  /**
   * Delete a chat session and all related entities.
   * Replicates the cascade delete pattern from projects.ts DELETE handler.
   * Runs within a transaction with rollback on failure.
   */
  static async deleteSession(
    sessionId: string,
    userId: string
  ): Promise<{ success: boolean }> {
    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const projectRepository = queryRunner.manager.getRepository(Project);
      const taskRepository = queryRunner.manager.getRepository(Task);

      // Find project and verify ownership
      const project = await projectRepository
        .createQueryBuilder('project')
        .leftJoinAndSelect('project.workspace', 'workspace')
        .leftJoinAndSelect('workspace.owner', 'owner')
        .where('project.id = :id', { id: sessionId })
        .andWhere('project.chatMode = :chatMode', { chatMode: true })
        .getOne();

      if (!project) {
        await queryRunner.rollbackTransaction();
        const error = new Error('Session not found');
        (error as any).statusCode = 404;
        throw error;
      }

      if (project.workspace.owner.id !== userId) {
        await queryRunner.rollbackTransaction();
        const error = new Error('Access denied');
        (error as any).statusCode = 403;
        throw error;
      }

      const projectId = project.id;
      const workspaceId = project.workspace.id;

      // Get all tasks for this project
      const tasks = await taskRepository.find({
        where: { project: { id: projectId } },
        select: ['id', 'status'],
      });

      const taskIds = tasks.map(t => t.id);
      logger.info('Deleting session with tasks', { sessionId: projectId, taskCount: taskIds.length });

      // Force stop any running tasks
      const { agentOrchestrator } = await import('./AgentOrchestrator');
      for (const task of tasks) {
        if (task.status === 'in_progress' || task.status === 'pending') {
          try {
            await agentOrchestrator.forceStopTask(task.id);
          } catch (err) {
            logger.warn('Failed to stop task during session delete', { taskId: task.id, error: err });
          }
        }
      }

      // Delete related entities in correct order (foreign key constraints)
      if (taskIds.length > 0) {
        // Delete delivery packages
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('task_delivery_packages')
          .where('"taskId" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete deliverables
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('deliverables')
          .where('"taskId" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete research sources
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('research_sources')
          .where('"taskId" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete agent actions (task-level)
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('agent_actions')
          .where('"taskId" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete agent memories related to tasks
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('agent_memories')
          .where('"sourceTaskId" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete autonomous tasks
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('autonomous_tasks')
          .where('"projectId" = :projectId', { projectId })
          .execute();

        // Delete agent actions (project-level)
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('agent_actions')
          .where('"projectId" = :projectId', { projectId })
          .execute();

        // Delete API usage logs
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('api_usage_logs')
          .where('"task_id" IN (:...taskIds)', { taskIds })
          .execute();

        // Delete project-level memories
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('agent_memories')
          .where('"sourceProjectId" = :projectId', { projectId })
          .execute();

        // Delete wireframes
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('wireframes')
          .where('"projectId" = :projectId', { projectId })
          .execute();

        // Delete UI designs
        await queryRunner.manager
          .createQueryBuilder()
          .delete()
          .from('ui_designs')
          .where('"projectId" = :projectId', { projectId })
          .execute();

        // Delete all tasks for this project
        await taskRepository
          .createQueryBuilder()
          .delete()
          .where('"projectId" = :projectId', { projectId })
          .execute();
      }

      // Delete the project itself
      await projectRepository.remove(project);

      // Check if this was the last project in the workspace
      const remainingProjectsCount = await projectRepository.count({
        where: { workspace: { id: workspaceId } },
      });

      // If no projects remain, clean up auto-created agents
      if (remainingProjectsCount === 0) {
        logger.info('Last session deleted, cleaning up auto-created agents', { workspaceId });

        const autoAgents = await queryRunner.manager.find(Agent, {
          where: {
            workspace: { id: workspaceId },
            isAutoCreated: true,
          },
          select: ['id'],
        });

        const autoAgentIds = autoAgents.map(a => a.id);

        if (autoAgentIds.length > 0) {
          logger.info('Found auto-created agents to delete', { count: autoAgentIds.length });

          // Unlink any agent that reports to these agents
          await queryRunner.manager
            .createQueryBuilder()
            .update(Agent)
            .set({ reportsTo: null })
            .where('"reportsToId" IN (:...ids)', { ids: autoAgentIds })
            .execute();

          // Delete agent_actions for these agents
          await queryRunner.manager
            .createQueryBuilder()
            .delete()
            .from('agent_actions')
            .where('"agentId" IN (:...ids)', { ids: autoAgentIds })
            .execute();

          // Delete the agents
          await queryRunner.manager.delete(Agent, autoAgentIds);
        }
      }

      await queryRunner.commitTransaction();

      logger.info('Session deleted successfully', {
        sessionId: projectId,
        taskCount: taskIds.length,
      });

      // Emit WebSocket event
      emitToWorkspace(workspaceId, 'session_deleted', { sessionId: projectId });

      return { success: true };
    } catch (error) {
      // Only rollback if transaction is still active (not already rolled back for 404/403)
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      logger.error('Delete session error', {
        sessionId,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Re-generate suggestions for an existing session on load.
   * Reconstructs specialistOutputs from the last round's agent messages and calls generateSuggestions.
   */
  static async regenerateSuggestionsForSession(sessionId: string, userId: string): Promise<void> {
    const projectRepo = AppDataSource.getRepository(Project);
    const chatRepo = AppDataSource.getRepository(UserAgentChat);

    const session = await projectRepo.findOne({
      where: { id: sessionId },
      relations: ['workspace'],
    });
    if (!session) throw new Error('Session not found');
    if ((session.workspace as any).ownerId !== userId) throw new Error('Access denied');

    const workspaceId = (session.workspace as any).id;

    // Get the last user message to use as context
    const lastUserMessage = await chatRepo.findOne({
      where: { projectId: sessionId, senderType: 'user' },
      order: { timestamp: 'DESC' },
    });
    if (!lastUserMessage) return; // No messages yet — nothing to suggest

    // Get agent messages from the last round (after the last user message)
    const agentMessages = await chatRepo.find({
      where: {
        projectId: sessionId,
        senderType: 'agent',
        timestamp: MoreThan(lastUserMessage.timestamp),
      },
      relations: ['agent'],
      order: { timestamp: 'ASC' },
    });

    if (agentMessages.length === 0) return; // No deliverables yet

    const specialistOutputs = agentMessages.map(m => ({
      agentName: m.agent?.name || 'Unknown',
      agentRole: m.agent?.role || 'unknown',
      content: m.content || '',
      cardData: m.cardData || {},
      cardType: m.cardType || undefined,
    }));

    await SessionService.generateSuggestions(
      sessionId,
      workspaceId,
      specialistOutputs,
      lastUserMessage.content || '',
    );
  }

  /**
   * Generate proactive follow-up suggestions after all agents complete deliverables.
   * Uses Gemini Flash to analyze deliverable outputs and suggest contextual next steps.
   * Emits suggestions via WebSocket — never persisted to DB.
   */
  private static async generateSuggestions(
    sessionId: string,
    workspaceId: string,
    specialistOutputs: Array<{ agentName: string; agentRole: string; content: string; cardData: any; cardType?: string }>,
    userMessageContent: string,
  ): Promise<void> {
    const startTime = Date.now();
    try {
      if (specialistOutputs.length === 0) return;

      const chatRepo = AppDataSource.getRepository(UserAgentChat);
      const projectRepo = AppDataSource.getRepository(Project);

      // Get project name for context
      const session = await projectRepo.findOne({ where: { id: sessionId }, select: ['name'] });
      const projectName = session?.name || 'the user\'s project';

      // Determine session depth (round number)
      const roundNumber = await chatRepo.count({
        where: { projectId: sessionId, senderType: 'user' },
      });

      // Gather already-covered topics from all agent messages in this session
      const existingAgentMessages = await chatRepo.find({
        where: { projectId: sessionId, senderType: 'agent' },
        select: ['cardType', 'content'],
      });
      const coveredTopics = existingAgentMessages
        .filter(m => m.cardType)
        .map(m => m.cardType)
        .filter((v, i, a) => a.indexOf(v) === i);

      // Build compact deliverable summaries
      const deliverableSummaries = specialistOutputs.map(o => {
        const summary = o.content?.slice(0, 150) || '';
        const scores = o.cardData?.overallScore || o.cardData?.validationScore || o.cardData?.score;
        const scoreStr = scores ? ` (Score: ${scores})` : '';
        return `- ${o.cardType || 'unknown'} by ${o.agentName}${scoreStr}: ${summary}`;
      }).join('\n');

      // Gather recent chat history for context (last 6 user+agent messages)
      const recentMessages = await chatRepo.find({
        where: { projectId: sessionId },
        order: { timestamp: 'DESC' },
        take: 6,
        select: ['senderType', 'content', 'timestamp'],
      });
      const chatHistorySummary = recentMessages
        .reverse()
        .map(m => `[${m.senderType}]: ${(m.content || '').slice(0, 200)}`)
        .join('\n');

      // Determine session type hint
      let sessionTypeHint = 'new_idea';
      const hasExistingProduct = specialistOutputs.some(o =>
        o.cardData?.productContext?.sessionMode === 'existing_product' ||
        o.cardData?.sessionMode === 'existing_product'
      );
      if (hasExistingProduct) sessionTypeHint = 'existing_product';

      // Depth instruction
      let depthInstruction: string;
      if (roundNumber <= 2) {
        depthInstruction = 'This is an early round — suggest BROAD STRATEGIC research (market analysis, competitor landscape, target audience, validation).';
      } else if (roundNumber <= 4) {
        depthInstruction = 'This is a mid-session — suggest FOCUSED ANALYSIS that builds on existing findings (deep-dive into specific competitors, segment analysis, feature prioritization).';
      } else {
        depthInstruction = 'This is a deep session — suggest TACTICAL IMPLEMENTATION actions (wireframe a specific page, draft a pitch deck, create a pricing strategy, design a go-to-market plan).';
      }

      const prompt = `Generate exactly 3 short follow-up suggestions for a user researching "${projectName}".

EMOTIX PLATFORM CONTEXT (important — suggestions must be grounded in what the platform can actually do):
Emotix is an AI-powered startup research platform. It has specialized agents (Marketing Specialist, Product Manager, UX Designer, Data Analyst, etc.) that produce deliverables like market analysis, competitor research, personas, wireframes, journey maps, and pitch decks.
Available integrations the user can connect: Google Analytics, Jira, Meta Ads. There are NO other integrations (no Asana, no Mixpanel, no Hotjar, no Slack, no Trello, no HubSpot, etc.).
NEVER suggest connecting or using an integration that doesn't exist in the platform.
Suggestions should be things the user can actually DO in this chat — send as a follow-up message that agents can act on.

RECENT CHAT HISTORY:
${chatHistorySummary}

USER'S LATEST MESSAGE: ${userMessageContent.slice(0, 300)}

LATEST DELIVERABLES:
${deliverableSummaries}

SESSION TYPE: ${sessionTypeHint} | ROUND: ${roundNumber}
${depthInstruction}

COVERED (skip these): ${coveredTopics.join(', ') || 'None'}

RULES:
- NEVER mention "Emotix" — always refer to the project as "${projectName}" or "your project"
- Keep each suggestion VERY SHORT: 5-10 words max. Like a button label, not a sentence
- Reference specific data/scores/findings from deliverables and chat history when possible
- Each suggestion = a sendable message (as if the user is typing it in the chat)
- Do NOT be generic — be specific to this project's actual findings and conversation context
- NEVER suggest integrations, tools, or platforms that don't exist in Emotix (only Google Analytics, Jira, Meta Ads)
- Suggestions should build on what was ALREADY discussed, not repeat it

Return JSON:
{
  "suggestions": [
    { "text": "short sendable message", "rationale": "why", "category": "strategic|tactical|analytical|creative" }
  ]
}`;

      const response = await UnifiedAIService.complete({
        taskTitle: 'Generate Follow-Up Suggestions',
        taskDescription: 'Produce contextual next-step suggestions based on session deliverables',
        userPrompt: prompt,
        systemPrompt: 'You are a fast suggestion generator. Return ONLY valid JSON. No markdown fences.',
        forceModel: 'gemini-flash',
        priority: 'speed',
        jsonMode: true,
      });

      // Parse and validate
      const { SuggestionResponseSchema } = require('../schemas/suggestion.schemas');
      let parsed: any;
      try {
        const raw = typeof response === 'string' ? response : response?.content || JSON.stringify(response);
        const cleaned = raw.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        logger.warn('Failed to parse suggestion response', { sessionId });
        return;
      }

      // Truncate fields before validation to prevent silent failures
      if (parsed?.suggestions && Array.isArray(parsed.suggestions)) {
        parsed.suggestions = parsed.suggestions.map((s: any) => ({
          ...s,
          text: typeof s.text === 'string' ? s.text.slice(0, 200) : s.text,
          rationale: typeof s.rationale === 'string' ? s.rationale.slice(0, 500) : s.rationale,
        }));
      }

      const validated = SuggestionResponseSchema.safeParse(parsed);
      if (!validated.success) {
        logger.warn('Suggestion response failed validation', { sessionId, errors: validated.error.issues });
        return;
      }

      // Add IDs to suggestions
      const suggestions = validated.data.suggestions.map((s: any, i: number) => ({
        id: `sug_${Date.now()}_${i}`,
        text: s.text,
        rationale: s.rationale,
        category: s.category,
      }));

      // Emit to frontend
      emitToWorkspace(workspaceId, 'session:suggestions', {
        sessionId,
        suggestions,
        roundNumber,
      });

      logger.info('Suggestions generated', {
        sessionId,
        roundNumber,
        suggestionCount: suggestions.length,
        latencyMs: Date.now() - startTime,
        categories: suggestions.map((s: any) => s.category),
      });
    } catch (err) {
      logger.warn('Suggestion generation failed', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - startTime,
      });
    }
  }
}
