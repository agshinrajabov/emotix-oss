/**
 * Gemini 3 Pro API Client
 * 
 * Professional integration with Google's Gemini API.
 * Supports Gemini 3 Pro (reasoning), Gemini 2.5 Flash (fast), and context caching.
 * 
 * Cost optimization:
 * - Gemini 3 Pro: $2 input / $12 output (81% cheaper than OpenAI o1)
 * - Batch mode: 50% discount
 * - Context caching: $0.20 per 1M tokens
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from '../../../config/logger';
import { ModelExecutionResult, ModelExecutionOptions } from '../types/ModelDefinition';
import { GeminiRateLimiter } from '../GeminiRateLimiter';

export class GeminiClient {
  private static client: GoogleGenerativeAI | null = null;

  /**
   * Initialize Gemini client
   */
  private static getClient(): GoogleGenerativeAI {
    if (!this.client) {
      const apiKey = process.env.GOOGLE_AI_API_KEY;
      if (!apiKey) {
        throw new Error('GOOGLE_AI_API_KEY not configured');
      }
      this.client = new GoogleGenerativeAI(apiKey);
    }
    return this.client;
  }

  /**
   * Execute Gemini completion
   */
  static async complete(
    systemPrompt: string,
    userPrompt: string,
    options: ModelExecutionOptions
  ): Promise<ModelExecutionResult> {
    const startTime = Date.now();

    try {
      const client = this.getClient();
      const model = client.getGenerativeModel({ model: options.model || 'gemini-2.0-flash' });

      logger.info('🚀 Gemini API call started', {
        model: options.model,
        temperature: options.temperature,
        useCache: options.useCache,
        batchMode: options.batchMode,
      });

      // Build generation config
      const generationConfig: any = {
        temperature: options.temperature || 0.7,
        maxOutputTokens: options.maxTokens || 8192,
        topP: options.topP || 0.95,
        // 🔥 PROFESSIONAL: Force JSON output with response_mime_type
        responseMimeType: options.jsonMode ? 'application/json' : 'text/plain',
        // Structured output: enforce exact schema shape (prevents missing fields)
        ...(options.responseSchema && options.jsonMode ? { responseSchema: options.responseSchema } : {}),
      };

      // Gemini 3 Pro specific: thinking budget
      if (options.model?.includes('3-pro') && options.thinkingBudget) {
        generationConfig.thinkingBudget = options.thinkingBudget;
      }

      // Combine system and user prompt (Gemini doesn't have separate system role)
      const fullPrompt = `${systemPrompt}\n\n${userPrompt}`;

      // Acquire rate limiter slot before calling Gemini
      await GeminiRateLimiter.acquire();

      // Generate content
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
        generationConfig,
      });

      const response = result.response;
      let text = response.text();
      
      // 🔥 Clean markdown code blocks from Gemini responses
      // Gemini often wraps JSON in ```json ... ``` blocks
      if (text.includes('```')) {
        text = text
          .replace(/```json\s*/g, '')
          .replace(/```\s*/g, '')
          .trim();
        logger.info('🧹 Cleaned markdown code blocks from Gemini response');
      }

      // Extract usage metadata
      const usageMetadata = (response as any).usageMetadata || {};
      const inputTokens = usageMetadata.promptTokenCount || 0;
      const outputTokens = usageMetadata.candidatesTokenCount || 0;
      const cachedTokens = usageMetadata.cachedContentTokenCount || 0;
      
      // Thinking tokens (Gemini 3 Pro specific)
      const thinkingTokens = usageMetadata.thinkingTokenCount || 0;
      
      const totalTokens = inputTokens + outputTokens + thinkingTokens;

      // Calculate cost
      const pricing = this.getPricing(options.model || 'gemini-3-pro-preview', options.batchMode);
      const cost = this.calculateCost(inputTokens, outputTokens, thinkingTokens, cachedTokens, pricing);

      const latency = Date.now() - startTime;

      logger.info('✅ Gemini API call completed', {
        model: options.model,
        inputTokens,
        outputTokens,
        thinkingTokens,
        cachedTokens,
        totalTokens,
        cost: `$${cost.toFixed(6)}`,
        latency: `${latency}ms`,
      });

      return {
        content: text,
        model: options.model || 'gemini-3-pro-preview',
        provider: 'google',
        inputTokens,
        outputTokens,
        thinkingTokens: thinkingTokens > 0 ? thinkingTokens : undefined,
        cachedTokens: cachedTokens > 0 ? cachedTokens : undefined,
        totalTokens,
        cost,
        costBreakdown: {
          input: (inputTokens / 1000000) * pricing.input,
          output: (outputTokens / 1000000) * pricing.output,
          thinking: thinkingTokens > 0 ? (thinkingTokens / 1000000) * pricing.output : undefined,
          cached: cachedTokens > 0 ? (cachedTokens / 1000000) * pricing.cached : undefined,
        },
        latency,
        finishReason: 'stop',
        metadata: {
          usageMetadata,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Detect transient errors: 503 overload + 429 rate limiting
      const isTransient =
        errorMessage.includes('503') ||
        errorMessage.includes('overloaded') ||
        errorMessage.includes('429') ||
        errorMessage.includes('too many requests') ||
        errorMessage.includes('resource exhausted') ||
        errorMessage.includes('resource_exhausted');

      const is429 =
        errorMessage.includes('429') ||
        errorMessage.includes('too many requests') ||
        errorMessage.includes('resource exhausted') ||
        errorMessage.includes('resource_exhausted');

      if (is429) {
        // Report to rate limiter so it backs off dynamically
        GeminiRateLimiter.reportRateLimit();
      }

      if (isTransient) {
        logger.warn('⚠️ Gemini API transient error (will retry)', {
          model: options.model,
          error: errorMessage,
          is429,
          note: 'ErrorRecoverySystem will automatically retry',
        });
      } else {
        // Only log as error for non-transient failures
        logger.error('❌ Gemini API call failed', {
          model: options.model,
          error: errorMessage,
        });
      }

      throw error;
    }
  }

  /**
   * Get pricing for model (per 1M tokens in USD)
   * Source: https://ai.google.dev/gemini-api/docs/pricing (2025)
   */
  private static getPricing(model: string, batchMode: boolean = false): {
    input: number;
    output: number;
    cached: number;
  } {
    let pricing = {
      input: 1.25,
      output: 10.00,
      cached: 0.31, // 75% discount on input
    };

    // 🔧 Gemini 2.5 Pro - Official pricing (up to 200K context)
    // Input: $1.25/M, Output: $10.00/M (includes thinking tokens)
    if (model.includes('2.5-pro')) {
      pricing = {
        input: 1.25,
        output: 10.00,
        cached: 0.31, // 75% discount
      };
    }
    // Gemini 3 Pro Preview (reasoning model)
    else if (model.includes('3-pro')) {
      pricing = {
        input: 2.00,
        output: 12.00,
        cached: 0.50,
      };
    } 
    // 🔧 Gemini 2.0 Flash - Official pricing
    // Input: $0.10/M, Output: $0.40/M
    else if (model.includes('2.0-flash') || model.includes('flash')) {
      pricing = {
        input: 0.10,
        output: 0.40,
        cached: 0.025,
      };
    }

    // Batch mode discount (50%)
    if (batchMode) {
      pricing.input *= 0.5;
      pricing.output *= 0.5;
    }

    return pricing;
  }

  /**
   * Calculate cost
   */
  private static calculateCost(
    inputTokens: number,
    outputTokens: number,
    thinkingTokens: number,
    cachedTokens: number,
    pricing: { input: number; output: number; cached: number }
  ): number {
    const inputCost = (inputTokens / 1000000) * pricing.input;
    const outputCost = (outputTokens / 1000000) * pricing.output;
    const thinkingCost = (thinkingTokens / 1000000) * pricing.output; // Thinking uses output pricing
    const cachedCost = (cachedTokens / 1000000) * pricing.cached;

    return inputCost + outputCost + thinkingCost + cachedCost;
  }

  /**
   * Test Gemini connection
   */
  static async testConnection(): Promise<boolean> {
    try {
      const result = await this.complete(
        'You are a helpful assistant.',
        'Say "Hello from Gemini!"',
        { model: 'gemini-2.0-flash', temperature: 0.7 }
      );

      logger.info('✅ Gemini connection test successful', {
        response: result.content.substring(0, 100),
        cost: `$${result.cost.toFixed(6)}`,
      });

      return true;
    } catch (error) {
      logger.error('❌ Gemini connection test failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}

