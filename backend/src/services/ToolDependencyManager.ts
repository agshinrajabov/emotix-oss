/**
 * 🔧 ToolDependencyManager - Production-Grade Tool Execution Order Management
 * 
 * PROBLEM SOLVED:
 * - Agents need to use research tools (web_search) BEFORE deliverable tools (create_persona)
 * - Old logic blocked ALL tools before required tool, which is too rigid
 * 
 * SOLUTION:
 * - Categorize tools by their purpose (research, deliverable, communication, etc.)
 * - Allow research/preparation tools before required deliverable tools
 * - Only block other deliverable tools before required tool
 * - Smart dependency resolution
 */

import { logger } from '../config/logger';

// ============================================================================
// TOOL CATEGORIES
// ============================================================================

export enum ToolCategory {
  /** Research tools gather information - can run anytime */
  RESEARCH = 'research',
  
  /** Analysis tools process/analyze data - can run after research */
  ANALYSIS = 'analysis',
  
  /** Deliverable tools create final outputs - subject to required tool enforcement */
  DELIVERABLE = 'deliverable',
  
  /** Communication tools send messages - can run after deliverables or for coordination */
  COMMUNICATION = 'communication',
  
  /** Visualization tools create charts/diagrams - complementary, can run anytime */
  VISUALIZATION = 'visualization',
  
  /** Approval tools request approvals - can run anytime */
  APPROVAL = 'approval',
  
  /** Integration tools connect external services - can run anytime */
  INTEGRATION = 'integration',
}

// ============================================================================
// TOOL DEFINITIONS
// ============================================================================

interface ToolDefinition {
  name: string;
  category: ToolCategory;
  /** Can this tool run before a required deliverable tool? */
  canRunBeforeRequired: boolean;
  /** Does this tool produce a deliverable? */
  producesDeliverable: boolean;
  /** Tools that should ideally run before this one */
  preferredPredecessors?: string[];
  /** Description for debugging */
  description: string;
}

const TOOL_DEFINITIONS: Record<string, ToolDefinition> = {
  // ============ RESEARCH TOOLS ============
  web_search: {
    name: 'web_search',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Search the web for information',
  },
  research_competitors: {
    name: 'research_competitors',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Research competitor products and websites',
  },
  analyze_competitors: {
    name: 'analyze_competitors',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Analyze competitor data',
  },
  conduct_ai_interview: {
    name: 'conduct_ai_interview',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Conduct AI-powered user interview',
  },
  conduct_ai_survey: {
    name: 'conduct_ai_survey',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Conduct AI-powered survey',
  },
  create_ai_survey: {
    name: 'create_ai_survey',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Create an AI survey',
  },
  get_google_analytics_data: {
    name: 'get_google_analytics_data',
    category: ToolCategory.RESEARCH,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Fetch Google Analytics data',
  },

  // ============ ANALYSIS TOOLS ============
  create_heuristic_evaluation: {
    name: 'create_heuristic_evaluation',
    category: ToolCategory.ANALYSIS,
    canRunBeforeRequired: true,
    producesDeliverable: true,
    preferredPredecessors: ['web_search', 'research_competitors'],
    description: 'Create heuristic evaluation report',
  },
  create_comparison_matrix: {
    name: 'create_comparison_matrix',
    category: ToolCategory.ANALYSIS,
    canRunBeforeRequired: true,
    producesDeliverable: true,
    preferredPredecessors: ['research_competitors', 'analyze_competitors'],
    description: 'Create comparison matrix',
  },

  // ============ DELIVERABLE TOOLS (Subject to required tool enforcement) ============
  create_persona: {
    name: 'create_persona',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    preferredPredecessors: ['web_search', 'conduct_ai_interview', 'conduct_ai_survey'],
    description: 'Create user persona',
  },
  create_wireframe: {
    name: 'create_wireframe',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    preferredPredecessors: ['create_user_flow', 'create_information_architecture'],
    description: 'Create wireframe design',
  },
  create_ui_design: {
    name: 'create_ui_design',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    preferredPredecessors: ['create_wireframe'],
    description: 'Create high-fidelity UI design',
  },
  create_journey_map: {
    name: 'create_journey_map',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    preferredPredecessors: ['create_persona', 'conduct_ai_interview'],
    description: 'Create user journey map',
  },
  create_user_flow: {
    name: 'create_user_flow',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    preferredPredecessors: ['create_journey_map', 'create_information_architecture'],
    description: 'Create user flow diagram',
  },
  create_information_architecture: {
    name: 'create_information_architecture',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    description: 'Create information architecture',
  },
  create_flowchart: {
    name: 'create_flowchart',
    category: ToolCategory.DELIVERABLE,
    canRunBeforeRequired: false,
    producesDeliverable: true,
    description: 'Create flowchart',
  },

  // ============ VISUALIZATION TOOLS (Complementary, can run anytime) ============
  visualize_data: {
    name: 'visualize_data',
    category: ToolCategory.VISUALIZATION,
    canRunBeforeRequired: true,
    producesDeliverable: true,
    description: 'Create data visualization',
  },
  create_table: {
    name: 'create_table',
    category: ToolCategory.VISUALIZATION,
    canRunBeforeRequired: true,
    producesDeliverable: true,
    description: 'Create data table',
  },
  create_mind_map: {
    name: 'create_mind_map',
    category: ToolCategory.VISUALIZATION,
    canRunBeforeRequired: true,
    producesDeliverable: true,
    description: 'Create mind map',
  },

  // ============ COMMUNICATION TOOLS ============
  send_message_to_agent: {
    name: 'send_message_to_agent',
    category: ToolCategory.COMMUNICATION,
    canRunBeforeRequired: true, // Allow coordination before work
    producesDeliverable: false,
    description: 'Send message to another agent',
  },
  sendmessagetoagent: {
    name: 'sendmessagetoagent',
    category: ToolCategory.COMMUNICATION,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Send message to another agent (legacy)',
  },
  organize_team_meeting: {
    name: 'organize_team_meeting',
    category: ToolCategory.COMMUNICATION,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Organize team meeting',
  },

  // ============ APPROVAL TOOLS ============
  requestapproval: {
    name: 'requestapproval',
    category: ToolCategory.APPROVAL,
    canRunBeforeRequired: true,
    producesDeliverable: false,
    description: 'Request approval from supervisor',
  },
};

// ============================================================================
// TOOL DEPENDENCY MANAGER
// ============================================================================

export class ToolDependencyManager {
  private usedTools: Set<string> = new Set();
  private requiredTool: string | null = null;
  private requiredToolUsed: boolean = false;

  constructor(requiredTool?: string | null) {
    this.requiredTool = requiredTool?.toLowerCase() || null;
    this.requiredToolUsed = !this.requiredTool; // If no required tool, mark as "used"
  }

  /**
   * Check if a tool can be executed given current state
   * Returns { allowed: boolean, reason?: string }
   */
  canExecuteTool(toolName: string): { allowed: boolean; reason?: string; suggestion?: string } {
    const normalizedName = toolName.toLowerCase();
    const toolDef = this.getToolDefinition(normalizedName);

    // If required tool already used, allow anything
    if (this.requiredToolUsed) {
      return { allowed: true };
    }

    // If this IS the required tool, allow it
    if (normalizedName === this.requiredTool) {
      return { allowed: true };
    }

    // If no required tool set, allow anything
    if (!this.requiredTool) {
      return { allowed: true };
    }

    // Check if this tool can run before required tool
    if (toolDef.canRunBeforeRequired) {
      return { allowed: true };
    }

    // This tool cannot run before required tool
    const requiredToolDef = this.getToolDefinition(this.requiredTool);
    
    return {
      allowed: false,
      reason: `Tool "${toolName}" cannot run before required tool "${this.requiredTool}".`,
      suggestion: `Please use "${this.requiredTool}" (${requiredToolDef.description}) first, then you can use "${toolName}".`,
    };
  }

  /**
   * Register that a tool was used
   */
  registerToolUsage(toolName: string): void {
    const normalizedName = toolName.toLowerCase();
    this.usedTools.add(normalizedName);

    if (normalizedName === this.requiredTool) {
      this.requiredToolUsed = true;
      logger.info('✅ Required tool used', {
        requiredTool: this.requiredTool,
      });
    }
  }

  /**
   * Get tool definition (with fallback for unknown tools)
   */
  getToolDefinition(toolName: string): ToolDefinition {
    const normalizedName = toolName.toLowerCase();
    
    if (TOOL_DEFINITIONS[normalizedName]) {
      return TOOL_DEFINITIONS[normalizedName];
    }

    // Unknown tool - default to allowing it (be permissive)
    logger.debug('Unknown tool encountered, using default definition', { toolName });
    
    return {
      name: normalizedName,
      category: ToolCategory.DELIVERABLE,
      canRunBeforeRequired: false, // Conservative default
      producesDeliverable: false,
      description: `Unknown tool: ${toolName}`,
    };
  }

  /**
   * Get tool category
   */
  getToolCategory(toolName: string): ToolCategory {
    return this.getToolDefinition(toolName).category;
  }

  /**
   * Check if tool produces a deliverable
   */
  producesDeliverable(toolName: string): boolean {
    return this.getToolDefinition(toolName).producesDeliverable;
  }

  /**
   * Get status summary
   */
  getStatus(): {
    requiredTool: string | null;
    requiredToolUsed: boolean;
    usedTools: string[];
  } {
    return {
      requiredTool: this.requiredTool,
      requiredToolUsed: this.requiredToolUsed,
      usedTools: Array.from(this.usedTools),
    };
  }

  /**
   * Static helper: Check if tool is a research tool
   */
  static isResearchTool(toolName: string): boolean {
    const def = TOOL_DEFINITIONS[toolName.toLowerCase()];
    return def?.category === ToolCategory.RESEARCH;
  }

  /**
   * Static helper: Check if tool is a deliverable tool
   */
  static isDeliverableTool(toolName: string): boolean {
    const def = TOOL_DEFINITIONS[toolName.toLowerCase()];
    return def?.category === ToolCategory.DELIVERABLE;
  }

  /**
   * Static helper: Check if tool is a communication tool
   */
  static isCommunicationTool(toolName: string): boolean {
    const def = TOOL_DEFINITIONS[toolName.toLowerCase()];
    return def?.category === ToolCategory.COMMUNICATION;
  }

  /**
   * Static helper: Check if tool is a visualization tool
   */
  static isVisualizationTool(toolName: string): boolean {
    const def = TOOL_DEFINITIONS[toolName.toLowerCase()];
    return def?.category === ToolCategory.VISUALIZATION;
  }

  /**
   * Static helper: Get all tool definitions
   */
  static getAllToolDefinitions(): Record<string, ToolDefinition> {
    return { ...TOOL_DEFINITIONS };
  }

  /**
   * Static helper: Get tools by category
   */
  static getToolsByCategory(category: ToolCategory): string[] {
    return Object.values(TOOL_DEFINITIONS)
      .filter(def => def.category === category)
      .map(def => def.name);
  }
}

export default ToolDependencyManager;

