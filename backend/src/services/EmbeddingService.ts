import OpenAI from 'openai';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { CostTrackingService } from './CostTrackingService';
import { OpenAIQuotaManager } from './OpenAIQuotaManager';

/**
 * EmbeddingService - Production-Grade Text Embedding Service
 * 
 * FEATURES:
 * - Quota protection (prevents 429 cascading failures)
 * - Automatic retry with exponential backoff
 * - Graceful degradation (optional fallback to empty embedding)
 * - Cost tracking
 * - Rate limit handling
 */
export class EmbeddingService {
  private static openai = new OpenAI({
    apiKey: config.openai.apiKey,
  });

  // Model configuration
  private static readonly EMBEDDING_MODEL = 'text-embedding-3-small';
  private static readonly EMBEDDING_DIMENSIONS = 1536;
  private static readonly MAX_TOKENS = 8191; // Max tokens for embedding model
  
  // Retry configuration
  private static readonly MAX_RETRIES = 3;
  private static readonly INITIAL_DELAY_MS = 1000;
  private static readonly MAX_DELAY_MS = 10000;

  /**
   * Generate embedding vector for a single text
   * @param text - Text to embed
   * @param trackingParams - Optional params for cost tracking
   * @param options - Additional options for graceful degradation
   */
  static async generateEmbedding(
    text: string, 
    trackingParams?: { 
      userId?: string; 
      workspaceId?: string; 
      agentId?: string;
      taskId?: string;
    },
    options?: {
      throwOnError?: boolean; // Default: true. If false, returns null on error
    }
  ): Promise<number[]> {
    const startTime = Date.now();
    const throwOnError = options?.throwOnError ?? true;
    
    // 🔒 QUOTA CHECK: Prevent calls when quota is exhausted
    const quotaCheck = await OpenAIQuotaManager.checkQuota();
    if (!quotaCheck.canProceed) {
      logger.warn('🚫 Embedding blocked - quota exhausted', {
        textLength: text.length,
        workspaceId: trackingParams?.workspaceId,
        retryAfter: quotaCheck.status.retryAfter,
      });
      
      if (throwOnError) {
        throw new EmbeddingError(
          'Embedding service temporarily unavailable due to quota limits',
          'quota_exhausted',
          true // retryable
        );
      }
      return []; // Graceful degradation: return empty embedding
    }
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.MAX_RETRIES; attempt++) {
      try {
        // Truncate text if too long
        const truncatedText = this.truncateText(text);

        logger.debug('Generating embedding', {
          textLength: text.length,
          truncatedLength: truncatedText.length,
          attempt: attempt + 1,
        });

        const response = await this.openai.embeddings.create({
          model: this.EMBEDDING_MODEL,
          input: truncatedText,
          encoding_format: 'float',
        });

        const embedding = response.data[0].embedding;

        // ✅ Record success for quota tracking
        OpenAIQuotaManager.recordSuccess();

        logger.debug('Embedding generated successfully', {
          dimensions: embedding.length,
          usage: response.usage,
          attempt: attempt + 1,
        });
        
        // Track embedding cost
        if (trackingParams && response.usage) {
          // Don't await - fire and forget to not block
          CostTrackingService.logApiCall({
            userId: trackingParams.userId,
            workspaceId: trackingParams.workspaceId,
            agentId: trackingParams.agentId,
            taskId: trackingParams.taskId,
            apiType: 'embedding',
            model: this.EMBEDDING_MODEL,
            endpoint: '/embeddings',
            inputTokens: response.usage.prompt_tokens || response.usage.total_tokens || 0,
            outputTokens: 0,
            executionTimeMs: Date.now() - startTime,
          }).catch(err => {
            logger.warn('Failed to track embedding cost', { error: err.message });
          });
        }

        return embedding;
        
      } catch (error: any) {
        lastError = error;
        const errorMessage = error?.message || 'Unknown error';
        const statusCode = error?.status || error?.statusCode;
        
        // Check if quota/billing error
        if (OpenAIQuotaManager.isQuotaError(error)) {
          OpenAIQuotaManager.recordQuotaError(error, trackingParams?.workspaceId);
          
          logger.error('💳 Embedding failed - quota exhausted', {
            error: errorMessage,
            textLength: text.length,
            workspaceId: trackingParams?.workspaceId,
          });
          
          if (throwOnError) {
            throw new EmbeddingError(
              'Embedding service temporarily unavailable due to quota limits',
              'quota_exhausted',
              true
            );
          }
          return []; // Graceful degradation
        }
        
        // Check if rate limit (temporary, retry)
        if (OpenAIQuotaManager.isRateLimitError(error) || statusCode === 429) {
          const delay = Math.min(
            this.INITIAL_DELAY_MS * Math.pow(2, attempt) + Math.random() * 1000,
            this.MAX_DELAY_MS
          );
          
          logger.warn(`⏳ Embedding rate limited, retrying in ${delay}ms`, {
            attempt: attempt + 1,
            maxRetries: this.MAX_RETRIES,
            textLength: text.length,
          });
          
          await this.sleep(delay);
          continue; // Retry
        }
        
        // Check if retryable error (network, timeout)
        if (this.isRetryableError(error) && attempt < this.MAX_RETRIES - 1) {
          const delay = Math.min(
            this.INITIAL_DELAY_MS * Math.pow(2, attempt) + Math.random() * 500,
            this.MAX_DELAY_MS
          );
          
          logger.warn(`🔄 Embedding failed, retrying in ${delay}ms`, {
            error: errorMessage,
            attempt: attempt + 1,
            maxRetries: this.MAX_RETRIES,
          });
          
          await this.sleep(delay);
          continue;
        }
        
        // Non-retryable error, break
        logger.error('❌ Embedding failed (non-retryable)', {
          error: errorMessage,
          statusCode,
          textLength: text.length,
          attempt: attempt + 1,
        });
        break;
      }
    }
    
    // All retries exhausted
    if (throwOnError) {
      throw new EmbeddingError(
        `Failed to generate embedding: ${lastError?.message || 'Unknown error'}`,
        'generation_failed',
        false
      );
    }
    
    return []; // Graceful degradation
  }

  /**
   * Generate embeddings for multiple texts (batch processing)
   * @param texts - Array of texts to embed
   * @param trackingParams - Optional params for cost tracking
   * @param options - Additional options
   */
  static async generateEmbeddings(
    texts: string[],
    trackingParams?: { 
      userId?: string; 
      workspaceId?: string; 
      agentId?: string;
      taskId?: string;
    },
    options?: {
      throwOnError?: boolean;
    }
  ): Promise<number[][]> {
    const startTime = Date.now();
    const throwOnError = options?.throwOnError ?? true;
    
    // 🔒 QUOTA CHECK
    const quotaCheck = await OpenAIQuotaManager.checkQuota();
    if (!quotaCheck.canProceed) {
      logger.warn('🚫 Batch embedding blocked - quota exhausted', {
        count: texts.length,
        workspaceId: trackingParams?.workspaceId,
      });
      
      if (throwOnError) {
        throw new EmbeddingError(
          'Embedding service temporarily unavailable due to quota limits',
          'quota_exhausted',
          true
        );
      }
      return texts.map(() => []); // Return empty embeddings
    }
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.MAX_RETRIES; attempt++) {
      try {
        // Truncate all texts
        const truncatedTexts = texts.map((text) => this.truncateText(text));

        logger.debug('Generating batch embeddings', {
          count: texts.length,
          attempt: attempt + 1,
        });

        const response = await this.openai.embeddings.create({
          model: this.EMBEDDING_MODEL,
          input: truncatedTexts,
          encoding_format: 'float',
        });

        const embeddings = response.data.map((item) => item.embedding);

        // ✅ Record success
        OpenAIQuotaManager.recordSuccess();

        logger.debug('Batch embeddings generated successfully', {
          count: embeddings.length,
          usage: response.usage,
        });
        
        // Track cost (fire and forget)
        if (trackingParams && response.usage) {
          CostTrackingService.logApiCall({
            userId: trackingParams.userId,
            workspaceId: trackingParams.workspaceId,
            agentId: trackingParams.agentId,
            taskId: trackingParams.taskId,
            apiType: 'embedding',
            model: this.EMBEDDING_MODEL,
            endpoint: '/embeddings',
            inputTokens: response.usage.prompt_tokens || response.usage.total_tokens || 0,
            outputTokens: 0,
            executionTimeMs: Date.now() - startTime,
          }).catch(err => {
            logger.warn('Failed to track batch embedding cost', { error: err.message });
          });
        }

        return embeddings;
        
      } catch (error: any) {
        lastError = error;
        
        // Handle quota error
        if (OpenAIQuotaManager.isQuotaError(error)) {
          OpenAIQuotaManager.recordQuotaError(error, trackingParams?.workspaceId);
          
          if (throwOnError) {
            throw new EmbeddingError(
              'Embedding service temporarily unavailable due to quota limits',
              'quota_exhausted',
              true
            );
          }
          return texts.map(() => []);
        }
        
        // Handle rate limit
        if (OpenAIQuotaManager.isRateLimitError(error) || error?.status === 429) {
          const delay = Math.min(
            this.INITIAL_DELAY_MS * Math.pow(2, attempt) + Math.random() * 1000,
            this.MAX_DELAY_MS
          );
          
          logger.warn(`⏳ Batch embedding rate limited, retrying in ${delay}ms`, {
            attempt: attempt + 1,
            count: texts.length,
          });
          
          await this.sleep(delay);
          continue;
        }
        
        // Handle retryable error
        if (this.isRetryableError(error) && attempt < this.MAX_RETRIES - 1) {
          const delay = Math.min(
            this.INITIAL_DELAY_MS * Math.pow(2, attempt),
            this.MAX_DELAY_MS
          );
          
          await this.sleep(delay);
          continue;
        }
        
        // Non-retryable
        logger.error('❌ Batch embedding failed', {
          error: error?.message,
          count: texts.length,
        });
        break;
      }
    }
    
    if (throwOnError) {
      throw new EmbeddingError(
        `Failed to generate batch embeddings: ${lastError?.message || 'Unknown error'}`,
        'generation_failed',
        false
      );
    }
    
    return texts.map(() => []);
  }

  /**
   * Calculate cosine similarity between two embeddings
   * Returns a value between -1 and 1 (higher = more similar)
   */
  static cosineSimilarity(embedding1: number[], embedding2: number[]): number {
    if (embedding1.length !== embedding2.length) {
      throw new Error('Embeddings must have the same dimensions');
    }

    let dotProduct = 0;
    let magnitude1 = 0;
    let magnitude2 = 0;

    for (let i = 0; i < embedding1.length; i++) {
      dotProduct += embedding1[i] * embedding2[i];
      magnitude1 += embedding1[i] * embedding1[i];
      magnitude2 += embedding2[i] * embedding2[i];
    }

    magnitude1 = Math.sqrt(magnitude1);
    magnitude2 = Math.sqrt(magnitude2);

    if (magnitude1 === 0 || magnitude2 === 0) {
      return 0;
    }

    return dotProduct / (magnitude1 * magnitude2);
  }

  /**
   * Find most similar embeddings from a list
   * Returns array of {index, similarity} sorted by similarity (descending)
   */
  static findMostSimilar(
    queryEmbedding: number[],
    candidateEmbeddings: number[][],
    topK: number = 5
  ): Array<{ index: number; similarity: number }> {
    const similarities = candidateEmbeddings.map((embedding, index) => ({
      index,
      similarity: this.cosineSimilarity(queryEmbedding, embedding),
    }));

    // Sort by similarity (descending) and return top K
    return similarities.sort((a, b) => b.similarity - a.similarity).slice(0, topK);
  }

  /**
   * Truncate text to fit within token limit
   * Rough estimate: 1 token ≈ 4 characters
   */
  private static truncateText(text: string): string {
    const maxChars = this.MAX_TOKENS * 4;
    if (text.length <= maxChars) {
      return text;
    }

    logger.warn('Text truncated for embedding', {
      originalLength: text.length,
      truncatedLength: maxChars,
    });

    return text.substring(0, maxChars);
  }

  /**
   * Calculate embedding cost estimation
   * text-embedding-3-small: $0.020 / 1M tokens
   */
  static estimateCost(textLength: number): number {
    const estimatedTokens = Math.ceil(textLength / 4);
    const costPer1MTokens = 0.02; // $0.020 per 1M tokens
    return (estimatedTokens / 1_000_000) * costPer1MTokens;
  }

  /**
   * Get embedding model info
   */
  static getModelInfo(): {
    model: string;
    dimensions: number;
    maxTokens: number;
  } {
    return {
      model: this.EMBEDDING_MODEL,
      dimensions: this.EMBEDDING_DIMENSIONS,
      maxTokens: this.MAX_TOKENS,
    };
  }

  /**
   * Check if error is retryable (network/timeout issues)
   */
  private static isRetryableError(error: any): boolean {
    const message = (error?.message || '').toLowerCase();
    const code = error?.code || '';
    
    return (
      message.includes('timeout') ||
      message.includes('network') ||
      message.includes('econnreset') ||
      message.includes('econnrefused') ||
      message.includes('socket hang up') ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNRESET' ||
      code === 'ENOTFOUND'
    );
  }

  /**
   * Sleep utility
   */
  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check if embedding service is available
   */
  static async isAvailable(): Promise<boolean> {
    const quotaCheck = await OpenAIQuotaManager.checkQuota();
    return quotaCheck.canProceed;
  }
}

// ============================================================================
// CUSTOM ERROR CLASS
// ============================================================================

export type EmbeddingErrorType = 
  | 'quota_exhausted'
  | 'rate_limited'
  | 'generation_failed'
  | 'invalid_input'
  | 'network_error';

export class EmbeddingError extends Error {
  readonly type: EmbeddingErrorType;
  readonly retryable: boolean;
  readonly timestamp: Date;

  constructor(message: string, type: EmbeddingErrorType, retryable: boolean) {
    super(message);
    this.name = 'EmbeddingError';
    this.type = type;
    this.retryable = retryable;
    this.timestamp = new Date();
    
    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, EmbeddingError);
    }
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      type: this.type,
      retryable: this.retryable,
      timestamp: this.timestamp.toISOString(),
    };
  }
}

