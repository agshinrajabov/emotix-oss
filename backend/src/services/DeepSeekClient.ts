import OpenAI from 'openai';
import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { CostTrackingService } from './CostTrackingService';

/**
 * DeepSeek API Client
 * Compatible with OpenAI SDK (same API format)
 * 
 * Pricing: ~95% cheaper than GPT-4o
 * - Input: $0.014/1M tokens
 * - Output: $0.028/1M tokens
 */
export class DeepSeekClient {
  private static client: OpenAI | null = null;

  /**
   * Get or create DeepSeek client
   * Uses API key from GlobalSettings
   */
  static async getClient(): Promise<OpenAI | null> {
    try {
      // Check if already initialized
      if (this.client) {
        return this.client;
      }

      // Get API key from GlobalSettings
      const settingsRepo = AppDataSource.getRepository(GlobalSettings);
      const settings = await settingsRepo.findOne({ where: {} });

      if (!settings?.deepseekApiKey) {
        logger.warn('⚠️  DeepSeek API key not configured. Using OpenAI fallback.');
        return null;
      }

      // Initialize DeepSeek client (compatible with OpenAI SDK)
      this.client = new OpenAI({
        apiKey: settings.deepseekApiKey,
        baseURL: settings.deepseekApiEndpoint || 'https://api.deepseek.com/v1',
      });

      logger.info('✅ DeepSeek client initialized', {
        endpoint: settings.deepseekApiEndpoint,
      });

      return this.client;
    } catch (error: any) {
      // Don't log as error if it's just metadata not found (expected during startup)
      if (error.message?.includes('No metadata')) {
        // Silently return null - this is expected before database is fully initialized
        return null;
      }
      
      logger.warn('⚠️  DeepSeek client initialization skipped', {
        reason: error.message || 'Unknown error',
      });
      return null;
    }
  }

  /**
   * Create chat completion with DeepSeek
   * Falls back to OpenAI if DeepSeek unavailable
   * ✅ NOW WITH COST TRACKING
   */
  static async createChatCompletion(params: {
    messages: any; // Support both simple and complex OpenAI message formats
    temperature?: number;
    max_tokens?: number;
    response_format?: { type: 'json_object' | 'text' };
    tools?: any[]; // 🔥 Added tools support
    // 💰 NEW: Cost tracking params
    userId?: string;
    workspaceId?: string;
    agentId?: string;
    taskId?: string;
  }): Promise<{
    content: string;
    usage: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    };
    model: string;
    tool_calls?: any[]; // 🔥 Added tool calls return
  }> {
    const startTime = Date.now();
    const client = await this.getClient();

    // Fallback chain when DeepSeek is unavailable: Gemini → OpenAI (last resort)
    // ⚠️ POLICY: OpenAI reserved for web_search only. Try Gemini first.
    if (!client) {
      // 1. Try Gemini first (cost-effective)
      try {
        logger.warn('⚠️ DeepSeek unavailable, trying Gemini as fallback');
        const { GeminiClient } = await import('../framework/aiOrchestra/clients/GeminiClient');

        const systemMsg = params.messages.find((m: any) => m.role === 'system');
        const userMsg = params.messages.find((m: any) => m.role === 'user');

        const geminiResult = await GeminiClient.complete(
          (systemMsg as any)?.content || 'You are a helpful AI assistant.',
          (userMsg as any)?.content || params.messages.map((m: any) => m.content).join('\n'),
          {
            model: 'gemini-2.0-flash',
            temperature: params.temperature || 0.7,
            maxTokens: params.max_tokens || 800,
          }
        );

        // 💰 Track cost for Gemini fallback
        if (params.workspaceId) {
          await CostTrackingService.logApiCall({
            userId: params.userId,
            workspaceId: params.workspaceId,
            agentId: params.agentId,
            taskId: params.taskId,
            apiType: 'chat_completion',
            model: 'gemini-2.0-flash',
            endpoint: '/generateContent',
            inputTokens: geminiResult.inputTokens,
            outputTokens: geminiResult.outputTokens,
            executionTimeMs: Date.now() - startTime,
          });
        }

        return {
          content: geminiResult.content,
          usage: {
            prompt_tokens: geminiResult.inputTokens,
            completion_tokens: geminiResult.outputTokens,
            total_tokens: geminiResult.inputTokens + geminiResult.outputTokens,
          },
          model: 'gemini-2.0-flash',
        };
      } catch (geminiError) {
        logger.warn('⚠️ Gemini fallback also failed, using OpenAI as absolute last resort', {
          error: geminiError instanceof Error ? geminiError.message : 'Unknown',
        });
      }

      // 2. OpenAI as absolute last resort
      logger.warn('⚠️ DeepSeek + Gemini unavailable — absolute last resort: gpt-4o-mini');
      const OpenAIClient = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });

      const response = await OpenAIClient.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: params.messages as any,
        temperature: params.temperature || 0.7,
        max_tokens: Math.min(params.max_tokens || 800, 16384), // Clamp to GPT-4o-mini's max output
        tools: params.tools, // Pass tools
      });

      // 💰 Track cost for OpenAI fallback path
      if (params.workspaceId) {
        await CostTrackingService.logApiCall({
          userId: params.userId,
          workspaceId: params.workspaceId,
          agentId: params.agentId,
          taskId: params.taskId,
          apiType: 'chat_completion',
          model: 'gpt-4o-mini',
          endpoint: '/chat/completions',
          inputTokens: response.usage?.prompt_tokens || 0,
          outputTokens: response.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }

      return {
        content: response.choices[0]?.message?.content || '',
        usage: {
          prompt_tokens: response.usage?.prompt_tokens || 0,
          completion_tokens: response.usage?.completion_tokens || 0,
          total_tokens: response.usage?.total_tokens || 0,
        },
        model: 'gpt-4o-mini', // Absolute last resort
        tool_calls: response.choices[0]?.message?.tool_calls, // Return tool calls
      };
    }

    // Use DeepSeek
    try {
      const requestParams: any = {
        model: 'deepseek-chat',
        messages: params.messages as any,
        temperature: params.temperature || 0.7,
        max_tokens: Math.min(params.max_tokens || 800, 8192), // Clamp to DeepSeek's max output
        tools: params.tools, // Pass tools
      };
      
      // 🔥 Add response_format if specified (for JSON mode)
      if (params.response_format?.type === 'json_object') {
        requestParams.response_format = { type: 'json_object' };
      }
      
      // 🔥 Retry logic for transient errors (404, premature close, network issues)
      let response;
      let lastError: any = null;
      const maxRetries = 2;
      
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          response = await client.chat.completions.create(requestParams);
          break; // Success, exit retry loop
        } catch (retryError: any) {
          lastError = retryError;
          const is404 = retryError.status === 404 || retryError.statusCode === 404;
          const isPrematureClose = retryError.code === 'ERR_STREAM_PREMATURE_CLOSE' || 
                                   retryError.message?.includes('Premature close');
          const isNetworkError = retryError.code === 'ECONNRESET' || 
                                 retryError.code === 'ETIMEDOUT' ||
                                 retryError.code === 'ENOTFOUND';
          const isTransient = (is404 || isPrematureClose || isNetworkError) && attempt < maxRetries;
          
          if (isTransient) {
            // Wait a bit before retrying (exponential backoff)
            const delayMs = Math.pow(2, attempt) * 1000; // 1s, 2s
            const errorType = is404 ? '404' : isPrematureClose ? 'premature close' : 'network';
            logger.warn(`⚠️ DeepSeek API error (${errorType}), retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries + 1})`, {
              error: retryError.message,
              code: retryError.code,
              attempt: attempt + 1,
            });
            await new Promise(resolve => setTimeout(resolve, delayMs));
            continue;
          } else {
            // Not a transient error or out of retries, throw
            throw retryError;
          }
        }
      }
      
      if (!response) {
        throw lastError || new Error('Failed to get response from DeepSeek after retries');
      }

      let content = response.choices[0]?.message?.content || '';
      
      // 🛡️ PRODUCTION: Clean markdown code fences from DeepSeek response
      // DeepSeek often wraps JSON in ```json...``` which breaks JSON.parse()
      if (content.includes('```')) {
        content = content
          .replace(/```json\s*/g, '') // Remove ```json
          .replace(/```\s*/g, '')      // Remove ``` 
          .trim();
        
        logger.info('🧹 Cleaned markdown code fences from DeepSeek response');
      }

      // 💰 Track cost for DeepSeek success path
      if (params.workspaceId) {
        await CostTrackingService.logApiCall({
          userId: params.userId,
          workspaceId: params.workspaceId,
          agentId: params.agentId,
          taskId: params.taskId,
          apiType: 'chat_completion',
          model: 'deepseek-chat',
          endpoint: '/chat/completions',
          inputTokens: response.usage?.prompt_tokens || 0,
          outputTokens: response.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }

      return {
        content,
        usage: {
          prompt_tokens: response.usage?.prompt_tokens || 0,
          completion_tokens: response.usage?.completion_tokens || 0,
          total_tokens: response.usage?.total_tokens || 0,
        },
        model: 'deepseek-chat',
        tool_calls: response.choices[0]?.message?.tool_calls, // Return tool calls
      };
    } catch (error: any) {
      // Get actual endpoint from settings for better error logging
      const settingsRepo = AppDataSource.getRepository(GlobalSettings);
      const settings = await settingsRepo.findOne({ where: {} });
      const actualEndpoint = settings?.deepseekApiEndpoint || 'https://api.deepseek.com/v1';
      
      logger.error('❌ DeepSeek API error, falling back to OpenAI', {
        error: error.message,
        statusCode: error.status || error.statusCode,
        errorCode: error.code,
        errorBody: error.error || error.body,
        errorResponse: error.response?.data || error.response,
        endpoint: `${actualEndpoint}/chat/completions`,
        model: 'deepseek-chat',
        hasApiKey: !!settings?.deepseekApiKey,
        apiKeyLength: settings?.deepseekApiKey?.length || 0,
      });

      // Fallback to OpenAI on error
      const OpenAIClient = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });

      const response = await OpenAIClient.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: params.messages as any,
        temperature: params.temperature || 0.7,
        max_tokens: Math.min(params.max_tokens || 800, 16384), // Clamp to GPT-4o-mini's max output
      });

      // 💰 Track cost for error fallback path
      if (params.workspaceId) {
        await CostTrackingService.logApiCall({
          userId: params.userId,
          workspaceId: params.workspaceId,
          agentId: params.agentId,
          taskId: params.taskId,
          apiType: 'chat_completion',
          model: 'gpt-4o-mini',
          endpoint: '/chat/completions',
          inputTokens: response.usage?.prompt_tokens || 0,
          outputTokens: response.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }

      return {
        content: response.choices[0]?.message?.content || '',
        usage: {
          prompt_tokens: response.usage?.prompt_tokens || 0,
          completion_tokens: response.usage?.completion_tokens || 0,
          total_tokens: response.usage?.total_tokens || 0,
        },
        model: 'gpt-4o-mini', // Fallback model
        tool_calls: response.choices[0]?.message?.tool_calls, // Return tool calls
      };
    }
  }

  /**
   * Test DeepSeek connection
   */
  static async testConnection(): Promise<boolean> {
    try {
      const client = await this.getClient();
      if (!client) return false;

      const response = await client.chat.completions.create({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 10,
      });

      logger.info('✅ DeepSeek connection test successful');
      return !!response.choices[0]?.message?.content;
    } catch (error: any) {
      logger.error('❌ DeepSeek connection test failed', {
        error: error.message,
      });
      return false;
    }
  }
}

