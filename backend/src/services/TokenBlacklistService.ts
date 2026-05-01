import { redis } from '../config/redis';
import { logger } from '../config/logger';

/**
 * TokenBlacklistService - Manages token blacklist in Redis for logout functionality
 * Uses Redis for fast token invalidation without database overhead
 */
export class TokenBlacklistService {
  private static readonly PREFIX = 'blacklist:';
  private static readonly REFRESH_PREFIX = 'refresh:';

  /**
   * Add token to blacklist (logout)
   * Token will be blacklisted until its natural expiration
   */
  static async blacklistToken(token: string, expiresIn: number): Promise<void> {
    try {
      const key = `${this.PREFIX}${token}`;
      // Set with expiration matching the JWT expiration
      await redis.setex(key, expiresIn, '1');
      logger.info('Token blacklisted', { tokenLength: token.length, expiresIn });
    } catch (error) {
      logger.error('Failed to blacklist token', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw new Error('Failed to blacklist token');
    }
  }

  /**
   * Check if token is blacklisted
   */
  static async isBlacklisted(token: string): Promise<boolean> {
    try {
      const key = `${this.PREFIX}${token}`;
      const result = await redis.get(key);
      return result !== null;
    } catch (error) {
      logger.error('Failed to check token blacklist', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      // Fail open: if Redis is down, allow the request (token validation will still happen)
      return false;
    }
  }

  /**
   * Store refresh token for user
   * Refresh tokens are long-lived and stored in Redis
   */
  static async storeRefreshToken(
    userId: string,
    refreshToken: string,
    expiresIn: number
  ): Promise<void> {
    try {
      const key = `${this.REFRESH_PREFIX}${userId}`;
      // Store refresh token with expiration (30 days default)
      await redis.setex(key, expiresIn, refreshToken);
      logger.info('Refresh token stored', { userId, expiresIn });
    } catch (error) {
      logger.error('Failed to store refresh token', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw new Error('Failed to store refresh token');
    }
  }

  /**
   * Get refresh token for user
   */
  static async getRefreshToken(userId: string): Promise<string | null> {
    try {
      const key = `${this.REFRESH_PREFIX}${userId}`;
      return await redis.get(key);
    } catch (error) {
      logger.error('Failed to get refresh token', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }

  /**
   * Delete refresh token (logout from all devices)
   */
  static async deleteRefreshToken(userId: string): Promise<void> {
    try {
      const key = `${this.REFRESH_PREFIX}${userId}`;
      await redis.del(key);
      logger.info('Refresh token deleted', { userId });
    } catch (error) {
      logger.error('Failed to delete refresh token', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      // Don't throw, it's not critical
    }
  }

  /**
   * Invalidate all tokens for user (forced logout)
   * Useful for security incidents or password changes
   */
  static async invalidateAllUserTokens(userId: string): Promise<void> {
    try {
      // Delete refresh token
      await this.deleteRefreshToken(userId);
      
      // In a real-world scenario, you'd also store all active access tokens
      // and blacklist them here. For simplicity, we rely on access token expiration.
      
      logger.info('All tokens invalidated for user', { userId });
    } catch (error) {
      logger.error('Failed to invalidate all user tokens', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw new Error('Failed to invalidate tokens');
    }
  }
}

