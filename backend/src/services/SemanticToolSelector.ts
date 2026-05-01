/**
 * 🧠 Semantic Tool Selector
 * 
 * AI-powered tool selection that understands task INTENT, not just keywords.
 * 
 * Examples of what this handles:
 * - "Build a user profile for our target audience" → create_persona (no "persona" keyword!)
 * - "Understand how users feel during checkout" → create_journey_map (emotional journey)
 * - "See what competitors are doing" → research_competitors (no explicit "research" keyword)
 * - "Make a diagram showing app sections" → create_information_architecture
 * 
 * This replaces fragile keyword matching with semantic understanding.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ChatCompletionTool } from 'openai/resources/chat/completions';
import { CATEGORY_TOOL_MAP } from './ResearchToolRegistry';

/**
 * 🚫 ROLE-TOOL BLACKLIST (Enterprise-Grade Guard Rails)
 * 
 * Physically removes irrelevant tools from the prompt based on agent role.
 * This prevents wrong tool selection regardless of AI reasoning.
 * 
 * Example: Marketing Specialist should NEVER have access to create_wireframe
 */
export const ROLE_TOOL_BLACKLIST: Record<string, string[]> = {
  // Marketing specialists should not create UI designs
  'marketing_specialist': ['create_wireframe', 'create_ui_design', 'create_erd', 'create_information_architecture'],
  'digital_marketer': ['create_wireframe', 'create_ui_design', 'create_erd', 'create_information_architecture'],
  'growth_specialist': ['create_wireframe', 'create_ui_design', 'create_erd', 'create_information_architecture'],
  
  // QA engineers should use test plans, not flowcharts for test strategies
  'qa_engineer': ['create_flowchart', 'create_wireframe', 'create_ui_design'],
  'quality_assurance': ['create_flowchart', 'create_wireframe', 'create_ui_design'],
  'test_engineer': ['create_flowchart', 'create_wireframe', 'create_ui_design'],
  
  // Business Analysts should not create visual designs
  'business_analyst': ['create_wireframe', 'create_ui_design', 'create_persona'],
  
  // Copywriters should not create visual content
  'copywriter': ['create_wireframe', 'create_ui_design', 'create_erd', 'create_flowchart'],
  'content_writer': ['create_wireframe', 'create_ui_design', 'create_erd', 'create_flowchart'],
  
  // Data analysts should not create UI designs
  'data_analyst': ['create_wireframe', 'create_ui_design', 'create_persona'],
};

/**
 * 🔧 Filter tools based on agent role
 * Removes blacklisted tools to prevent wrong selection
 */
export function filterToolsByRole(
  tools: ChatCompletionTool[],
  agentRole?: string
): ChatCompletionTool[] {
  if (!agentRole) return tools;
  
  const roleKey = agentRole.toLowerCase().replace(/ /g, '_');
  const blacklist = ROLE_TOOL_BLACKLIST[roleKey] || [];
  
  if (blacklist.length === 0) return tools;
  
  const filtered = tools.filter(tool => {
    const toolName = tool.function?.name || '';
    const isBlacklisted = blacklist.includes(toolName);
    
    if (isBlacklisted) {
      logger.debug('🚫 Tool filtered by role blacklist', {
        agentRole,
        tool: toolName,
      });
    }
    
    return !isBlacklisted;
  });
  
  logger.info('🔒 Role-based tool filtering applied', {
    agentRole,
    originalCount: tools.length,
    filteredCount: filtered.length,
    removedTools: blacklist.filter(t => tools.some(tool => tool.function?.name === t)),
  });
  
  return filtered;
}

interface ToolSelectionResult {
  selectedTool: string;
  confidence: 'high' | 'medium' | 'low';
  reasoning: string;
  alternativeTools?: string[];
}

interface ToolDescription {
  name: string;
  purpose: string;
  bestFor: string[];
  notFor: string[];
}

/**
 * Comprehensive tool descriptions for AI understanding
 */
const TOOL_DESCRIPTIONS: ToolDescription[] = [
  {
    name: 'create_persona',
    purpose: 'Create detailed user personas/profiles representing target users',
    bestFor: [
      'Understanding who the users are',
      'Creating user archetypes or profiles',
      'Defining target audience characteristics',
      'Building fictional user representations',
      'Documenting user demographics, goals, and pain points',
      'Creating empathy maps for users',
    ],
    notFor: [
      'Actually talking to users (use interview)',
      'Collecting user feedback (use survey)',
      'Mapping user journeys (use journey map)',
    ],
  },
  {
    name: 'conduct_ai_interview',
    purpose: 'Simulate user interviews to gather qualitative insights',
    bestFor: [
      'Having conversations with simulated users',
      'Gathering qualitative feedback',
      'Understanding user motivations and feelings',
      'Exploring user problems in depth',
      'Discovering user needs through dialogue',
    ],
    notFor: [
      'Creating user profiles/personas (use persona)',
      'Quantitative data collection (use survey)',
      'Visualizing user journeys (use journey map)',
    ],
  },
  {
    name: 'create_ai_survey',
    purpose: 'Create and conduct surveys for quantitative user research',
    bestFor: [
      'Collecting structured feedback from multiple users',
      'Gathering quantitative data',
      'Creating questionnaires',
      'Measuring user satisfaction',
      'Collecting ratings and scores',
      'Creating interview guides with structured questions',
    ],
    notFor: [
      'Deep qualitative exploration (use interview)',
      'Creating user profiles (use persona)',
    ],
  },
  {
    name: 'create_journey_map',
    purpose: 'Visualize the user experience across touchpoints over time',
    bestFor: [
      'Mapping user experience from start to finish',
      'Understanding emotional highs and lows',
      'Identifying pain points in user flow',
      'Visualizing touchpoints and interactions',
      'Documenting the customer experience',
      'Understanding how users feel during a process',
    ],
    notFor: [
      'Technical process flows (use flowchart)',
      'UI screen designs (use wireframe)',
      'Site structure (use IA)',
    ],
  },
  {
    name: 'create_wireframe',
    purpose: 'Create LOW-FIDELITY, grayscale structural layouts for early-stage design exploration. Simple boxes, lines, and placeholders. NO colors, NO styling, NO visual polish.',
    bestFor: [
      'Tasks EXPLICITLY requesting "wireframe" or "low-fidelity"',
      'Early-stage layout exploration before visual treatment',
      'Focusing ONLY on structure, hierarchy, and component placement',
      'Creating quick structural iterations for internal discussion',
      'When task says "layout sketch", "rough mockup", "structure only"',
      'Grayscale, monochrome, or structural-only design needs',
    ],
    notFor: [
      'ANY task saying "design [screen]" without "wireframe" keyword (use create_ui_design)',
      'Tasks requesting "UI design", "interface design", "app design" (use create_ui_design)',
      'Production-ready visual designs (use create_ui_design)',
      'Client-facing mockups requiring visual polish (use create_ui_design)',
      'High-fidelity or polished designs (use create_ui_design)',
      'When colors, styling, or visual aesthetics are mentioned (use create_ui_design)',
      'Default choice for design tasks (use create_ui_design unless wireframe explicitly requested)',
      'Strategies, plans, marketing documents (use generate_professional_response)',
      'Written reports or documentation (use generate_professional_response)',
    ],
  },
  {
    name: 'create_ui_design',
    purpose: 'Create HIGH-FIDELITY, production-ready user interface designs with full visual polish: colors, typography, shadows, gradients, modern aesthetics. Shows how the interface will ACTUALLY look.',
    bestFor: [
      'Tasks saying "design [screen/page]" (e.g., "design login screen", "design dashboard")',
      'Tasks requesting "UI design", "interface design", "app design", "mobile design"',
      'Creating visually polished, production-ready designs',
      'Designs that show how the interface will actually look (with colors and styling)',
      'Stakeholder presentation or client review requiring visual polish',
      'Building design system components with full visual treatment',
      'Development handoff requiring visual specifications',
      'When visual design quality beyond basic structure is needed',
      'Creating designs suitable for Figma import',
      'DEFAULT choice for ANY design task unless wireframe is explicitly requested',
    ],
    notFor: [
      'Tasks EXPLICITLY requesting "wireframe" or "low-fidelity" (use create_wireframe)',
      'Low-fidelity layouts (use create_wireframe)',
      'Early-stage layout exploration without visual treatment (use create_wireframe)',
      'Simple structural mockups without colors/styling (use create_wireframe)',
      'When task explicitly says "structure only" or "no styling" (use create_wireframe)',
      'Strategic plans or text documents (use generate_professional_response)',
      'Written content creation (use generate_professional_response)',
    ],
  },
  {
    name: 'create_flowchart',
    purpose: 'Create process diagrams with decision points and branches',
    bestFor: [
      'Mapping complex processes with decisions',
      'Visualizing checkout/registration flows',
      'Creating decision trees',
      'Documenting business processes',
      'Showing error handling paths',
      'Mapping workflows with multiple branches',
      // ✅ ADDED: Onboarding and authentication flows
      'Designing user onboarding flows',
      'Creating signup and registration processes',
      'Visualizing login and authentication flows',
      'Mapping user profile setup flows',
      'Creating account creation workflows',
      'Designing multi-step form flows',
    ],
    notFor: [
      'Simple navigation flows (use user flow)',
      'UI designs (use wireframe)',
      'User emotional journeys (use journey map)',
    ],
  },
  {
    name: 'create_user_flow',
    purpose: 'Create simple navigation flows showing screen sequences',
    bestFor: [
      'Mapping simple navigation paths',
      'Showing screen-to-screen flows',
      'Visualizing basic user paths',
      'Creating simple flow diagrams',
    ],
    notFor: [
      'Complex processes with decisions (use flowchart)',
      'Emotional journeys (use journey map)',
      'UI designs (use wireframe)',
    ],
  },
  {
    name: 'create_erd',
    purpose: 'Create professional Entity-Relationship Diagrams (ERD) for database schema design',
    bestFor: [
      'Database schema design',
      'Data modeling with tables and relationships',
      'Entity-relationship diagrams',
      'Backend architecture planning',
      'Designing database structure',
      'Visualizing table relationships',
      'Creating data models with primary/foreign keys',
    ],
    notFor: [
      'Process flows (use flowchart)',
      'UI designs (use wireframe)',
      'User journeys (use journey map)',
      'Application architecture (use information architecture)',
    ],
  },

  {
    name: 'create_information_architecture',
    purpose: 'Design site/app structure and content hierarchy',
    bestFor: [
      'Organizing app or website structure',
      'Creating content hierarchy',
      'Designing navigation structure',
      'Planning site maps',
      'Organizing sections and pages',
      'Structuring information and content',
    ],
    notFor: [
      'UI screen designs (use wireframe)',
      'Process flows (use flowchart)',
      'User journeys (use journey map)',
    ],
  },
  {
    name: 'create_mind_map',
    purpose: 'Brainstorm and organize ideas visually',
    bestFor: [
      'Brainstorming sessions',
      'Organizing ideas and concepts',
      'Exploring topics visually',
      'Creating concept maps',
      'Ideation and creative exploration',
    ],
    notFor: [
      'Structured site hierarchy (use IA)',
      'Process flows (use flowchart)',
      'User journeys (use journey map)',
    ],
  },
  {
    name: 'visualize_data',
    purpose: 'Create charts and data visualizations',
    bestFor: [
      'Creating charts (bar, line, pie)',
      'Visualizing metrics and statistics',
      'Displaying quantitative data',
      'Creating data dashboards',
      'Showing trends and comparisons',
    ],
    notFor: [
      'Process diagrams (use flowchart)',
      'User journeys (use journey map)',
      'Concept exploration (use mind map)',
    ],
  },
  {
    name: 'analyze_competitors',
    purpose: 'Analyze specific known competitors in detail',
    bestFor: [
      'Analyzing specific competitor products',
      'Comparing features of known competitors',
      'Benchmarking against named competitors',
      'Studying competitor strategies',
    ],
    notFor: [
      'Discovering unknown competitors (use research_competitors)',
      'Creating comparison tables (use comparison matrix)',
    ],
  },
  {
    name: 'research_competitors',
    purpose: 'Discover and research competitors in a market',
    bestFor: [
      'Finding competitors in a space',
      'Discovering market players',
      'Exploring competitive landscape',
      'Identifying who else is in the market',
      'Researching what competitors exist',
    ],
    notFor: [
      'Analyzing specific known competitors (use analyze_competitors)',
      'Creating comparison tables (use comparison matrix)',
    ],
  },
  {
    name: 'create_heuristic_evaluation',
    purpose: 'Evaluate usability using expert heuristics (Nielsen\'s 10)',
    bestFor: [
      'Expert usability evaluation',
      'Heuristic analysis of interfaces',
      'UX audits and reviews',
      'Identifying usability issues',
      'Evaluating against best practices',
      'Design critiques and assessments',
      'Checking if design follows best practices',
      'Reviewing interface quality',
    ],
    notFor: [
      'User testing with real users (different method)',
      'Creating designs (use wireframe)',
      'User research (use interview/survey)',
    ],
  },
  {
    name: 'create_comparison_matrix',
    purpose: 'Create feature comparison tables between products/competitors',
    bestFor: [
      'Comparing features side by side',
      'Creating comparison tables',
      'Feature matrices',
      'Product comparisons',
      'Competitive feature analysis',
    ],
    notFor: [
      'Discovering competitors (use research_competitors)',
      'Deep competitor analysis (use analyze_competitors)',
    ],
  },
  {
    name: 'web_search',
    purpose: 'Search the web for real-time information and conduct research.',
    bestFor: [
      'Finding current information online',
      'Researching topics on the web',
      'Gathering external data',
      'Looking up recent trends',
      'Finding articles and resources',
    ],
    notFor: [
      'Creating visual deliverables (UI, wireframes)',
      'User research interviews (use interview/survey)',
      'Creating diagrams or visualizations (use flowchart, journey map)',
      'Strategic planning documents (use generate_professional_response)',
    ],
  },
  {
    name: 'generate_professional_response',
    purpose: 'Create professional TEXT-BASED deliverables like strategies, plans, and recommendations. Use this for non-visual outputs that a human consultant would produce.',
    bestFor: [
      'Marketing campaigns, strategies, and plans',
      'Content strategies and SEO plans',
      'Business recommendations and analysis',
      'Process documentation and guidelines',
      'Policy documents and procedures',
      'Action plans and roadmaps',
      'Training materials and guides',
      'Communication strategies',
      'Support documentation and FAQs',
      'Quality guidelines and standards',
      'Any task that needs TEXT-BASED professional output, not visual design',
      'Strategic planning tasks (marketing, business, content)',
    ],
    notFor: [
      'Visual designs (use create_ui_design or create_wireframe)',
      'Diagrams (use create_flowchart, create_journey_map, create_mind_map)',
      'Data visualizations (use visualize_data)',
      'User research artifacts (use interview/survey/persona tools)',
    ],
  },
  {
    name: 'create_slide_deck',
    purpose: 'Create professional presentation slide decks for research findings or pitch presentations',
    bestFor: [
      'Creating multi-slide presentations',
      'Reporting research findings to stakeholders',
      'Visualizing insights in a slide format',
      'Building presentation decks',
    ],
    notFor: [
      'Single page documents (use generate_professional_response)',
      'Diagrams (use flowchart/journey map)',
    ],
  },
  {
    name: 'create_pitch_deck',
    purpose: 'Create persuasive investor or stakeholder pitch decks',
    bestFor: [
      'Creating startup pitch decks',
      'Persuading investors or management',
      'Telling a compelling product story',
      'Visualizing business value and metrics',
    ],
    notFor: [
      'Neutral research reports (use slide deck)',
      'Technical documentation (use generate_professional_response)',
    ],
  },
  {
    name: 'create_business_model_canvas',
    purpose: 'Visualize a product or company business model using the standard BMC framework',
    bestFor: [
      'Mapping business models',
      'Identifying value propositions and revenue streams',
      'Visualizing key partners and cost structures',
      'Planning product-market fit',
    ],
    notFor: [
      'Process mapping (use flowchart)',
      'Detailed financial plans (use generate_professional_response)',
    ],
  },
  {
    name: 'create_swot_analysis',
    purpose: 'Conduct Strength, Weakness, Opportunity, and Threat (SWOT) analysis',
    bestFor: [
      'Strategic analysis of a product or company',
      'Identifying internal and external factors',
      'Market positioning strategy',
      'Decision making based on capabilities and environment',
    ],
    notFor: [
      'Competitive feature comparison (use comparison matrix)',
      'Persona building (use persona)',
    ],
  },
  {
    name: 'generate_code_component',
    purpose: 'Generate production-ready frontend code components (React/Tailwind)',
    bestFor: [
      'Turning designs into working code',
      'Creating React components',
      'Implementing UI components from specifications',
      'Prototypes that need actual code',
    ],
    notFor: [
      'UI/UX design without code (use ui_design)',
      'Backend logic (unsupported)',
    ],
  },
  {
    name: 'create_site_map',
    purpose: 'Visualize the hierarchical structure of a website or application (Sitemap)',
    bestFor: [
      'Mapping entire website structure',
      'Visualizing navigation depth and breadth',
      'Planning content organization for SEO',
      'Structuring page relationships',
    ],
    notFor: [
      'UI screen designs (use wireframe)',
      'Process logic (use flowchart)',
    ],
  },
  {
    name: 'predict_industry_trends',
    purpose: 'Analyze signals to forecast future industry and market trends',
    bestFor: [
      'Trend forecasting',
      'Market outlook analysis',
      'Identifying emerging technologies or behaviors',
      'Strategic future planning',
    ],
    notFor: [
      'Current competitor research (use research_competitors)',
      'Historical data reporting (use visualize_data)',
    ],
  },
  {
    name: 'create_strategic_vision',
    purpose: 'Define a high-level strategic direction and vision for a product or company',
    bestFor: [
      'Developing product vision',
      'Planning long-term strategy',
      'Mission and values definition',
      'Aligning teams on common goals',
    ],
    notFor: [
      'Tactical action plans (use professional_response)',
      'Market research (use research_competitors)',
    ],
  },
];

/**
 * 🎯 Role-Tool Affinity Matrix
 * 
 * Explicit mapping of roles to their preferred/primary tools.
 * When an agent's role is known, these tools should be preferred
 * during semantic selection (score boost or fallback).
 */
export const ROLE_TOOL_AFFINITY: Record<string, string[]> = {
  // UX Design roles
  'ux_designer': ['create_wireframe', 'create_ui_design', 'create_user_flow', 'create_persona', 'create_heuristic_evaluation'],
  'product_designer': ['create_wireframe', 'create_ui_design', 'create_user_flow', 'create_persona'],
  'ui_ux_designer': ['create_wireframe', 'create_ui_design', 'create_user_flow', 'create_persona', 'create_heuristic_evaluation'],
  'head_of_ux': ['create_wireframe', 'create_ui_design', 'create_journey_map', 'create_persona', 'create_information_architecture'],
  
  // UX Research roles
  'ux_researcher': ['conduct_ai_interview', 'create_ai_survey', 'create_journey_map', 'create_persona', 'create_heuristic_evaluation'],
  
  // Data & Analytics roles
  'data_analyst': ['create_chart', 'visualize_data', 'create_table', 'create_data_visualization', 'generate_professional_response'],
  'business_analyst': ['create_business_model_canvas', 'create_comparison_matrix', 'create_swot_analysis', 'visualize_data', 'create_chart'],
  
  // Developer roles
  'developer': ['create_erd', 'generate_code_component', 'create_flowchart', 'create_information_architecture'],
  'senior_developer': ['create_erd', 'generate_code_component', 'create_flowchart', 'create_information_architecture'],
  'backend_developer': ['create_erd', 'generate_code_component', 'create_flowchart'],
  'database_architect': ['create_erd', 'create_flowchart', 'create_information_architecture'],
  'software_engineer': ['create_erd', 'generate_code_component', 'create_flowchart'],
  
  // Landing page / web developer roles
  'landing_page_developer': ['create_landing_page', 'create_multi_page_website', 'generate_code_component'],

  // Product & Strategy roles
  'product_manager': ['generate_professional_response', 'create_site_map', 'create_swot_analysis', 'create_information_architecture', 'create_comparison_matrix', 'create_flowchart'],
  'content_strategist': ['generate_professional_response', 'create_site_map', 'create_mind_map'],
  'information_architect': ['create_information_architecture', 'create_site_map', 'create_user_flow'],
  
  // 🆕 Marketing roles - Now includes meta_ads, ad_creative, and competitor tools
  'marketing_specialist': [
    'create_meta_ads_campaign',    // ✅ Priority #1 for ad campaigns
    'create_ad_creative',          // ✅ For ad visuals/copy
    'competitor_analysis',         // Competitive research
    'analyze_competitors',
    'web_research',
    'create_comparison_matrix',
    'generate_professional_response',
    'generate_social_media_content',
  ],
  'digital_marketer': ['create_meta_ads_campaign', 'create_ad_creative', 'competitor_analysis', 'web_research', 'generate_social_media_content'],
  'growth_marketer': ['create_meta_ads_campaign', 'create_ad_creative', 'competitor_analysis', 'create_chart', 'generate_professional_response'],
  
  // QA roles - text-based deliverables for test plans, reports, documentation
  'quality_assurance_engineer': ['create_flowchart', 'generate_professional_response', 'create_ai_survey', 'create_heuristic_evaluation', 'create_comparison_matrix'],
  'qa_engineer': ['create_flowchart', 'generate_professional_response', 'create_ai_survey', 'create_heuristic_evaluation', 'create_comparison_matrix'],
  'qae': ['create_flowchart', 'generate_professional_response', 'create_ai_survey', 'create_heuristic_evaluation', 'create_comparison_matrix'],
};

export class SemanticToolSelector {

  /**
   * 🎯 Get affinity tools for a role
   * Returns the list of tools that are naturally suited for this role.
   */
  static getAffinityToolsForRole(role: string): string[] {
    const normalizedRole = role.toLowerCase().replace(/[_\s\-\/]/g, '');
    
    // Try exact match first
    if (ROLE_TOOL_AFFINITY[role]) {
      return ROLE_TOOL_AFFINITY[role];
    }
    
    // Try normalized match
    for (const [affinityRole, tools] of Object.entries(ROLE_TOOL_AFFINITY)) {
      if (affinityRole.toLowerCase().replace(/[_\s\-\/]/g, '') === normalizedRole) {
        return tools;
      }
    }
    
    return [];
  }

  /**
   * 🎯 Check if a tool is in the role's affinity list
   */
  static isToolInRoleAffinity(toolName: string, role: string): boolean {
    const affinityTools = this.getAffinityToolsForRole(role);
    return affinityTools.includes(toolName);
  }

  /**
   * 🎯 Validate tool selection against role
   * Returns a warning if the selected tool is not typical for the role.
   */
  static validateToolForRole(
    selectedTool: string, 
    role: string
  ): { isValid: boolean; warning?: string; suggestedTools?: string[] } {
    const affinityTools = this.getAffinityToolsForRole(role);
    
    // If no affinity defined for role, tool is valid
    if (affinityTools.length === 0) {
      return { isValid: true };
    }
    
    // Check if selected tool is in affinity list
    if (affinityTools.includes(selectedTool)) {
      return { isValid: true };
    }
    
    // Tool not in affinity - warn but don't block
    return {
      isValid: true, // Still allow but flag it
      warning: `Tool "${selectedTool}" is not typical for role "${role}"`,
      suggestedTools: affinityTools.slice(0, 3),
    };
  }

  /**
   * 🔒 ENFORCEMENT: Validate and potentially override tool selection
   * 
   * This is the hard enforcement mechanism that can BLOCK wrong tool selection
   * when TASK_TOOL_HINTS has a 'critical' priority match.
   * 
   * @param selectedTool - The tool AI wants to use
   * @param taskTitle - Task title
   * @param taskDescription - Task description
   * @param agentRole - Agent's role
   * @returns Enforcement result with allowed flag and optional correction
   */
  static enforceToolSelection(
    selectedTool: string,
    taskTitle: string,
    taskDescription: string,
    availableTools: any[], // ✅ REQUIRED: Pass available tools list
    _agentRole?: string
  ): { 
    allowed: boolean; 
    correctedTool?: string; 
    reason?: string;
    enforcement: 'none' | 'warning' | 'override';
  } {
    // Import dynamically to avoid circular deps
    const { getToolHintsForTask } = require('./DirectOpenAIService');
    
    const hints = getToolHintsForTask(taskTitle, taskDescription);
    
    // CRITICAL priority = hard enforcement
    if (hints.priority === 'critical' && hints.recommendedTools.length > 0) {
      const correctedTool = hints.recommendedTools[0];
      
      // ✅ NEW: Verify that the agent actually HAS the tool before forcing it
      // This prevents "STRICT VALIDATION FAILED" errors in DirectOpenAIService
      const hasTool = availableTools.some(t => {
        const toolName = typeof t === 'string' ? t : t.function?.name;
        return toolName && toolName.toLowerCase() === correctedTool.toLowerCase();
      });

      if (!hasTool) {
        logger.error('❌ [ENFORCEMENT] Critical tool missing from agent toolkit', {
          taskTitle,
          requiredTool: correctedTool,
          agentAvailableTools: availableTools.map(t => typeof t === 'string' ? t : t.function?.name)
        });
        
        // Downgrade to warning - we can't force a tool the agent doesn't have
        return {
          allowed: true,
          correctedTool, // Still suggest it
          reason: `SYSTEM DEFICIT: Agent should use ${correctedTool} but it's not in its toolkit.`,
          enforcement: 'warning'
        };
      }

      // Check if selected tool is in avoid list
      if (hints.avoidTools.includes(selectedTool)) {
        logger.warn('🔒 [ENFORCEMENT] Blocking wrong tool selection', {
          selectedTool,
          correctedTool,
          taskTitle,
          reason: hints.matchedPattern,
          priority: 'critical'
        });
        
        return {
          allowed: false,
          correctedTool,
          reason: `Task requires ${correctedTool}, not ${selectedTool}. Pattern: ${hints.matchedPattern}`,
          enforcement: 'override'
        };
      }
      
      // Check if selected tool is NOT in recommended list
      if (!hints.recommendedTools.includes(selectedTool)) {
        logger.warn('🔒 [ENFORCEMENT] Overriding tool selection for critical task', {
          selectedTool,
          correctedTool,
          taskTitle,
          reason: hints.matchedPattern
        });
        
        return {
          allowed: false,
          correctedTool,
          reason: `Critical task pattern detected. Using recommended tool: ${correctedTool}`,
          enforcement: 'override'
        };
      }
    }
    
    // HIGH priority = warning + suggestion
    if (hints.priority === 'high' && hints.avoidTools.includes(selectedTool)) {
      const suggestedTool = hints.recommendedTools[0];
      logger.warn('⚠️ [ENFORCEMENT] Tool in avoid list for high-priority task', {
        selectedTool,
        suggestedTool,
        taskTitle
      });
      
      return {
        allowed: true, // Allow but warn
        correctedTool: suggestedTool,
        reason: `Selected tool is not optimal. Consider using: ${suggestedTool}`,
        enforcement: 'warning'
      };
    }
    
    return { allowed: true, enforcement: 'none' };
  }

  /**
   * 🎯 AI-Powered Output Type Classification
   * 
   * Uses AI to determine whether a task needs VISUAL output (design tools) 
   * or TEXT output (professional response documents).
   * NO hardcoded keywords - pure semantic understanding.
   */
  static async classifyOutputType(
    taskTitle: string,
    taskDescription: string = '',
    workspaceId?: string,
  ): Promise<'visual' | 'text' | 'auto'> {
    const taskText = `${taskTitle} ${taskDescription}`.trim();
    
    if (!taskText) return 'auto';
    
    try {
      const prompt = `Classify this task's OUTPUT TYPE:

Task: "${taskText}"

What type of deliverable does this task need?

OUTPUT TYPES:
1. **visual** - Task requires a VISUAL deliverable like:
   - UI/UX designs, wireframes, mockups, prototypes
   - Diagrams: flowcharts, journey maps, mind maps, user flows
   - Charts, data visualizations, infographics
   - Personas, information architecture, site maps

2. **text** - Task requires a TEXT-BASED document like:
   - Strategies, plans, campaigns (marketing, content, SEO)
   - Documentation, guidelines, procedures, policies
   - Reports, analysis, recommendations
   - Action plans, roadmaps, best practices

3. **auto** - Ambiguous or could be either

DECISION RULES:
- If task mentions "design", "create UI", "wireframe", "flowchart" → visual
- If task mentions "plan", "strategy", "documentation", "guidelines" → text
- If task is about INTERFACE/VISUALS → visual
- If task is about STRATEGY/PLANNING/WRITING → text

Respond with ONLY one word: visual, text, or auto`;

      const response = await UnifiedAIService.complete({
        taskTitle: 'Task Output Classification',
        taskDescription: 'Classify task output type',
        workspaceId,
        systemPrompt: 'You are a task classifier. Respond with exactly one word: visual, text, or auto. No explanation.',
        userPrompt: prompt,
        priority: 'speed', // Fast classification
        temperature: 0.1, // Deterministic
        maxTokens: 10, // Only need one word
      });

      const result = (response.content || 'auto').toLowerCase().trim();
      
      if (result.includes('visual')) return 'visual';
      if (result.includes('text')) return 'text';
      return 'auto';
    } catch (error) {
      logger.warn('⚠️ AI output classification failed, defaulting to auto', {
        taskTitle: taskTitle.substring(0, 50),
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return 'auto';
    }
  }

  /**
   * 🧠 AI-Powered Semantic Tool Selection
   * 
   * Uses AI to understand the INTENT of a task and select the best tool.
   * No keyword matching - pure semantic understanding.
   * 
   * @param taskTitle - The task title
   * @param taskDescription - Optional task description
   * @param availableTools - List of available tools (should already be pre-filtered by role)
   * @param agentRole - Optional agent role for context (e.g., 'ux_designer', 'developer')
   */
  static async selectTool(
    taskTitle: string,
    taskDescription: string | undefined,
    availableTools: ChatCompletionTool[],
    agentRole?: string,
    projectCategory?: string, // 🆕 Project category for category-aware tool boosting
    workspaceId?: string,
  ): Promise<ToolSelectionResult> {
    const taskText = `${taskTitle} ${taskDescription || ''}`.trim();
    const taskTextLower = taskText.toLowerCase();
    
    // ✅ HARDCODED PRE-CHECK: Flowchart/User Flow detection
    // These keywords MUST use flowchart tool, not text-based response
    const flowchartKeywords = [
      'onboarding flow',
      'signup flow',
      'registration flow',
      'login flow',
      'authentication flow',
      'user flow',
      'checkout flow',
      'payment flow',
      'profile setup flow',
      'account creation flow',
    ];
    
    const hasFlowKeyword = flowchartKeywords.some(kw => taskTextLower.includes(kw));
    const hasDesignFlow = taskTextLower.includes('design') && taskTextLower.includes('flow');
    const hasCreateFlow = taskTextLower.includes('create') && taskTextLower.includes('flow');
    
    if (hasFlowKeyword || hasDesignFlow || hasCreateFlow) {
      // Check if flow tools are available
      const availableToolNames = availableTools.map(t => t.function.name);
      
      // 1. First preference: create_flowchart for complex flows
      if (availableToolNames.includes('create_flowchart')) {
        logger.info('🎯 HARDCODED: Detected flow task, forcing create_flowchart', {
          taskTitle: taskTitle.substring(0, 50),
          matchedReason: hasFlowKeyword ? 'flowchartKeyword' : hasDesignFlow ? 'design+flow' : 'create+flow',
        });
        return {
          selectedTool: 'create_flowchart',
          confidence: 'high',
          reasoning: 'Task involves designing a user/process flow - using flowchart tool for visual diagram',
          alternativeTools: ['create_user_flow'],
        };
      }
      
      // 2. ✅ FALLBACK: create_user_flow for simple navigation flows
      if (availableToolNames.includes('create_user_flow')) {
        logger.info('🎯 HARDCODED: Detected flow task, using create_user_flow (flowchart unavailable)', {
          taskTitle: taskTitle.substring(0, 50),
          matchedReason: hasFlowKeyword ? 'flowchartKeyword' : hasDesignFlow ? 'design+flow' : 'create+flow',
        });
        return {
          selectedTool: 'create_user_flow',
          confidence: 'high',
          reasoning: 'Task involves designing a user flow - using user flow tool for navigation diagram',
          alternativeTools: [],
        };
      }
      
      // 3. ⚠️ LOG WARNING: Agent doesn't have flow tools!
      logger.warn('⚠️ Flow task detected but no flow tools available!', {
        taskTitle: taskTitle.substring(0, 50),
        availableTools: availableToolNames,
      });
    }

    // ✅ HARDCODED: Database schema / ERD detection
    const erdKeywords = [
      'database schema',
      'db schema',
      'entity relationship',
      'entity-relationship',
      'erd',
      'data model',
      'table structure',
      'database design',
      'database structure',
    ];
    
    const hasErdKeyword = erdKeywords.some(kw => taskTextLower.includes(kw));
    const hasDesignDatabase = taskTextLower.includes('design') && taskTextLower.includes('database');
    const hasCreateSchema = taskTextLower.includes('create') && taskTextLower.includes('schema');
    
    if (hasErdKeyword || hasDesignDatabase || hasCreateSchema) {
      // 🔥 FORCE: Always return create_erd for database schema tasks
      // The tool is registered with '*' role, so it SHOULD be available
      // If not available yet, the orchestrator will handle adding it
      logger.info('🗄️ HARDCODED: Detected database schema task, forcing create_erd', {
        taskTitle: taskTitle.substring(0, 50),
        matchedReason: hasErdKeyword ? 'erdKeyword' : hasDesignDatabase ? 'design+database' : 'create+schema',
      });
      return {
        selectedTool: 'create_erd',
        confidence: 'high',
        reasoning: 'Task involves database schema design - using ERD tool for professional diagram',
        alternativeTools: ['generate_professional_response'],
      };
    }
    
    logger.info('🧠 Semantic tool selection starting', {
      taskTitle: taskTitle.substring(0, 50),
      availableToolCount: availableTools.length,
      agentRole: agentRole || 'not specified',
    });

    // Filter to only tools we have descriptions for
    let availableToolNames = availableTools.map(t => t.function.name);

    // 🛡️ STRICT FILTERING: Physically remove irrelevant tools based on role
    // This prevents "hallucinations" where AI picks a valid tool for the wrong role
    if (agentRole) {
      const affinityTools = this.getAffinityToolsForRole(agentRole);
      const UNIVERSAL_TOOLS = ['generate_professional_response', 'web_search', 'organize_team_meeting'];
      
      const allowedTools = [...affinityTools, ...UNIVERSAL_TOOLS];
      
      // Filter the available tools list
      const originalCount = availableToolNames.length;
      availableToolNames = availableToolNames.filter(name => allowedTools.includes(name));
      
      // Log strict filtering action
      if (availableToolNames.length < originalCount) {
        logger.info('🛡️ Strict Role Filtering Applied', {
          agentRole,
          before: originalCount,
          after: availableToolNames.length,
          removed: originalCount - availableToolNames.length,
          allowed: allowedTools
        });
      }
    }

    const relevantDescriptions = TOOL_DESCRIPTIONS.filter(
      d => availableToolNames.includes(d.name)
    );

    // Build role context string
    const roleContext = agentRole 
      ? `\n**Agent Role:** ${agentRole}\nYou are acting as a "${agentRole}". YOUR SELECTION MUST BE APPROPRIATE FOR THIS ROLE.\n- If you are a Designer, prefer design tools (wireframe, UI design).\n- If you are a Marketing/Business/Product person, PREFER text deliverables or standard charts, AVOID technical/design tools unless explicitly requested.\n- If you are a Developer/QA, prefer technical diagrams or tests.\n`
      : '';

    const prompt = `You are an expert UX research tool selector. Your job is to understand what the user WANTS to accomplish and select the BEST tool for it.
${roleContext}
**User's Task:**
"${taskText}"

**Available Tools:**
${relevantDescriptions.map(t => `
📦 **${t.name}**
   Purpose: ${t.purpose}
   Best for: ${t.bestFor.join(', ')}
   NOT for: ${t.notFor.join(', ')}
`).join('\n')}

**Your Job:**
1. Understand what the user is trying to ACCOMPLISH (not just the words they used)
2. Select the SINGLE best tool for this task
3. Explain your reasoning

**CRITICAL RULES FOR DESIGN TOOLS - READ CAREFULLY:**

🎨 **SELECT create_ui_design** (HIGH-FIDELITY, POLISHED DESIGN) when task mentions:
   ✅ "design [screen/page]" (e.g., "design login screen", "design dashboard")
   ✅ "UI design", "interface design", "app design", "mobile design", "web design"
   ✅ "high-fidelity", "high fidelity", "hi-fi", "polished design", "visual design"
   ✅ "production-ready", "production design", "final design", "stakeholder design"
   ✅ "how it will look", "visual appearance", "styling", "colors", "typography"
   ✅ "design system", "component design", "Figma-ready", "developer handoff"
   ✅ "beautiful", "modern", "aesthetic", "professional design", "pixel-perfect"
   ✅ Any design task WITHOUT explicit "wireframe" or "low-fidelity" keywords
   ✅ Default choice for ANY design task unless wireframe is explicitly requested

📐 **SELECT create_wireframe** (LOW-FIDELITY, STRUCTURAL ONLY) ONLY when:
   ⚠️ Task EXPLICITLY says "wireframe", "wireframes", "wireframing"
   ⚠️ Task says "low-fidelity", "lo-fi", "low fidelity", "rough sketch"
   ⚠️ Task says "layout exploration", "structure only", "layout sketch"
   ⚠️ Task says "early stage", "conceptual", "quick mockup" (WITHOUT visual polish intent)
   ⚠️ Task explicitly states "no colors", "grayscale", "structural only", "no styling"
   ⚠️ Task is for "internal discussion" or "early feedback" (structural exploration)

**DECISION FLOWCHART:**
1. Does task mention "wireframe" or "low-fidelity"? → create_wireframe
2. Does task mention "design [screen/page]" or "UI design"? → create_ui_design
3. Is task about creating a screen/interface/app? → create_ui_design (default)
4. Is task about exploring layout structure? → create_wireframe

**EXAMPLES:**
- "Design login screen" → create_ui_design ✅
- "Create wireframe for login" → create_wireframe ✅
- "UI design for mobile app" → create_ui_design ✅
- "Low-fidelity mockup" → create_wireframe ✅
- "Design dashboard" → create_ui_design ✅
- "Wireframe the homepage" → create_wireframe ✅

**🚨 CRITICAL: NON-DESIGN TASKS (NEVER use wireframe/UI design for these):**

If request is for:
- STRATEGY (e.g., plans, roadmaps, campaigns, SEO)
- DOCUMENTATION (e.g., guides, policies, manuals)
- ANALYSIS (e.g., reviews, audits, recommendations)
- WRITING (e.g., content, emails, messages)

→ YOU MUST SELECT: generate_professional_response

🚫 NEVER select create_wireframe or create_ui_design unless the user specifically asks for a VISUAL INTERFACE, SCREEN, or LAYOUT.

**Other Important Rules:**
- Focus on INTENT, not keywords
- "Build a user profile" = create_persona (even without the word "persona")
- "Understand how users feel" = create_journey_map (emotional journey)
- "See what's out there" (competitors) = research_competitors
- "Check if our design is good" = create_heuristic_evaluation

Respond in JSON:
{
  "selectedTool": "tool_name",
  "confidence": "high" | "medium" | "low",
  "reasoning": "Brief explanation of why this tool matches the user's intent",
  "alternativeTools": ["other_tool_1"] // Optional: if another tool could also work
}`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Semantic Tool Selection',
        taskDescription: taskTitle,
        workspaceId,
        systemPrompt: `You are an expert at understanding user intent and acting as a professional ${agentRole || 'agent'}. Always return valid JSON.`,
        userPrompt: prompt,
        priority: 'cost', // Use cheap model for selection
        temperature: 0.2, // Low temperature for consistency
        jsonMode: true,
      });

      const parsed = JSONRepair.repairAndParse(response.content);
      const result = parsed.data as ToolSelectionResult;
      
      // Validate the selected tool exists
      if (!availableToolNames.includes(result.selectedTool)) {
        logger.warn('⚠️ AI selected invalid tool, using fallback', {
          selectedTool: result.selectedTool,
          availableTools: availableToolNames,
        });
        return this.fallbackSelection(taskText, availableTools, projectCategory, agentRole);
      }

      logger.info('✅ Semantic tool selection complete', {
        selectedTool: result.selectedTool,
        confidence: result.confidence,
        reasoning: result.reasoning.substring(0, 100),
      });

      return result;
    } catch (error) {
      logger.error('❌ Semantic tool selection failed, using fallback', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return this.fallbackSelection(taskText, availableTools, projectCategory, agentRole);
    }
  }

  /**
   * Fallback to simple keyword matching if AI fails
   * 🆕 Now with PROJECT CATEGORY boosting - prefers tools from CATEGORY_TOOL_MAP
   */
  private static fallbackSelection(
    taskText: string,
    availableTools: ChatCompletionTool[],
    projectCategory?: string,
    agentRole?: string
  ): ToolSelectionResult {
    const text = taskText.toLowerCase();
    const availableToolNames = availableTools.map(t => t.function.name);
    
    // 🎯 CATEGORY-BASED BOOSTING: Check if project category suggests specific tools
    // But ONLY if they make sense for the agent's role!
    if (projectCategory && CATEGORY_TOOL_MAP[projectCategory]) {
      const categoryTools = CATEGORY_TOOL_MAP[projectCategory];
      
      // Find first category-recommended tool that's available AND appropriate for role
      for (const preferredTool of categoryTools) {
        if (availableToolNames.includes(preferredTool)) {
          
          // 🛡️ ROLE CHECK: Don't force a tool if it conflicts with agent's role
          if (agentRole) {
            const affinityTools = this.getAffinityToolsForRole(agentRole);
            // If the agent has specific preferred tools, and this tool isn't one of them...
            // AND the tool isn't "generate_professional_response" (which is universal)...
            // Then skip it!
            if (affinityTools.length > 0 && 
                !affinityTools.includes(preferredTool) && 
                preferredTool !== 'generate_professional_response') {
              logger.info('🛡️ Skipping category tool due to role mismatch', {
                projectCategory,
                tool: preferredTool,
                agentRole,
                reason: 'Tool not in agent affinity list'
              });
              continue;
            }
          }

          logger.info('✅ Category-based tool selection', {
            projectCategory,
            selectedTool: preferredTool,
            reason: 'First matching tool from CATEGORY_TOOL_MAP',
          });
          return {
            selectedTool: preferredTool,
            confidence: 'medium',
            reasoning: `Category-based selection: "${projectCategory}" projects use "${preferredTool}"`,
            alternativeTools: categoryTools.filter(t => t !== preferredTool && availableToolNames.includes(t)),
          };
        }
      }
      
      logger.info('⚠️ Category tools not available or role-mismatched, falling back to keywords', {
        projectCategory,
        categoryTools,
        availableTools: availableToolNames,
      });
    }
    
    // Comprehensive keyword fallback (only used if AI fails)
    // Ordered by specificity - more specific keywords first
    const keywordMap: Record<string, string[]> = {
      // 🎯 HIGHEST PRIORITY: Text-based professional documents (test plans, strategies, etc.)
      // These MUST come before persona/design tools to prevent false matches
      'generate_professional_response': [
        'test plan', 'test case', 'test strategy', 'testing guidelines', 'test scenario',
        'qa plan', 'quality assurance plan', 'acceptance criteria', 'test documentation',
        'strategy', 'strategic plan', 'marketing plan', 'content plan', 'action plan',
        'documentation', 'guidelines', 'procedure', 'process document', 'policy',
        'recommendations', 'analysis report', 'executive summary', 'best practice',
        'roadmap', 'implementation plan', 'project plan', 'communication plan',
      ],
      // High specificity tools
      'create_heuristic_evaluation': [
        'heuristic', 'usability evaluation', 'ux audit', 'expert review',
        'design audit', 'usability review', 'nielsen', 'best practice',
        'evaluate design', 'check design', 'review interface',
      ],
      'create_persona': [
        'persona', 'user profile', 'target user', 'archetype', 'user type',
        'user segment', 'customer profile', 'ideal user', 'user representation',
        'who are the users', 'understand our users', 'define user',
      ],
      'create_information_architecture': [
        'information architecture', 'ia diagram', 'site structure', 'sitemap',
        'content hierarchy', 'app structure', 'navigation structure',
        'organize sections', 'page hierarchy', 'content organization',
      ],
      'create_journey_map': [
        'journey map', 'journey', 'experience map', 'touchpoint',
        'customer journey', 'user experience', 'emotional journey',
        'how users feel', 'user emotions', 'pain points in flow',
      ],
      'create_flowchart': [
        'flowchart', 'process flow', 'decision tree', 'workflow',
        'checkout flow', 'registration flow', 'process diagram',
        'decision flow', 'business process', 'error handling',
      ],
      'create_wireframe': [
        'wireframe', 'mockup', 'prototype', 'screen design',
        'ui design', 'interface design', 'layout', 'screen layout',
        'design screen', 'create screen', 'page design',
      ],
      'create_mind_map': [
        'mind map', 'brainstorm', 'ideation', 'concept map',
        'organize ideas', 'explore ideas', 'idea generation',
        'thought map', 'visual thinking',
      ],
      'visualize_data': [
        'chart', 'graph', 'visualize data', 'metrics', 'visualization',
        'pie chart', 'bar chart', 'line chart', 'data dashboard',
        'show data', 'display metrics', 'analytics',
      ],
      'conduct_ai_interview': [
        'interview', 'talk to user', 'speak with', 'conversation',
        'user interview', 'customer interview', 'qualitative research',
        'ask users', 'user feedback', 'gather insights',
      ],
      'create_ai_survey': [
        'survey', 'questionnaire', 'feedback form', 'poll',
        'collect feedback', 'user survey', 'customer survey',
        'quantitative research', 'ratings', 'scores',
      ],
      'create_user_flow': [
        'user flow', 'navigation flow', 'screen flow', 'page flow',
        'simple flow', 'navigation path',
      ],
      'analyze_competitors': [
        'analyze competitor', 'competitor analysis', 'benchmark',
        'compare with competitor', 'study competitor', 'competitive analysis',
      ],
      'research_competitors': [
        'find competitor', 'research competitor', 'competitive landscape',
        'discover competitor', 'who are competitor', 'market players',
        'what competitors exist', 'identify competitor',
      ],
      'create_comparison_matrix': [
        'comparison matrix', 'feature comparison', 'compare features',
        'side by side', 'comparison table', 'versus',
      ],
      'create_slide_deck': [
        'slide deck', 'presentation', 'slides', 'deck', 'present findings',
      ],
      'create_pitch_deck': [
        'pitch deck', 'investor deck', 'pitch presentation', 'startup pitch',
      ],
      'create_business_model_canvas': [
        'business model canvas', 'bmc', 'value proposition canvas', 'business model',
      ],
      'create_swot_analysis': [
        'swot analysis', 'swot', 'strengths weaknesses', 'internal external factors',
      ],
      'generate_code_component': [
        'generate code', 'react component', 'ui component code', 'tailwind code',
      ],
      'create_site_map': [
        'sitemap', 'site map', 'navigation structure', 'website hierarchy',
      ],
      'predict_industry_trends': [
        'trend analysis', 'trend forecast', 'future trends', 'market signals',
      ],
      'create_strategic_vision': [
        'strategic vision', 'product vision', 'mission values', 'long term strategy',
      ],
      'web_search': [
        'search web', 'look up', 'find online', 'research online',
        'current information', 'recent trends',
      ],
    };
    
    // Keyword-based matching with ROLE AFFINITY CHECK
    const alternativeMatches: string[] = [];
    
    for (const [tool, keywords] of Object.entries(keywordMap)) {
      if (!availableToolNames.includes(tool)) continue;
      
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          // 🛡️ ROLE AFFINITY CHECK: Prefer tools that match agent's role
          if (agentRole) {
            const affinityTools = this.getAffinityToolsForRole(agentRole);
            if (affinityTools.length > 0 && !affinityTools.includes(tool)) {
              // Tool doesn't match role affinity - save as alternative, continue looking
              if (!alternativeMatches.includes(tool)) {
                alternativeMatches.push(tool);
              }
              logger.info('⚠️ Keyword match skipped due to role mismatch', {
                tool, keyword, agentRole, affinityTools
              });
              continue;
            }
          }
          
          return {
            selectedTool: tool,
            confidence: 'low',
            reasoning: `Fallback keyword match: "${keyword}"`,
            alternativeTools: alternativeMatches,
          };
        }
      }
    }

    // If keyword matches were found but all skipped due to role, use role's default tool
    if (alternativeMatches.length > 0 && agentRole) {
      const affinityTools = this.getAffinityToolsForRole(agentRole);
      const roleDefaultTool = affinityTools.find(t => availableToolNames.includes(t));
      if (roleDefaultTool) {
        logger.info('✅ Using role default tool instead of mismatched keyword matches', {
          agentRole, roleDefaultTool, skippedTools: alternativeMatches
        });
        return {
          selectedTool: roleDefaultTool,
          confidence: 'medium',
          reasoning: `Role-based default: "${agentRole}" typically uses "${roleDefaultTool}"`,
          alternativeTools: alternativeMatches,
        };
      }
    }

    // Ultimate fallback: first available tool
    return {
      selectedTool: availableTools[0]?.function.name || 'conduct_ai_interview',
      confidence: 'low',
      reasoning: 'No match found, using default tool',
    };
  }

  /**
   * 🔄 Batch selection for multi-tool tasks
   * 
   * When a task might need multiple tools, this determines
   * which tools are needed and in what order.
   */
  static async selectMultipleTools(
    taskTitle: string,
    taskDescription: string | undefined,
    availableTools: ChatCompletionTool[],
    workspaceId?: string,
  ): Promise<{
    tools: string[];
    executionOrder: 'sequential' | 'parallel';
    reasoning: string;
  }> {
    const taskText = `${taskTitle} ${taskDescription || ''}`.trim();
    
    const availableToolNames = availableTools.map(t => t.function.name);
    const relevantDescriptions = TOOL_DESCRIPTIONS.filter(
      d => availableToolNames.includes(d.name)
    );

    const prompt = `Analyze this task and determine if it needs ONE or MULTIPLE tools.

**Task:** "${taskText}"

**Available Tools:**
${relevantDescriptions.map(t => `- ${t.name}: ${t.purpose}`).join('\n')}

**Rules:**
1. Most tasks need just ONE tool - don't over-complicate
2. Only use multiple tools if the task EXPLICITLY mentions multiple deliverables
3. If using multiple tools, determine if they can run in parallel (independent) or must be sequential (data flows between them)

**Examples:**
- "Create a persona" → 1 tool: create_persona
- "Interview users and create journey map" → 2 tools, sequential (journey needs interview data)
- "Create wireframe and IA diagram" → 2 tools, parallel (independent)
- "Research the market" → 1 tool: research_competitors

Respond in JSON:
{
  "tools": ["tool_name_1", "tool_name_2"],
  "executionOrder": "sequential" | "parallel",
  "reasoning": "Brief explanation"
}`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Multi-tool Selection',
        taskDescription: taskTitle,
        workspaceId,
        systemPrompt: 'You are an expert workflow planner. Return valid JSON. Prefer simplicity - most tasks need just one tool.',
        userPrompt: prompt,
        priority: 'cost',
        temperature: 0.2,
        jsonMode: true,
      });

      const parsed = JSONRepair.repairAndParse(response.content);
      const result = parsed.data as { tools: string[]; executionOrder: 'sequential' | 'parallel'; reasoning: string };
      
      // Validate tools
      const validTools = result.tools.filter((t: string) => availableToolNames.includes(t));
      
      if (validTools.length === 0) {
        // Fallback to single tool selection
        const singleResult = await this.selectTool(taskTitle, taskDescription, availableTools);
        return {
          tools: [singleResult.selectedTool],
          executionOrder: 'sequential' as const,
          reasoning: singleResult.reasoning,
        };
      }

      return {
        tools: validTools,
        executionOrder: result.executionOrder || 'sequential',
        reasoning: result.reasoning,
      };
    } catch (error) {
      // Fallback to single tool
      const singleResult = await this.selectTool(taskTitle, taskDescription, availableTools);
      return {
        tools: [singleResult.selectedTool],
        executionOrder: 'sequential',
        reasoning: singleResult.reasoning,
      };
    }
  }
}

