import { logger } from '../config/logger';

/**
 * ToolModelRegistry - Single Source of Truth for Tool-Model Compatibility
 * 
 * This registry defines which AI models support which tools, ensuring that
 * tasks requiring specific tools are always executed with compatible models.
 * 
 * DESIGN PRINCIPLES:
 * 1. Declarative - Tool requirements are explicitly defined
 * 2. Self-documenting - Each contract includes reasoning
 * 3. Cost-aware - Preferred models optimize for cost/quality
 * 4. Hybrid-compatible - Supports OpenAI, DeepSeek, and future providers
 * 5. Production-ready - Includes validation and fallback logic
 * 
 * @example
 * ```typescript
 * // Get model that supports web_search
 * const model = ToolModelRegistry.getModelForTool('web_search');
 * // Returns: 'gpt-4o-mini' (cheapest compatible)
 * 
 * // Check if tool works with model
 * const canUse = ToolModelRegistry.isToolCompatible('web_search', 'gpt-4-turbo');
 * // Returns: false (gpt-4-turbo doesn't support OpenAI hosted tools)
 * ```
 */

/**
 * Tool-Model Contract Definition
 */
export interface ToolModelContract {
  /** Models that support this tool. Use ['*'] for universal tools */
  supportedModels: string[];
  
  /** Preferred model for this tool (cost/quality optimized) */
  preferredModel: string;
  
  /** Why this tool has specific model requirements */
  reason: string;
  
  /** Fallback model if preferred is unavailable (null = no fallback) */
  fallback: string | null;
  
  /** Minimum quality threshold (0-10) required for this tool */
  minQuality?: number;
  
  /** Provider-specific notes */
  providerNotes?: {
    openai?: string;
    deepseek?: string;
    gemini?: string;
  };
}

/**
 * Comprehensive Tool-Model Compatibility Matrix
 * 
 * ⚠️ CRITICAL: This is the single source of truth for tool-model compatibility.
 * All model selection logic MUST consult this registry.
 */
export const TOOL_MODEL_CONTRACTS: Record<string, ToolModelContract> = {
  // ========================================
  // OPENAI HOSTED TOOLS (Model-Specific)
  // ========================================
  
  web_search: {
    supportedModels: ['gpt-4o', 'gpt-4o-mini'],
    preferredModel: 'gpt-4o-mini',
    reason: 'Uses gpt-4o-mini-search-preview with web_search_options for real-time web search',
    fallback: 'gpt-4o',
    minQuality: 7,
    providerNotes: {
      openai: 'Executed via gpt-4o-mini-search-preview with web_search_options parameter',
      deepseek: 'NOT SUPPORTED - DeepSeek cannot use OpenAI web search',
    },
  },
  
  // ========================================
  // UNIVERSAL TOOLS (All Models)
  // ========================================
  
  analyze_competitors: {
    supportedModels: ['gpt-4o', 'gpt-4o-mini'], // ✅ CHANGED: Requires web_search for real data
    preferredModel: 'gpt-4o-mini',
    reason: 'Competitor analysis requires web_search to fetch real company data (pricing, reviews, URLs)',
    fallback: 'gpt-4o',
    minQuality: 7, // ✅ Increased: Needs quality for real research
    providerNotes: {
      openai: 'Uses web_search for real-time competitor data',
      deepseek: 'NOT SUPPORTED - Cannot use web_search tool',
    },
  },
  
  research_competitors: {
    supportedModels: ['gpt-4o', 'gpt-4o-mini'], // ✅ NEW: Same as analyze_competitors
    preferredModel: 'gpt-4o-mini',
    reason: 'Auto-discovery + analysis requires web_search for finding and researching competitors',
    fallback: 'gpt-4o',
    minQuality: 7,
    providerNotes: {
      openai: 'Uses web_search for competitor discovery and analysis',
      deepseek: 'NOT SUPPORTED - Cannot use web_search tool',
    },
  },
  
  conduct_ai_interview: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'User-facing interaction requiring high quality conversational AI',
    fallback: 'gemini-2.5-pro',
    minQuality: 8,
    providerNotes: {
      gemini: 'Primary model for interviews - excellent quality',
      openai: 'Fallback only',
    },
  },
  
  create_ai_survey: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Survey creation requires structured output - Gemini excels at this',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  conduct_ai_survey: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Survey execution with users - Gemini provides excellent engagement',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },
  
  create_journey_map: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Visual diagram generation - Gemini excels at SVG creation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_user_flow: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Flow diagram generation - Gemini handles this efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_mind_map: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Mind map generation - Gemini structures ideas efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_table: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Structured data formatting - Gemini handles this well',
    fallback: 'gemini-2.5-pro',
    minQuality: 5,
  },
  
  visualize_data: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Chart/graph generation - Gemini excels at data visualization',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_information_architecture: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Complex structural design - Gemini handles strategic thinking well',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },
  
  create_flowchart: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Process flow diagrams - Gemini handles efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_wireframe: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'UI wireframe generation - Gemini excels at SVG creation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },
  
  create_ui_design: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.5-pro', // Upgraded to Pro for better visual code
    reason: 'High-fidelity UI design generation - Gemini excels at SVG code generation',
    fallback: 'gemini-2.0-flash', // ⚠️ POLICY: OpenAI reserved for web search only
    minQuality: 8,
  },
  
  organize_team_meeting: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Team coordination - Gemini handles communication well',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },
  
  get_google_analytics_data: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'API integration tool - Gemini handles efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 5,
  },
  
  // ========================================
  // COMMUNICATION TOOLS (Internal)
  // ========================================
  
  sendMessageToAgent: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Internal agent communication - Gemini cost-effective',
    fallback: 'gemini-2.5-pro',
    minQuality: 5,
  },
  
  requestApproval: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Approval requests - Gemini articulates decisions clearly',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },
  create_meta_ads_campaign: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Marketing campaign structuring - Gemini handles creative copywriting well',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },

  // ========================================
  // DELIVERABLE GENERATION TOOLS
  // ========================================

  generate_professional_response: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Structured report generation - Gemini handles efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_pitch_deck: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'HTML pitch deck generation - Gemini handles structured content well',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },

  create_landing_page: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.5-pro',
    reason: 'Complex HTML generation requires high quality output',
    fallback: 'gemini-2.0-flash',
    minQuality: 8,
  },

  create_multi_page_website: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.5-pro',
    reason: 'Complex multi-page HTML generation requires high quality output',
    fallback: 'gemini-2.0-flash',
    minQuality: 8,
  },

  create_erd: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'ERD diagram generation - Gemini handles efficiently',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_email_template: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'HTML email template generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_heuristic_evaluation: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'UX heuristic evaluation - structured analysis',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_business_model_canvas: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Strategic canvas generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_slide_deck: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Slide generation - structured content',
    fallback: 'gemini-2.5-pro',
    minQuality: 7,
  },

  create_swot_analysis: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Strategic SWOT analysis generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  update_website: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Website content updates',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  generate_code_component: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.5-pro',
    reason: 'Code generation needs high quality output',
    fallback: 'gemini-2.0-flash',
    minQuality: 8,
  },

  predict_industry_trends: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Trend analysis and prediction',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_site_map: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Site structure generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_persona: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'User persona generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_comparison_matrix: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Comparison table generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_strategic_vision: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Strategy document generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  create_ad_creative: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Ad creative generation',
    fallback: 'gemini-2.5-pro',
    minQuality: 6,
  },

  deploy_to_cloudflare: {
    supportedModels: ['*'],
    preferredModel: 'gemini-2.0-flash',
    reason: 'Deployment orchestration tool',
    fallback: 'gemini-2.5-pro',
    minQuality: 5,
  },
};

/**
 * ToolModelRegistry - Production-Ready Tool-Model Compatibility Service
 */
export class ToolModelRegistry {
  /**
   * Get optimal model for a specific tool
   * 
   * @param toolName - Name of the tool
   * @param preferCheap - Prefer cost-optimized model (default: true)
   * @param currentComplexity - Task complexity score (0-10) for context
   * @returns Model name that guarantees tool compatibility
   * 
   * @example
   * ```typescript
   * // For web_search with cost optimization
   * const model = ToolModelRegistry.getModelForTool('web_search', true);
   * // Returns: 'gpt-4o-mini'
   * 
   * // For conduct_ai_interview with quality priority
   * const model = ToolModelRegistry.getModelForTool('conduct_ai_interview', false);
   * // Returns: 'gpt-4o'
   * ```
   */
  static getModelForTool(
    toolName: string,
    preferCheap: boolean = true,
    currentComplexity: number = 5
  ): string {
    const contract = TOOL_MODEL_CONTRACTS[toolName];
    
    if (!contract) {
      logger.warn('⚠️ Unknown tool requested - using safe default', {
        toolName,
        defaultModel: 'gemini-2.0-flash',
        recommendation: 'Add this tool to TOOL_MODEL_CONTRACTS',
      });
      return 'gemini-2.0-flash';
    }
    
    // Universal tools - use preference logic
    if (contract.supportedModels[0] === '*') {
      // High complexity or quality-critical? Use preferred model
      if (!preferCheap || currentComplexity >= 7 || (contract.minQuality && contract.minQuality >= 8)) {
        logger.info('🎯 Selected premium model for tool', {
          toolName,
          model: contract.preferredModel,
          reason: !preferCheap ? 'Quality priority' : `High complexity (${currentComplexity})`,
        });
        return contract.preferredModel;
      }
      
      // Otherwise, use fallback (cost-optimized)
      const costModel = contract.fallback || contract.preferredModel;
      logger.info('💰 Selected cost-optimized model for tool', {
        toolName,
        model: costModel,
        reason: 'Cost optimization',
      });
      return costModel;
    }
    
    // Model-specific tools (websearch etc) - select from supported list
    // These are OpenAI-only due to hosted tool requirements
    const cheapestFirst = ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo'];
    const qualityFirst = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'];
    
    const priorityList = preferCheap ? cheapestFirst : qualityFirst;
    
    for (const model of priorityList) {
      if (contract.supportedModels.includes(model)) {
        logger.info('✅ Selected compatible model for restricted tool', {
          toolName,
          model,
          supportedModels: contract.supportedModels,
          reason: contract.reason,
        });
        return model;
      }
    }
    
    // Fallback to preferred if no match found
    logger.warn('⚠️ No optimal model found in priority list, using preferred', {
      toolName,
      preferredModel: contract.preferredModel,
    });
    return contract.preferredModel;
  }
  
  /**
   * Validate if a tool is compatible with a specific model
   * 
   * @param toolName - Name of the tool
   * @param modelName - Name of the model
   * @returns true if compatible, false otherwise
   * 
   * @example
   * ```typescript
   * // Check if web_search works with gpt-4-turbo
   * const canUse = ToolModelRegistry.isToolCompatible('web_search', 'gpt-4-turbo');
   * // Returns: false
   * 
   * // Check if analyze_competitors works with deepseek-chat
   * const canUse = ToolModelRegistry.isToolCompatible('analyze_competitors', 'deepseek-chat');
   * // Returns: true (universal tool)
   * ```
   */
  static isToolCompatible(toolName: string, modelName: string): boolean {
    const contract = TOOL_MODEL_CONTRACTS[toolName];
    
    if (!contract) {
      logger.warn('⚠️ Unknown tool in compatibility check', {
        toolName,
        modelName,
        result: false,
      });
      return false;
    }
    
    // Universal tools work with everything
    if (contract.supportedModels[0] === '*') {
      return true;
    }
    
    // Check explicit support
    const compatible = contract.supportedModels.includes(modelName);
    
    if (!compatible) {
      logger.debug('❌ Tool-model incompatibility detected', {
        toolName,
        modelName,
        supportedModels: contract.supportedModels,
        reason: contract.reason,
      });
    }
    
    return compatible;
  }
  
  /**
   * Get all tools compatible with a specific model
   * 
   * @param modelName - Name of the model
   * @returns Array of tool names that work with this model
   */
  static getToolsForModel(modelName: string): string[] {
    const compatibleTools = Object.entries(TOOL_MODEL_CONTRACTS)
      .filter(([_, contract]) => 
        contract.supportedModels[0] === '*' || 
        contract.supportedModels.includes(modelName)
      )
      .map(([name]) => name);
    
    logger.debug('📦 Retrieved compatible tools for model', {
      modelName,
      toolCount: compatibleTools.length,
      tools: compatibleTools,
    });
    
    return compatibleTools;
  }
  
  /**
   * Find the cheapest model that supports ALL given tools
   * 
   * @param toolNames - Array of tool names
   * @param preferQuality - Prefer quality over cost (default: false)
   * @returns Model name or null if no model supports all tools
   * 
   * @example
   * ```typescript
   * // Find model for multiple tools
   * const model = ToolModelRegistry.findModelForTools(['web_search', 'analyze_competitors']);
   * // Returns: 'gpt-4o-mini' (supports both)
   * 
   * // Find quality model for multiple tools
   * const model = ToolModelRegistry.findModelForTools(['conduct_ai_interview', 'web_search'], true);
   * // Returns: 'gpt-4o' (best quality that supports both)
   * ```
   */
  static findModelForTools(toolNames: string[], preferQuality: boolean = false): string | null {
    if (toolNames.length === 0) {
      return null;
    }
    
    // Priority: Gemini for universal tools, OpenAI only for websearch-specific
    const modelPriority = preferQuality
      ? ['gemini-2.5-pro', 'gemini-2.0-flash', 'gpt-4o', 'gpt-4o-mini']
      : ['gemini-2.0-flash', 'gemini-2.5-pro', 'gpt-4o-mini', 'gpt-4o'];
    
    for (const model of modelPriority) {
      const allSupported = toolNames.every(tool => 
        this.isToolCompatible(tool, model)
      );
      
      if (allSupported) {
        logger.info('✅ Found model supporting all required tools', {
          model,
          toolCount: toolNames.length,
          tools: toolNames,
          priority: preferQuality ? 'quality' : 'cost',
        });
        return model;
      }
    }
    
    logger.error('❌ No model found that supports all tools', {
      toolNames,
      testedModels: modelPriority,
      recommendation: 'Check TOOL_MODEL_CONTRACTS for compatibility issues',
    });
    
    return null;
  }
  
  /**
   * Get detailed contract information for a tool
   * 
   * @param toolName - Name of the tool
   * @returns Contract details or null if tool unknown
   */
  static getToolContract(toolName: string): ToolModelContract | null {
    return TOOL_MODEL_CONTRACTS[toolName] || null;
  }
  
  /**
   * Validate tool-model pairing and suggest upgrade if needed
   * 
   * @param toolName - Name of the tool
   * @param currentModel - Currently selected model
   * @returns Validation result with upgrade recommendation
   */
  static validateAndSuggestUpgrade(
    toolName: string,
    currentModel: string
  ): {
    isCompatible: boolean;
    suggestedModel: string | null;
    reason: string;
  } {
    const contract = TOOL_MODEL_CONTRACTS[toolName];
    
    if (!contract) {
      return {
        isCompatible: false,
        suggestedModel: 'gemini-2.0-flash',
        reason: 'Unknown tool - using Gemini as safe default',
      };
    }
    
    const isCompatible = this.isToolCompatible(toolName, currentModel);
    
    if (isCompatible) {
      return {
        isCompatible: true,
        suggestedModel: null,
        reason: 'Current model supports this tool',
      };
    }
    
    // Not compatible - suggest upgrade
    const suggestedModel = this.getModelForTool(toolName, true);
    
    return {
      isCompatible: false,
      suggestedModel,
      reason: contract.reason,
    };
  }
  
  /**
   * Get provider-specific notes for a tool
   */
  static getProviderNotes(toolName: string, provider: 'openai' | 'deepseek'): string | null {
    const contract = TOOL_MODEL_CONTRACTS[toolName];
    return contract?.providerNotes?.[provider] || null;
  }
}
