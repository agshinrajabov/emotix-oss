/**
 * AI Model Registry
 * 
 * Central registry for all AI models.
 * Defines capabilities, pricing, and optimal use cases.
 * 
 * COST OPTIMIZATION: DeepSeek (95% savings) → Gemini 3 Pro (81% savings) → GPT-4o (baseline)
 */

import { logger } from '../../config/logger';
import { ModelDefinition, ModelTier, ModelProvider } from './types/ModelDefinition';

export class ModelRegistry {
  private static models: Map<string, ModelDefinition> = new Map();
  private static initialized = false;

  /**
   * Initialize model registry with all available models
   */
  static initialize(): void {
    if (this.initialized) return;

    logger.info('🎵 Initializing AI Model Orchestra...');

    // Register all models
    this.registerDeepSeekModels();
    this.registerGeminiModels();
    this.registerOpenAIModels();

    this.initialized = true;
    logger.info(`✅ Model Orchestra initialized with ${this.models.size} models`);
  }

  /**
   * DeepSeek Models - COST-EFFECTIVE TIER
   * 95% cost savings for simple tasks
   */
  private static registerDeepSeekModels(): void {
    this.models.set('deepseek-chat', {
      id: 'deepseek-chat',
      provider: 'deepseek',
      name: 'deepseek-chat',
      displayName: 'DeepSeek Chat',
      tier: 'cost-effective',
      
      pricing: {
        input: 0.27,   // $0.27 per 1M tokens (cache miss)
        output: 1.10,  // $1.10 per 1M tokens (cache miss)
      },
      
      capabilities: {
        classification: true,
        toolSelection: true,
        simpleAnalysis: true,
        complexReasoning: false, // Use Gemini for this
        multiStepPlanning: false,
        strategicThinking: false,
        multimodal: false,
        vision: false,
        audio: false,
        
        // Tool compatibility
        supportsWebSearch: false, // ❌ DeepSeek does NOT support web_search
        supportsHostedTools: false,
        
        maxContextTokens: 32000,
        supportsCaching: false,
        supportsBatch: false,
        
        averageLatency: 'low',
        reliability: 'good',
      },
      
      bestFor: [
        'Tool selection and classification',
        'Simple Q&A',
        'Quick decisions',
        'Data extraction',
        'Format conversion',
        'Basic analysis',
      ],
      
      notRecommendedFor: [
        'Complex reasoning',
        'Multi-step planning',
        'Strategic thinking',
        'High-stakes decisions',
        'Multimodal tasks',
      ],
      
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      maxTokensPerRequest: 32000,
      maxRequestsPerMinute: 100,
    });
  }

  /**
   * Gemini Models - REASONING TIER
   * 81% cost savings vs OpenAI o1 for complex reasoning
   */
  private static registerGeminiModels(): void {
    this.models.set('gemini-3-pro', {
      id: 'gemini-3-pro',
      provider: 'google',
      name: 'gemini-3-pro-preview',
      displayName: 'Gemini 3 Pro',
      tier: 'reasoning',
      
      pricing: {
        input: 2.00,   // $2 per 1M tokens
        output: 12.00, // $12 per 1M tokens (includes thinking tokens)
        thinking: 12.00, // Thinking tokens included in output
        cached: 0.20,  // $0.20 per 1M cached tokens
      },
      
      capabilities: {
        classification: true,
        toolSelection: true,
        simpleAnalysis: true,
        complexReasoning: true, // 🎯 EXCELLENT for this!
        multiStepPlanning: true,
        strategicThinking: true,
        multimodal: true,
        vision: true,
        audio: false,
        
        // Tool compatibility
        supportsWebSearch: false, // ❌ Gemini does NOT support OpenAI's web_search
        supportsHostedTools: false,
        
        maxContextTokens: 1000000, // 1M context window!
        supportsCaching: true,
        supportsBatch: true, // 50% discount!
        
        averageLatency: 'medium',
        reliability: 'excellent',
      },
      
      bestFor: [
        'Complex reasoning and analysis',
        'Multi-step planning',
        'Strategic decision making',
        'AutoPOAgent project analysis',
        'Quality prediction',
        'Long context tasks',
        'Agentic workflows',
      ],
      
      notRecommendedFor: [
        'Simple tasks (use DeepSeek)',
        'High-volume simple queries',
        'When speed is critical',
      ],
      
      apiKeyEnv: 'GOOGLE_AI_API_KEY',
      maxTokensPerRequest: 1000000,
      maxRequestsPerMinute: 60,
    });

    // Gemini 2.5 Flash - BALANCED
    this.models.set('gemini-flash', {
      id: 'gemini-flash',
      provider: 'google',
      name: 'gemini-2.0-flash',
      displayName: 'Gemini 2.5 Flash',
      tier: 'mini',
      
      pricing: {
        input: 0.10,   // $0.10 per 1M tokens
        output: 0.40,  // $0.40 per 1M tokens
      },
      
      capabilities: {
        classification: true,
        toolSelection: true,
        simpleAnalysis: true,
        complexReasoning: false,
        multiStepPlanning: false,
        strategicThinking: false,
        multimodal: true,
        vision: true,
        audio: true,
        
        // Tool compatibility
        supportsWebSearch: false, // ❌ Gemini does NOT support OpenAI's web_search
        supportsHostedTools: false,
        
        maxContextTokens: 1000000,
        supportsCaching: true,
        supportsBatch: false,
        
        averageLatency: 'very_low',
        reliability: 'good',
      },
      
      bestFor: [
        'Quick responses',
        'Simple multimodal tasks',
        'High-volume processing',
        'Image understanding',
      ],
      
      notRecommendedFor: [
        'Complex reasoning (use Gemini 3 Pro)',
        'Strategic planning',
      ],
      
      apiKeyEnv: 'GOOGLE_AI_API_KEY',
      maxTokensPerRequest: 1000000,
      maxRequestsPerMinute: 100,
    });
  }

  /**
   * OpenAI Models - GENERAL TIER
   * Baseline for comparison, excellent multimodal
   */
  private static registerOpenAIModels(): void {
    this.models.set('gpt-4o', {
      id: 'gpt-4o',
      provider: 'openai',
      name: 'gpt-4o',
      displayName: 'GPT-4o',
      tier: 'general',
      
      pricing: {
        input: 2.50,   // $2.50 per 1M tokens
        output: 10.00, // $10 per 1M tokens
      },
      
      capabilities: {
        classification: true,
        toolSelection: true,
        simpleAnalysis: true,
        complexReasoning: true,
        multiStepPlanning: true,
        strategicThinking: false, // Use Gemini 3 Pro for this
        multimodal: true,
        vision: true,
        audio: true,
        
        // Tool compatibility
        supportsWebSearch: true, // ✅ GPT-4o SUPPORTS web_search
        supportsHostedTools: true,
        
        maxContextTokens: 128000,
        supportsCaching: false,
        supportsBatch: false,
        
        averageLatency: 'low',
        reliability: 'excellent',
      },
      
      bestFor: [
        'Standard agent tasks',
        'Multimodal understanding',
        'Quick responses',
        'General UX work',
        'Deliverable creation',
        'Web search research', // ← Added
      ],
      
      notRecommendedFor: [
        'Simple tasks (use DeepSeek)',
        'Complex reasoning (use Gemini 3 Pro)',
        'When cost is primary concern',
      ],
      
      apiKeyEnv: 'OPENAI_API_KEY',
      maxTokensPerRequest: 128000,
      maxRequestsPerMinute: 500,
    });

    this.models.set('gpt-4o-mini', {
      id: 'gpt-4o-mini',
      provider: 'openai',
      name: 'gpt-4o-mini',
      displayName: 'GPT-4o Mini',
      tier: 'mini',
      
      pricing: {
        input: 0.15,   // $0.15 per 1M tokens
        output: 0.60,  // $0.60 per 1M tokens
      },
      
      capabilities: {
        classification: true,
        toolSelection: true,
        simpleAnalysis: true,
        complexReasoning: false,
        multiStepPlanning: false,
        strategicThinking: false,
        multimodal: true,
        vision: true,
        audio: false,
        
        // Tool compatibility
        supportsWebSearch: true, // ✅ GPT-4o-mini SUPPORTS web_search
        supportsHostedTools: true,
        
        maxContextTokens: 128000,
        supportsCaching: false,
        supportsBatch: false,
        
        averageLatency: 'very_low',
        reliability: 'good',
      },
      
      bestFor: [
        'Simple chat interactions',
        'Quick responses',
        'High-volume tasks',
        'User-facing conversations',
        'Web search tasks', // ← Added
      ],
      
      notRecommendedFor: [
        'Complex reasoning',
        'Strategic planning',
        'High-quality deliverables',
      ],
      
      apiKeyEnv: 'OPENAI_API_KEY',
      maxTokensPerRequest: 128000,
      maxRequestsPerMinute: 1000,
    });
  }

  /**
   * Get model by ID
   */
  static getModel(modelId: string): ModelDefinition | null {
    this.initialize();
    return this.models.get(modelId) || null;
  }

  /**
   * Get all models
   */
  static getAllModels(): ModelDefinition[] {
    this.initialize();
    return Array.from(this.models.values());
  }

  /**
   * Get models by tier
   */
  static getModelsByTier(tier: ModelTier): ModelDefinition[] {
    this.initialize();
    return Array.from(this.models.values()).filter(m => m.tier === tier);
  }

  /**
   * Get models by provider
   */
  static getModelsByProvider(provider: ModelProvider): ModelDefinition[] {
    this.initialize();
    return Array.from(this.models.values()).filter(m => m.provider === provider);
  }

  /**
   * Get cheapest model for capability
   */
  static getCheapestModelForCapability(capability: keyof ModelDefinition['capabilities']): ModelDefinition | null {
    this.initialize();
    
    const capableModels = Array.from(this.models.values())
      .filter(m => m.capabilities[capability]);
    
    if (capableModels.length === 0) return null;
    
    // Sort by average cost (input + output)
    capableModels.sort((a, b) => {
      const avgA = (a.pricing.input + a.pricing.output) / 2;
      const avgB = (b.pricing.input + b.pricing.output) / 2;
      return avgA - avgB;
    });
    
    return capableModels[0];
  }
}

// Auto-initialize on import
ModelRegistry.initialize();

