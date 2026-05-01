import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { logger } from '../config/logger';
import { MoreThan, In } from 'typeorm';

/**
 * 🛡️ FRAUD DETECTION SERVICE
 * 
 * Detects and prevents multi-account abuse:
 * - Device fingerprint tracking
 * - IP address clustering
 * - Fraud scoring
 * - Suspicious account detection for SuperAdmin
 */

export interface SuspiciousUser {
  userId: string;
  email: string;
  name: string;
  fraudScore: number;
  fraudFlags: User['fraudFlags'];
  registrationIp: string | null;
  registrationFingerprint: string | null;
  createdAt: Date;
  linkedAccounts: { id: string; email: string; reason: string }[];
}

export class FraudDetectionService {
  /**
   * 🔍 Record device fingerprint for user
   */
  static async recordFingerprint(
    userId: string, 
    fingerprint: string, 
    userAgent: string
  ): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user) return;
    
    const now = new Date();
    const fingerprints = user.deviceFingerprints || [];
    
    // Check if fingerprint exists
    const existing = fingerprints.find(f => f.hash === fingerprint);
    
    if (existing) {
      existing.lastSeen = now;
    } else {
      fingerprints.push({
        hash: fingerprint,
        firstSeen: now,
        lastSeen: now,
        userAgent,
      });
    }
    
    user.deviceFingerprints = fingerprints;
    await userRepo.save(user);
    
    // Check for duplicate fingerprints across users
    await this.checkDuplicateFingerprint(userId, fingerprint);
  }

  /**
   * 🔍 Record IP address for user
   */
  static async recordIp(userId: string, ip: string): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user) return;
    
    const ipHistory = user.ipHistory || [];
    
    // Add IP if not already in history (max 50)
    if (!ipHistory.includes(ip)) {
      ipHistory.push(ip);
      if (ipHistory.length > 50) {
        ipHistory.shift(); // Remove oldest
      }
    }
    
    user.ipHistory = ipHistory;
    await userRepo.save(user);
    
    // Check for IP clusters
    await this.checkIpCluster(userId, ip);
  }

  /**
   * 🔍 Check for duplicate fingerprints across users
   */
  static async checkDuplicateFingerprint(userId: string, fingerprint: string): Promise<User[]> {
    const userRepo = AppDataSource.getRepository(User);
    
    // Find users with same fingerprint (excluding current user)
    const allUsers = await userRepo.find({
      where: { isActive: true },
      select: ['id', 'email', 'deviceFingerprints', 'fraudScore', 'fraudFlags'],
    });
    
    const duplicates = allUsers.filter(u => 
      u.id !== userId && 
      u.deviceFingerprints?.some(f => f.hash === fingerprint)
    );
    
    if (duplicates.length > 0) {
      logger.warn('🛡️ Duplicate device fingerprint detected', {
        userId,
        fingerprint: fingerprint.substring(0, 8) + '...',
        matchingUserCount: duplicates.length,
      });
      
      // Add fraud flag
      await this.addFraudFlag(userId, 'multiple_accounts', 
        `Shares device fingerprint with ${duplicates.length} other account(s)`);
      
      // Update fraud score
      await this.updateFraudScore(userId, 30); // +30 for shared fingerprint
    }
    
    return duplicates;
  }

  /**
   * 🔍 Check for IP clusters (multiple accounts from same IP)
   */
  static async checkIpCluster(userId: string, ip: string): Promise<User[]> {
    const userRepo = AppDataSource.getRepository(User);
    
    // Find users registered from same IP
    const sameIpUsers = await userRepo.find({
      where: { registrationIp: ip, isActive: true },
    });
    
    // Exclude current user
    const others = sameIpUsers.filter(u => u.id !== userId);
    
    if (others.length >= 2) {
      logger.warn('🛡️ IP cluster detected (potential multi-account)', {
        userId,
        ip: ip.substring(0, 7) + '...',
        accountsFromSameIp: others.length + 1,
      });
      
      // Add fraud flag
      await this.addFraudFlag(userId, 'suspicious_ip', 
        `Registered from same IP as ${others.length} other account(s)`);
      
      // Update fraud score
      await this.updateFraudScore(userId, 20); // +20 for IP cluster
    }
    
    return others;
  }

  /**
   * 🔍 Add fraud flag to user
   */
  static async addFraudFlag(
    userId: string, 
    type: 'multiple_accounts' | 'suspicious_ip' | 'vpn_detected' | 'rapid_signup',
    details: string
  ): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user) return;
    
    const flags = user.fraudFlags || [];
    
    // Don't add duplicate flags of same type
    if (flags.some(f => f.type === type && !f.resolved)) return;
    
    flags.push({
      type,
      detectedAt: new Date(),
      details,
      resolved: false,
    });
    
    user.fraudFlags = flags;
    await userRepo.save(user);
    
    logger.info('🛡️ Fraud flag added', { userId, type, details });
  }

  /**
   * 📊 Update user's fraud score
   */
  static async updateFraudScore(userId: string, delta: number): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user) return;
    
    user.fraudScore = Math.min(100, Math.max(0, (user.fraudScore || 0) + delta));
    await userRepo.save(user);
    
    logger.info('🛡️ Fraud score updated', { 
      userId, 
      newScore: user.fraudScore,
      delta,
    });
  }

  /**
   * 📊 Get suspicious accounts for SuperAdmin
   */
  static async getSuspiciousAccounts(minScore: number = 20): Promise<SuspiciousUser[]> {
    const userRepo = AppDataSource.getRepository(User);
    
    const suspiciousUsers = await userRepo.find({
      where: { 
        fraudScore: MoreThan(minScore),
        isActive: true,
      },
      order: { fraudScore: 'DESC' },
      take: 100,
    });

    const results: SuspiciousUser[] = [];
    
    for (const user of suspiciousUsers) {
      const linkedAccounts: { id: string; email: string; reason: string }[] = [];
      
      // Find accounts with same fingerprint
      if (user.deviceFingerprints?.length) {
        for (const fp of user.deviceFingerprints) {
          const matches = await userRepo.find({
            where: { isActive: true },
          });
          
          for (const match of matches) {
            if (match.id !== user.id && match.deviceFingerprints?.some(f => f.hash === fp.hash)) {
              linkedAccounts.push({
                id: match.id,
                email: match.email,
                reason: 'Same device fingerprint',
              });
            }
          }
        }
      }
      
      // Find accounts with same registration IP
      if (user.registrationIp) {
        const sameIpUsers = await userRepo.find({
          where: { registrationIp: user.registrationIp, isActive: true },
        });
        
        for (const match of sameIpUsers) {
          if (match.id !== user.id && !linkedAccounts.some(l => l.id === match.id)) {
            linkedAccounts.push({
              id: match.id,
              email: match.email,
              reason: 'Same registration IP',
            });
          }
        }
      }
      
      results.push({
        userId: user.id,
        email: user.email,
        name: user.name,
        fraudScore: user.fraudScore,
        fraudFlags: user.fraudFlags,
        registrationIp: user.registrationIp,
        registrationFingerprint: user.registrationFingerprint,
        createdAt: user.createdAt,
        linkedAccounts,
      });
    }
    
    return results;
  }

  /**
   * ✅ Resolve fraud flag
   */
  static async resolveFraudFlag(userId: string, flagIndex: number): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user || !user.fraudFlags?.[flagIndex]) return;
    
    user.fraudFlags[flagIndex].resolved = true;
    await userRepo.save(user);
    
    // Reduce fraud score when flag is resolved
    await this.updateFraudScore(userId, -10);
    
    logger.info('🛡️ Fraud flag resolved', { userId, flagIndex });
  }

  /**
   * 🚫 Ban user for fraud
   */
  static async banUser(userId: string, reason: string): Promise<void> {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    
    if (!user) return;
    
    user.isActive = false;
    user.fraudScore = 100;
    
    await this.addFraudFlag(userId, 'multiple_accounts', `Banned: ${reason}`);
    await userRepo.save(user);
    
    logger.warn('🛡️ User banned for fraud', { userId, reason });
  }
}
