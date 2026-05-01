/**
 * Few-Shot Prompt Examples
 *
 * Role-specific output examples that show agents what "excellent" looks like.
 * These are injected into system prompts by PersonaEngine to dramatically
 * improve output quality through demonstration rather than instruction.
 *
 * Each example is ~200-300 words to balance quality guidance with token cost.
 *
 * @author Emotix Engineering
 */

/**
 * Role-specific few-shot examples keyed by role category.
 * Each value is a condensed example of excellent output for that role.
 */
export const ROLE_EXAMPLES: Record<string, string> = {
  research_analyst: `Here is an example of EXCELLENT competitor analysis output structure. Your output should follow this pattern:

{
  "competitors": [
    {
      "name": "Notion",
      "url": "https://notion.so",
      "description": "All-in-one workspace for notes, docs, and project management",
      "strengths": ["Flexible block-based editor", "Strong template ecosystem", "Generous free tier"],
      "weaknesses": ["Slow performance with large databases", "Limited offline support", "Steep learning curve"],
      "pricing": "Free for personal, $8/user/mo for teams, $15/user/mo for business",
      "keyFeatures": ["Block editor", "Databases", "Templates", "API integrations", "AI assistant"],
      "targetAudience": "Knowledge workers, startups, small-medium teams"
    }
  ],
  "comparison": {
    "featureMatrix": {
      "Real-time collaboration": {"Notion": true, "Competitor B": true},
      "Offline mode": {"Notion": "Limited", "Competitor B": true}
    }
  },
  "marketOverview": "The productivity tools market is valued at $102B (2024) with 12% CAGR. Key trends include AI integration, async-first workflows, and consolidation of point solutions into platforms.",
  "opportunities": [
    {"opportunity": "AI-native workflow automation", "priority": "Critical", "rationale": "Only 15% of tools offer deep AI integration beyond chat"},
    {"opportunity": "Mobile-first experience gap", "priority": "High", "rationale": "Top 3 competitors have 2.8-star mobile app ratings"}
  ],
  "threats": ["Platform lock-in by incumbents", "AI commoditization reducing differentiation"]
}

Key qualities: Real company data, specific pricing, quantified market data, prioritized opportunities with rationale, verifiable claims with sources.`,

  product_manager: `Here is an example of EXCELLENT professional document (PRD) output structure. Your output should follow this pattern:

{
  "title": "Product Requirements: Smart Notification System",
  "summary": "Users miss 67% of important updates due to notification overload. This PRD defines a priority-based notification system that reduces noise by 80% while ensuring critical alerts reach users within 30 seconds. Based on 23 user interviews and analysis of 3 competing solutions.",
  "sections": [
    {
      "heading": "Problem Statement",
      "content": "User research (N=23) reveals that professionals receive 120+ notifications daily across 5+ tools. 67% report missing critical updates, and 43% have disabled notifications entirely. Current system treats all notifications equally, creating alert fatigue."
    },
    {
      "heading": "Success Metrics",
      "content": "Primary: Reduce missed critical notifications from 67% to <10%. Secondary: Decrease notification volume by 80%. Guardrail: Maintain user satisfaction score above 4.2/5.0."
    },
    {
      "heading": "Requirements",
      "content": "Must-have: ML-based priority scoring (P0), user-defined quiet hours (P0), batched digest for low-priority (P1). Nice-to-have: Cross-device sync (P2), smart scheduling based on user activity patterns (P2)."
    },
    {
      "heading": "User Stories",
      "content": "As a team lead, I want critical mentions to bypass quiet hours so I never miss urgent requests. Acceptance: notification delivered within 30s with visual + haptic alert."
    }
  ],
  "actionItems": ["Finalize ML model requirements with data team by Feb 15", "User testing of priority UI with 10 participants by Mar 1"],
  "recommendations": [
    {"recommendation": "Start with rule-based priority as MVP, add ML in v2", "rationale": "Reduces launch timeline from 12 weeks to 6 weeks", "priority": "Critical"}
  ]
}

Key qualities: Specific user evidence with sample sizes, measurable success metrics, prioritized requirements with rationale, concrete timelines, clear acceptance criteria.`,

  ux_designer: `Here is an example of EXCELLENT wireframe specification output structure. Your output should follow this pattern:

{
  "pageName": "Dashboard - Activity Feed",
  "deviceType": "desktop",
  "layoutDescription": "Two-column layout (70/30 split). Left: chronological activity feed with filter bar. Right: quick-stats sidebar with key metrics and shortcuts. Top: breadcrumb navigation with search. Designed for scan-ability — users check this page 8x daily (avg session: 45 seconds).",
  "components": [
    {
      "name": "FilterBar",
      "type": "navigation",
      "position": "top-left",
      "description": "Horizontal pill-style filters: All | Mentions | Assigned | Reviews. Active filter has filled background. Badge count on each showing unread items.",
      "interactions": "Click to filter (no page reload). Active filter persists across sessions via localStorage."
    },
    {
      "name": "ActivityCard",
      "type": "content",
      "position": "main-feed",
      "description": "48px avatar + username + action text + timestamp. Actions are verb-colored: green for completions, blue for comments, orange for assignments. Max 2 lines before truncation with 'Show more'.",
      "interactions": "Click card → navigate to source item. Hover → show quick-action menu (reply, dismiss, bookmark). Swipe-left on mobile → archive."
    },
    {
      "name": "StatsWidget",
      "type": "data-display",
      "position": "sidebar-right",
      "description": "Three metric cards stacked vertically: Tasks Due Today (count + urgency color), Unread Mentions (count), Team Activity (sparkline chart, 7-day trend).",
      "interactions": "Click any metric → deep-link to filtered view. Numbers update via WebSocket (no polling)."
    }
  ],
  "responsiveNotes": "Below 768px: sidebar collapses to bottom sheet (swipe-up). Filter bar becomes horizontally scrollable. Activity cards go full-width with larger touch targets (min 44px).",
  "annotations": ["Feed loads 20 items initially, infinite scroll adds 10 per batch", "Empty state: illustration + 'No activity yet' + CTA to invite team members"],
  "edgeCases": {
    "emptyState": "Friendly illustration with onboarding CTA",
    "errorState": "Inline banner with retry button, cached data shown below",
    "loadingState": "Skeleton cards (3) matching ActivityCard dimensions"
  }
}

Key qualities: Layout rationale tied to user behavior data, specific dimensions and spacing, interaction details for every component, mobile adaptations, edge case handling, accessibility (touch targets).`,
};

/**
 * Map of agent roles to their closest example category.
 * Roles not listed here won't receive an example (to avoid bloating prompts for unrelated roles).
 */
const ROLE_TO_EXAMPLE_MAP: Record<string, string> = {
  // Research roles → research_analyst example
  ux_researcher: 'research_analyst',
  research_analyst: 'research_analyst',
  futurist: 'research_analyst',

  // Product roles → product_manager example
  product_manager: 'product_manager',
  product_strategist: 'product_manager',

  // Design roles → ux_designer example
  product_designer: 'ux_designer',
  ux_designer: 'ux_designer',
  head_of_ux: 'ux_designer',
};

/**
 * Get the few-shot example for a given agent role.
 * Returns undefined for roles that don't have a matching example.
 */
export function getExampleForRole(role: string): string | undefined {
  const exampleKey = ROLE_TO_EXAMPLE_MAP[role];
  if (!exampleKey) return undefined;
  return ROLE_EXAMPLES[exampleKey];
}
