import crypto from 'crypto';
import { AppDataSource } from '../config/database';
import { SecurityAudit, BlockReason, SecurityEvent } from '../models/SecurityAudit';
import { logger } from '../config/logger';

/**
 * 🛡️ SECURITY SERVICE
 * 
 * Handles bot prevention logic:
 * - Proof of Work (PoW) challenge generation and verification
 * - Timing checks
 * - Honeypot verification
 * - Audit logging to database
 */

export interface Challenge {
  id: string;
  seed: string;
  difficulty: number;
  expiresAt: number;
}

export class SecurityService {
  private static readonly CHALLENGE_EXPIRY = 5 * 60 * 1000; // 5 minutes
  private static readonly MIN_SUBMISSION_TIME = 3000; // 3 seconds
  private static readonly BOT_DIFFICULTY = 3; // Number of leading zeros required in hex hash

  private static activeChallenges: Map<string, Challenge> = new Map();

  /**
   * 🎲 Generate a new cryptographic challenge
   */
  static generateChallenge(): Challenge {
    const id = crypto.randomBytes(16).toString('hex');
    const seed = crypto.randomBytes(32).toString('hex');
    const challenge: Challenge = {
      id,
      seed,
      difficulty: this.BOT_DIFFICULTY,
      expiresAt: Date.now() + this.CHALLENGE_EXPIRY,
    };

    this.activeChallenges.set(id, challenge);
    this.cleanupChallenges();
    return challenge;
  }

  /**
   * ✅ Verify a challenge solution
   */
  static async verifySolution(
    challengeId: string, 
    nonce: string, 
    solution: string, 
    context: { ip?: string; email?: string; userAgent?: string }
  ): Promise<boolean> {
    const challenge = this.activeChallenges.get(challengeId);

    if (!challenge) {
      await this.logAudit('registration_blocked', 'invalid_challenge', context);
      return false;
    }

    if (Date.now() > challenge.expiresAt) {
      this.activeChallenges.delete(challengeId);
      await this.logAudit('registration_blocked', 'invalid_challenge', context, { error: 'Expired' });
      return false;
    }

    const expectedHash = crypto
      .createHash('sha256')
      .update(challenge.seed + nonce)
      .digest('hex');

    if (expectedHash !== solution) {
      await this.logAudit('registration_blocked', 'pow_failed', context, { expected: expectedHash, got: solution });
      return false;
    }

    const prefix = '0'.repeat(challenge.difficulty);
    if (!solution.startsWith(prefix)) {
      await this.logAudit('registration_blocked', 'pow_failed', context, { difficulty_error: true });
      return false;
    }

    this.activeChallenges.delete(challengeId);
    return true;
  }

  /**
   * ⏱️ Verify submission timing
   */
  static async verifyTiming(startTime: number, context: { ip?: string; email?: string; userAgent?: string }): Promise<boolean> {
    const duration = Date.now() - startTime;
    if (duration < this.MIN_SUBMISSION_TIME) {
      await this.logAudit('registration_blocked', 'too_fast', context, { duration_ms: duration });
      return false;
    }
    return true;
  }

  /**
   * 🍯 Verify Honeypot
   */
  static async verifyHoneypot(fieldValue: string, context: { ip?: string; email?: string; userAgent?: string }): Promise<boolean> {
    if (fieldValue) {
      await this.logAudit('registration_blocked', 'honeypot', context, { filled_value: fieldValue });
      return false;
    }
    return true;
  }

  /**
   * 📝 Log security event to database
   */
  static async logAudit(
    event: SecurityEvent, 
    reason: BlockReason, 
    context: { ip?: string; email?: string; userAgent?: string },
    details: any = {}
  ): Promise<void> {
    try {
      const auditRepository = AppDataSource.getRepository(SecurityAudit);
      const audit = auditRepository.create({
        event,
        reason,
        ip: context.ip || null,
        email: context.email || null,
        userAgent: context.userAgent || null,
        details,
      });
      await auditRepository.save(audit);
      
      logger.warn(`Security Event: ${event} [${reason}]`, { ...context, ...details });
    } catch (error) {
      logger.error('Failed to log security audit', { error });
    }
  }

  private static cleanupChallenges(): void {
    const now = Date.now();
    for (const [id, challenge] of this.activeChallenges.entries()) {
      if (now > challenge.expiresAt) {
        this.activeChallenges.delete(id);
      }
    }
  }
}
