/**
 * Deliverable Registry
 *
 * Maps card types to the tools required to produce them and provides
 * prompt suffix templates for each deliverable type.
 *
 * This is the single source of truth for "what tools does a card type need"
 * and "what prompt instructions produce this card type". Used by the dynamic
 * session pipeline (028) to assign deliverables to agents per-session.
 */

// ── Card Type → Required Tools ───────────────────────────────────────────

export const CARD_TYPE_TOOL_MAP: Record<string, string[]> = {
  persona_profile: ['create_persona', 'web_search'],
  journey_map: ['create_journey_map', 'web_search'],
  wireframe: ['create_wireframe'],
  competitor_landscape: ['research_competitors', 'analyze_competitors', 'web_search'],
  comparison_matrix: ['create_comparison_matrix', 'web_search'],
  strategy_insight: ['web_search'],
  swot_analysis: ['create_swot_analysis', 'web_search'],
  flowchart: ['create_flowchart', 'web_search'],
  erd_diagram: ['create_erd', 'web_search'],
  data_chart: ['visualize_data', 'web_search'],
  market_data: ['predict_industry_trends', 'web_search'],
  monetization_analysis: ['web_search'],
  business_model_canvas: ['create_business_model_canvas', 'web_search'],
  validation_report: ['validate_market', 'web_search'],
  product_validation: ['web_search'],
};

// ── Card Type → Requires Web Search ──────────────────────────────────────
export const CARD_TYPE_REQUIRES_WEB_SEARCH: Record<string, boolean> = {
  competitor_landscape: true,
  comparison_matrix: true,
  market_data: true,
  monetization_analysis: true,
  persona_profile: false,
  wireframe: false,
  journey_map: false,
  flowchart: false,
  erd_diagram: false,
  strategy_insight: false,
  swot_analysis: false,
  data_chart: false,
  business_model_canvas: false,
  validation_report: true,
};

// ── Card Type → Prompt Suffix Template ───────────────────────────────────

export const CARD_TYPE_PROMPT_TEMPLATES: Record<string, string> = {
  persona_profile: `Create 2-3 distinct user personas with different demographics, goals, and pain points.

Base personas on market research findings from prior agents or web search. Avoid generic archetypes. Each persona's demographics and pain points should reflect the specific industry and target market of the user's prompt.

PERSONA RULES: Every persona MUST include a 'bio' field: 1-2 sentences (15-50 words) describing their background, daily context, and relationship to the product category. Do NOT leave bio empty.
PERSONA DIVERSITY: At least 2 MUST represent meaningfully different market segments (age gap 10+ years, different professional contexts, or different usage motivations).
PERSONA QUALITY: Each persona MUST include at least 2 pain points and goals that reference specific market dynamics. Do NOT use generic names like "Emily the Busy Professional" — use names and roles specific to the target industry.
EVIDENCE GROUNDING (CRITICAL): If real market evidence is provided below (complaints, discussions, reviews), you MUST:
  - Quote or paraphrase at least 1 real complaint per persona in their pain points
  - Reference specific products, tools, or competitors mentioned in the evidence
  - Use realistic job titles and contexts from the evidence (e.g., if evidence mentions "engineering managers at 50-person startups", use that, not generic "Tech Professional")
  - Each persona's quote MUST sound like it came from a real person in the evidence, not a marketing template
  - Do NOT use alliterative names (e.g., "Developer David", "Manager Maria") — use natural-sounding names`,

  journey_map: `Create a customer journey map for the primary persona showing touchpoints, emotions, and opportunities.

JOURNEY MAP RULES: Every stage MUST have at least 1 painPoint and 1 opportunity. Even positive stages have potential friction. Never return empty painPoints or opportunities arrays.`,

  wireframe: `Create wireframes for the product's core screens.

WIREFRAME RULES: Components MUST be objects with 'type' and 'label' (display name). Do NOT return plain strings.
Supported component types (18 total): header, navigation, button, text-block, form-input, image-placeholder, card, card-grid, list, search, hero, footer, tab-bar, toggle, dropdown, avatar, divider, modal.
Use ONLY these types. If a UI element does not match, pick the closest type.

LAYOUT DESCRIPTION: The 'layoutDescription' field MUST be a layout hint keyword describing the overall page structure. Use one of: "single-column", "two-column", "sidebar-left", "sidebar-right", or "stacked". The frontend renders visual wireframes deterministically from component data — ASCII diagrams are NOT needed.

COMPONENT DENSITY: MINIMUM 6 components per screen. Labels MUST be project-specific, not generic (e.g., 'Recipe Search with Dietary Filters' not 'Search Bar', 'Producer Rating Cards' not 'Card Grid').

MULTI-SCREEN REQUIREMENT: Analyze the user's prompt carefully:
- If it describes an app, platform, marketplace, SaaS product, or multi-step flow, you MUST call create_wireframe at least 3 times with different pageName values covering key screens (e.g., 'Homepage', 'Search Results', 'User Profile', 'Dashboard', 'Checkout').
- If it describes a single page or feature (e.g., 'Design a login page'), call create_wireframe once.
- Use descriptive page names — never generic names like 'Screen 1'.

DEVICE TYPE: The correct device type for wireframes will be determined by the system based on the project type. Follow the device type instructions provided in the system prompt.`,

  competitor_landscape: `Produce a comprehensive competitive analysis with 5+ competitors including their pricing, strengths, weaknesses, and market position.

You MUST use web_search BEFORE generating competitor data. Do NOT fabricate competitor names, pricing, or features. If web search returns no results, state 'No data found' rather than inventing information.

CRITICAL COMPETITOR DATA RULES:
- Every competitor MUST have: name (full company name), description (1-2 sentences), at least 2 strengths, at least 2 weaknesses, pricing info, and marketPosition.
- Include 5-7 competitors total. 5 is the absolute minimum.
- Do NOT include competitors with fragment names.
- All pricing MUST come from web search results — do NOT estimate or guess pricing.
COMPETITOR DISCOVERY: Try multiple search queries if initial results return fewer than 5 competitors.`,

  comparison_matrix: `Produce a feature comparison matrix showing how the user's product idea compares to competitors.

COMPARISON MATRIX RULE: The user's product is an IDEA that does NOT exist yet. ALL features for the user's product MUST be rated as "planned" — NEVER use "full" or checkmarks for the user's product. Only real existing competitors should have "full"/"partial"/"none" ratings.`,

  strategy_insight: `Produce strategic analysis with 3-5 distinct strategy points.

STRATEGY INSIGHT QUALITY:
- Each point: title + 1-sentence actionable recommendation (15-30 words max). Include a specific number or metric.
- Each point MUST reference at least one competitor by name from your research.
- Each point MUST include a concrete, measurable recommendation.
- Summary: 1 sentence (max 25 words) with a specific strategic direction.
- Do NOT produce generic advice — cite specific data.

METRIC REQUIREMENT: Each strategy point MUST include at least one specific number.
Examples of good metrics: "capture 15% market share in 12 months", "reduce CAC below $25", "achieve 40% Month-1 retention".
Examples of BAD strategy points (DO NOT produce these): "focus on user acquisition", "improve retention", "differentiate from competitors".`,

  swot_analysis: `Produce a SWOT analysis covering Strengths, Weaknesses, Opportunities, and Threats for the product idea.

Each quadrant MUST contain at least 3 items grounded in real market data or competitive research.`,

  flowchart: `Produce a system architecture flowchart showing core components and data flow.

Focus EXCLUSIVELY on technical architecture. Use web_search ONLY for technology frameworks and best practices — NOT for competitor or market research.`,

  erd_diagram: `Produce an entity-relationship diagram for the data model with key entities and relationships.

Focus on the core domain entities needed for the product. Include primary keys, foreign keys, and relationship cardinalities.`,

  data_chart: `Produce a data visualization chart showing market trends, segment distribution, or growth projections.

DATA CHART RULES: Values MUST come from tool research results. Include a 'source' field per data point. If no quantitative data is available, use qualitative categories instead of fabricating percentages.`,

  market_data: `Produce a market data overview with market size, growth rate, key segments, and quantitative metrics.

All market size figures and revenue projections MUST cite a source or state 'estimated'. Use web_search to find industry reports and benchmarks.
Use web_search for current market data and predict_industry_trends for forecasting. Ground all numbers in cited sources.
CRITICAL: For each metric object, include a 'source' field. Use the URL from search results if available, the report name (e.g., 'Statista 2026'), or 'AI estimate' if no source found. Example: { "label": "Market Size", "value": "$50B", "source": "https://statista.com/report" }

CRITICAL: Metric values MUST be quantitative — use dollar amounts ('$400B'), percentages ('15.2%'), or growth rates ('6.24% CAGR'). NEVER use qualitative words like 'Increasing', 'Growing', 'Becoming Table Stakes' as metric values. If web search found specific numbers, those numbers MUST appear in the metrics. Prefer web-sourced quantitative data over predict_industry_trends qualitative descriptions.

SUMMARY FIELD: The 'summary' MUST reference at least 1 specific metric value from your data (e.g., "The EdTech market is valued at $187B in 2025, projected to reach $437B by 2033 at 10.8% CAGR"). Do NOT use generic text like 'Market overview' or 'Market data overview' — make the summary informative and specific.

SEGMENTS ARRAY: ALWAYS populate the 'segments' array with 2-4 distinct market segments relevant to the query. Each segment MUST have 'name' and 'description' fields. Example: [{ "name": "Enterprise", "description": "Large organizations with 1000+ employees, representing 45% of market revenue" }, { "name": "SMB", "description": "Small and medium businesses, fastest growing segment at 15% CAGR" }]. Do NOT return an empty segments array.`,

  monetization_analysis: `Produce a monetization and pricing analysis covering revenue models, pricing tiers, and unit economics.

All market size figures and revenue projections MUST cite a source or state 'estimated'. Use web_search to find industry reports, competitor pricing, and benchmarks.
Reference competitor pricing from research. Include specific price points and revenue projections.`,

  business_model_canvas: `Produce a business model canvas covering all 9 building blocks: Key Partners, Key Activities, Key Resources, Value Propositions, Customer Relationships, Channels, Customer Segments, Cost Structure, Revenue Streams.`,

  product_validation: '', // Prompt built inline by SessionService, not from registry

  validation_report: `MANDATORY: You MUST call the validate_market tool with the user's idea as ideaDescription. Do NOT generate text — make a function call to validate_market. It searches Reddit, HN, G2, ProductHunt, App Store, and Crunchbase automatically and returns a scored validation report.`,
};

// ── Specificity Retry Templates (058-content-contextualization) ──────────
// Used by ContentSpecificityValidator when a deliverable fails quality gates.

export const SPECIFICITY_RETRY_TEMPLATES = {
  specificityBoost: (failureReasons: string[]) =>
    `\n\nSPECIFICITY BOOST (your previous output was too generic — fix these issues):
${failureReasons.map(r => `- ${r}`).join('\n')}

You MUST include in your revised output:
- At least 2 specific competitor/product names from the market
- At least 3 specific numbers (market size, growth rate, pricing, user count)
- Real data points, not general advice
- NO generic phrases like "focus on user acquisition" or "build a waitlist"`,

  personaFix: (issues: string[]) =>
    `\n\nPERSONA QUALITY FIX (your previous persona had these issues):
${issues.map(r => `- ${r}`).join('\n')}

You MUST fix:
- Use natural, non-alliterative names (NOT "Developer David" or "Manager Maria")
- Each pain point must reference a real tool, competitor, or user complaint
- Quotes must sound like real frustrated users, not marketing copy
- NO buzzwords like "seamless", "revolutionary", "cutting-edge" in quotes`,

  evidenceCite: (evidenceItems: string[]) =>
    `\n\nEVIDENCE CITATION REQUIRED (your output doesn't reference enough real evidence):
You MUST naturally work at least 2 of these into your analysis:
${evidenceItems.slice(0, 5).map((item, i) => `${i + 1}. ${item}`).join('\n')}

Cite them by name in your text — don't just list them separately.`,
};

// ── All Known Card Types ─────────────────────────────────────────────────

export const ALL_CARD_TYPES = Object.keys(CARD_TYPE_TOOL_MAP);

// ── Default Deliverable Plans by Intent ──────────────────────────────────

export const DEFAULT_DELIVERABLE_PLANS: Record<string, string[]> = {
  broad_exploration: [
    'persona_profile', 'journey_map', 'wireframe',
    'competitor_landscape', 'comparison_matrix', 'strategy_insight',
    'market_data', 'monetization_analysis', 'data_chart',
  ],
  competitive_analysis: [
    'competitor_landscape', 'comparison_matrix', 'strategy_insight',
  ],
  user_research: [
    'persona_profile', 'journey_map', 'wireframe',
  ],
  product_design: [
    'persona_profile', 'wireframe', 'journey_map',
  ],
  go_to_market: [
    'strategy_insight', 'comparison_matrix', 'market_data',
  ],
  technical_architecture: [
    'flowchart', 'erd_diagram',
  ],
  market_validation: ['validation_report'],
  follow_up: [], // Determined dynamically
};

// ── Prompt-Type-Specific Default Plans ───────────────────────────────────
// Override intent-based defaults when promptType is available
export const PROMPT_TYPE_DELIVERABLE_PLANS: Record<string, string[]> = {
  b2b_saas: [
    'competitor_landscape', 'comparison_matrix', 'market_data',
    'strategy_insight', 'persona_profile',
  ],
  consumer_app: [
    'persona_profile', 'journey_map', 'wireframe',
    'competitor_landscape', 'strategy_insight', 'monetization_analysis',
    'market_data',
  ],
  marketplace: [
    'persona_profile', 'competitor_landscape', 'comparison_matrix',
    'wireframe', 'monetization_analysis', 'strategy_insight',
    'market_data',
  ],
  technical: [
    'flowchart', 'erd_diagram',
  ],
};
