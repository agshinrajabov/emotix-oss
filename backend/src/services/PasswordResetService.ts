import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { emailService } from './EmailService';
import { logger } from '../config/logger';

export class PasswordResetService {
  /**
   * Generate password reset token and send email
   */
  static async requestPasswordReset(email: string): Promise<void> {
    const userRepository = AppDataSource.getRepository(User);
    
    // Find user by email
    const user = await userRepository.findOne({ where: { email, isActive: true } });
    
    if (!user) {
      // ⚠️ SECURITY: Don't reveal if email exists or not
      logger.info('Password reset requested for non-existent email', { email });
      return; // Silent success
    }

    // Check if user is passwordless (OAuth only)
    if (!user.password && user.googleId) {
      logger.warn('Password reset requested for OAuth-only account', { 
        userId: user.id, 
        email: user.email 
      });
      // Still send email explaining they should use OAuth
      await emailService.sendPasswordResetEmail(
        user.email,
        null, // No token
        true  // isOAuthAccount flag
      );
      return;
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    // Token expires in 1 hour
    const resetExpiry = new Date();
    resetExpiry.setHours(resetExpiry.getHours() + 1);

    // Save token to database
    user.resetPasswordToken = resetTokenHash;
    user.resetPasswordExpiry = resetExpiry;
    await userRepository.save(user);

    // Send reset email
    await emailService.sendPasswordResetEmail(user.email, resetToken);

    logger.info('Password reset token generated', {
      userId: user.id,
      email: user.email,
      expiresAt: resetExpiry,
    });
  }

  /**
   * Reset password with token
   */
  static async resetPassword(token: string, newPassword: string): Promise<void> {
    // Validate password strength
    if (!this.validatePasswordStrength(newPassword)) {
      throw new Error(
        'Password must be at least 8 characters with uppercase, lowercase, number, and special character'
      );
    }

    // Hash the token to compare with database
    const tokenHash = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const userRepository = AppDataSource.getRepository(User);

    // Find user by reset token
    const user = await userRepository.findOne({
      where: {
        resetPasswordToken: tokenHash,
        isActive: true,
      },
    });

    if (!user) {
      throw new Error('Invalid or expired reset token');
    }

    // Check if token is expired
    if (!user.resetPasswordExpiry || user.resetPasswordExpiry < new Date()) {
      throw new Error('Reset token has expired. Please request a new one.');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12); // 12 rounds for better security

    // Update password and clear reset token
    user.password = hashedPassword;
    user.resetPasswordToken = null;
    user.resetPasswordExpiry = null;
    user.loginAttempts = 0; // Reset failed attempts
    user.lockedUntil = null; // Unlock account if locked

    await userRepository.save(user);

    // Send confirmation email
    await emailService.sendPasswordChangedEmail(user.email, user.name);

    logger.info('Password reset successful', {
      userId: user.id,
      email: user.email,
    });
  }

  /**
   * Validate password strength
   * - Min 8 characters
   * - At least 1 uppercase letter
   * - At least 1 lowercase letter
   * - At least 1 number
   * - At least 1 special character
   */
  static validatePasswordStrength(password: string): boolean {
    if (password.length < 8) return false;
    if (!/[A-Z]/.test(password)) return false; // Uppercase
    if (!/[a-z]/.test(password)) return false; // Lowercase
    if (!/[0-9]/.test(password)) return false; // Number
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) return false; // Special char
    return true;
  }

  /**
   * Check if user account is locked due to failed login attempts
   */
  static async isAccountLocked(user: User): Promise<boolean> {
    if (!user.lockedUntil) return false;
    
    // Check if lock period has expired
    if (user.lockedUntil < new Date()) {
      // Lock expired, reset attempts
      const userRepository = AppDataSource.getRepository(User);
      user.loginAttempts = 0;
      user.lockedUntil = null;
      await userRepository.save(user);
      return false;
    }
    
    return true;
  }

  /**
   * Record failed login attempt and lock account if necessary
   */
  static async recordFailedLogin(user: User): Promise<void> {
    const userRepository = AppDataSource.getRepository(User);
    
    user.loginAttempts += 1;

    // Lock account after 5 failed attempts for 15 minutes
    if (user.loginAttempts >= 5) {
      const lockDuration = 15; // minutes
      user.lockedUntil = new Date();
      user.lockedUntil.setMinutes(user.lockedUntil.getMinutes() + lockDuration);
      
      logger.warn('Account locked due to failed login attempts', {
        userId: user.id,
        email: user.email,
        attempts: user.loginAttempts,
        lockedUntil: user.lockedUntil,
      });

      // Send security alert email
      await emailService.sendAccountLockedEmail(user.email, user.name, lockDuration);
    }

    await userRepository.save(user);
  }

  /**
   * Record successful login
   */
  static async recordSuccessfulLogin(user: User, ipAddress: string): Promise<void> {
    const userRepository = AppDataSource.getRepository(User);
    
    user.loginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    user.lastLoginIp = ipAddress;

    await userRepository.save(user);

    logger.info('Successful login recorded', {
      userId: user.id,
      email: user.email,
      ip: ipAddress,
    });
  }
}

