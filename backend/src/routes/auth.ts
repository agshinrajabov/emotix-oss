import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import passport from 'passport';
import jwt from 'jsonwebtoken';
import { JSDOM } from 'jsdom';
import DOMPurify from 'dompurify';
import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { 
  generateToken, 
  verifyRefreshToken,
  authenticate, 
  AuthRequest 
} from '../middleware/auth';
import { UploadService, UploadType } from '../services/UploadService';
import { logger } from '../config/logger';
import { emailService } from '../services/EmailService';
import { onboardingDripService } from '../services/OnboardingDripService';
import { PasswordResetService } from '../services/PasswordResetService';
import { TokenBlacklistService } from '../services/TokenBlacklistService';
import { 
  authLimiter, 
  passwordResetLimiter, 
  magicLinkLimiter, 
  uploadLimiter 
} from '../middleware/rateLimiter';
import { config } from '../config/env';
import { SecurityService } from '../services/SecurityService';
import { CsrfService } from '../services/CsrfService';
import { InvitationService } from '../services/InvitationService';
import { StartupApplicationService } from '../services/StartupApplicationService';

const router = Router();

// Initialize DOMPurify for XSS protection
const window = new JSDOM('').window;
const purify = DOMPurify(window as any);

/**
 * Sanitize string input to prevent XSS attacks
 */
const sanitizeInput = (input: string | null | undefined): string | null => {
  if (!input) return null;
  return purify.sanitize(input, { ALLOWED_TAGS: [] }); // Strip all HTML tags
};

/**
 * GET /api/auth/register-challenge
 * Get a cryptographic challenge for registration (bot prevention)
 */
router.get('/register-challenge', async (req, res: Response) => {
  const challenge = SecurityService.generateChallenge();
  res.json(challenge);
});

/**
 * POST /api/auth/register
 * Register a new user (passwordless - magic link)
 * Creates account and sends magic link for login
 */
router.post('/register', authLimiter, async (req, res: Response) => {
  try {
    const { 
      email, 
      agreeToTerms, 
      // 🛡️ Security Fields
      phone_alt, // Honeypot
      sec_id,    // Challenge ID
      sec_nonce, // PoW Nonce
      sec_sol,   // PoW Solution
      sec_ts     // Timing Timestamp
    } = req.body;

    const context = {
      ip: req.ip,
      email: email,
      userAgent: req.headers['user-agent']
    };

    // 1. 🍯 Honeypot Check
    const isHuman = await SecurityService.verifyHoneypot(phone_alt, context);
    if (!isHuman) {
      res.status(400).json({ error: 'Security verification failed.' });
      return;
    }

    // 2. 🧩 Proof of Work Check
    if (!sec_id || !sec_nonce || !sec_sol) {
      await SecurityService.logAudit('registration_blocked', 'invalid_challenge', context, { error: 'Missing fields' });
      res.status(400).json({ error: 'Security verification failed. Please try again.' });
      return;
    }

    const isPoWValid = await SecurityService.verifySolution(sec_id, sec_nonce, sec_sol, context);
    if (!isPoWValid) {
      res.status(400).json({ error: 'Security verification failed. Are you a bot?' });
      return;
    }

    // 3. ⏱️ Timing Check
    if (sec_ts) {
      const isTimingValid = await SecurityService.verifyTiming(Number(sec_ts), context);
      if (!isTimingValid) {
        res.status(400).json({ error: 'Please slow down. Verification failed.' });
        return;
      }
    }

    if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    // Validate terms acceptance
    if (agreeToTerms !== true) {
      res.status(400).json({ error: 'You must agree to the Terms and Privacy Policy' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);

    // 🔒 SECURITY FIX: Check if user already exists
    const existingUser = await userRepository.findOne({ where: { email } });
    
    if (existingUser) {
      // ✅ User exists - DO NOT give token, return error instead
      logger.warn('Registration attempted with existing email', { email });
      res.status(400).json({ 
        error: 'An account with this email already exists. Please sign in instead.',
        code: 'USER_EXISTS'
      });
      return;
    }

    // Extract name from email (before @) as default
    const defaultName = email.split('@')[0];

    // Create new user (passwordless - no password field)
    const user = userRepository.create({
      email,
      name: defaultName,
      password: null, // Passwordless auth
      emailVerified: false, // Will be verified via magic link login
      termsAccepted: true,
      termsAcceptedAt: new Date(),
    });

    await userRepository.save(user);

    // Startup Program: grant 300 credits if this email was pre-approved.
    // Wrapped in try/catch so a grant failure never blocks registration.
    try {
      const pendingApp = await StartupApplicationService.findPendingGrant(user.email);
      if (pendingApp) {
        await StartupApplicationService.grantCreditsToUser(pendingApp, user.id);
      }
    } catch (grantError) {
      logger.error('Startup credit grant failed (non-blocking)', {
        email: user.email,
        error: grantError instanceof Error ? grantError.message : String(grantError),
      });
    }

    logger.info('User registered successfully (passwordless)', {
      userId: user.id,
      email: user.email,
      termsAccepted: true,
    });

    // Generate magic link token
    const magicToken = crypto.randomBytes(32).toString('hex');
    const magicTokenHash = crypto
      .createHash('sha256')
      .update(magicToken)
      .digest('hex');

    // Token expires in 15 minutes
    const magicExpiry = new Date();
    magicExpiry.setMinutes(magicExpiry.getMinutes() + 15);

    // Save magic link token to database
    user.magicLinkToken = magicTokenHash;
    user.magicLinkExpiry = magicExpiry;
    await userRepository.save(user);

    // Send magic link email (for verification, but optional)
    try {
      await emailService.sendMagicLinkEmail(email, magicToken);
      logger.info('Magic link sent for new user', {
        userId: user.id,
        email: user.email,
        expiresAt: magicExpiry,
      });
    } catch (emailError) {
      logger.error('Failed to send magic link email', {
        email,
        error: emailError instanceof Error ? emailError.message : 'Unknown error',
      });
      // Don't fail registration if email fails
    }

    // ✅ HYBRID AUTH: Return token immediately for instant access
    // Magic link can still be used for email verification later
    const jwtToken = generateToken(user.id);

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        emailVerified: user.emailVerified,
      },
      token: jwtToken,
      message: 'Registration successful! A verification link has been sent to your email.',
    });
  } catch (error) {
    logger.error('Registration error', {
      email: req.body.email,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

/**
 * POST /api/auth/login
 * Login user (passwordless - magic link only)
 * Sends magic link to user's email for authentication
 */
router.post('/login', authLimiter, async (req, res: Response) => {
  try {
    const { email } = req.body;

    if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);

    // Find user
    const user = await userRepository.findOne({ where: { email, isActive: true } });
    
    if (!user) {
      // ⚠️ SECURITY: Don't reveal if user exists or not
      logger.info('Login attempted with non-existent email', { email });
      res.json({
        message: 'If an account exists with this email, a login link has been sent.',
      });
      return;
    }

    // ✅ SECURITY: Check if account is locked
    const isLocked = await PasswordResetService.isAccountLocked(user);
    if (isLocked) {
      const lockMinutesRemaining = user.lockedUntil
        ? Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000)
        : 15;
      res.status(429).json({
        error: `Account temporarily locked due to multiple failed login attempts. Try again in ${lockMinutesRemaining} minutes.`,
      });
      return;
    }

    // Generate magic link token
    const magicToken = crypto.randomBytes(32).toString('hex');
    const magicTokenHash = crypto
      .createHash('sha256')
      .update(magicToken)
      .digest('hex');

    // Token expires in 15 minutes
    const magicExpiry = new Date();
    magicExpiry.setMinutes(magicExpiry.getMinutes() + 15);

    // Save magic link token to database
    user.magicLinkToken = magicTokenHash;
    user.magicLinkExpiry = magicExpiry;
      await userRepository.save(user);

    // Send magic link email
    try {
      await emailService.sendMagicLinkEmail(email, magicToken);
      logger.info('Magic link sent for login', {
      userId: user.id, 
      email: user.email, 
        expiresAt: magicExpiry,
      });
    } catch (emailError) {
      logger.error('Failed to send magic link email', {
        email,
        error: emailError instanceof Error ? emailError.message : 'Unknown error',
      });
    }

    // ✅ DO NOT return token - user must click magic link
    res.json({
      message: 'If an account exists with this email, a login link has been sent.',
    });
  } catch (error) {
    logger.error('Login error', {
      email: req.body.email,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

/**
 * GET /api/auth/verify/:token
 * Verify user email with token from email link
 */
router.get('/verify/:token', async (req, res: Response) => {
  try {
    const { token } = req.params;

    if (!token) {
      res.status(400).json({ error: 'Verification token is required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);

    // Find user by verification token
    const user = await userRepository.findOne({
      where: {
        verificationToken: token,
      },
    });

    if (!user) {
      res.status(404).json({ error: 'Invalid verification token' });
      return;
    }

    // Check if token is expired
    if (user.verificationTokenExpiry && user.verificationTokenExpiry < new Date()) {
      res.status(400).json({ error: 'Verification token has expired. Please request a new one.' });
      return;
    }

    // Mark email as verified
    user.emailVerified = true;
    user.verificationToken = null;
    user.verificationTokenExpiry = null;
    await userRepository.save(user);

    // Onboarding drip Day 0 — DISABLED (0% open rate, list not engaged)
    // try {
    //   await onboardingDripService.sendImmediateWelcomeDrip(user);
    // } catch (emailError) {
    //   logger.error('Failed to send onboarding drip Day 0', { email: user.email });
    // }

    logger.info('Email verified successfully', { userId: user.id, email: user.email });

    res.json({
      message: 'Email verified successfully!',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error) {
    logger.error('Verification error', {
      token: req.params.token,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
});

/**
 * POST /api/auth/resend-verification
 * Resend verification email
 */
router.post('/resend-verification', async (req, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);

    // Find user
    const user = await userRepository.findOne({ where: { email } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Check if already verified
    if (user.emailVerified) {
      res.status(400).json({ error: 'Email is already verified' });
      return;
    }

    // Generate new verification token
    const verificationToken = crypto.randomUUID();
    const verificationTokenExpiry = new Date();
    verificationTokenExpiry.setHours(verificationTokenExpiry.getHours() + 24); // 24 hours

    user.verificationToken = verificationToken;
    user.verificationTokenExpiry = verificationTokenExpiry;
    await userRepository.save(user);

    // Send verification email
    await emailService.sendVerificationEmail(email, verificationToken);

    logger.info('Verification email resent', { email });

    res.json({
      message: 'Verification email sent! Please check your inbox.',
    });
  } catch (error) {
    logger.error('Resend verification error', {
      email: req.body.email,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to resend verification email. Please try again.' });
  }
});

/**
 * GET /api/auth/me
 * Get current authenticated user (alias for profile, used by frontend magic link flow)
 */
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({
      where: { id: req.user!.id },
      relations: ['workspaces'],
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Return user without sensitive fields
    const {
      password,
      verificationToken,
      verificationTokenExpiry,
      magicLinkToken,
      magicLinkExpiry,
      resetPasswordToken,
      resetPasswordExpiry,
      refreshToken,
      ...userProfile
    } = user;

    // Refresh CSRF token for superadmin users (fixes stale token after restarts)
    let csrfToken: string | undefined;
    if (user.isSuperAdmin) {
      csrfToken = CsrfService.setToken(res);
    }

    res.json({
      data: {
        ...userProfile,
        workspaceCount: user.workspaces?.length || 0,
      },
      csrfToken,
    });
  } catch (error) {
    logger.error('Get me error', { error: error instanceof Error ? error.message : 'Unknown error' });
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * GET /api/auth/profile
 * Get current user profile
 */
router.get('/profile', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({
      where: { id: req.user!.id },
      relations: ['workspaces'],
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Return user without password
    const { password, verificationToken, verificationTokenExpiry, ...userProfile } = user;
    
    res.json({
      data: {
        ...userProfile,
        workspaceCount: user.workspaces?.length || 0,
      },
    });
  } catch (error) {
    logger.error('Get profile error', { error: error instanceof Error ? error.message : 'Unknown error' });
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/**
 * PATCH /api/auth/profile
 * Update current user profile
 */
router.patch('/profile', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, avatar, phone, location, timezone, bio } = req.body;
    
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { id: req.user!.id } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // ✅ SECURITY: Sanitize inputs to prevent XSS
    // Update fields (only if provided)
    if (name !== undefined) user.name = sanitizeInput(name) || user.name;
    
    // Handle avatar upload (base64 or URL)
    if (avatar !== undefined) {
      if (avatar && avatar.startsWith('data:image')) {
        // If it's a base64 image, save it to file
        try {
          const avatarUrl = await UploadService.saveBase64Image(avatar, UploadType.AVATAR);
          // Delete old avatar if exists
          if (user.avatar && user.avatar.startsWith('/uploads/')) {
            UploadService.deleteFile(user.avatar);
          }
          user.avatar = avatarUrl;
        } catch (error) {
          logger.error('Error saving avatar', { 
            error: error instanceof Error ? error.message : String(error),
            userId: user.id,
          });
          // Keep existing avatar if upload fails
        }
      } else {
        // It's already a URL or null/empty
        user.avatar = avatar;
      }
    }
    
    if (phone !== undefined) user.phone = sanitizeInput(phone);
    if (location !== undefined) user.location = sanitizeInput(location);
    if (timezone !== undefined) user.timezone = sanitizeInput(timezone);
    if (bio !== undefined) user.bio = sanitizeInput(bio);

    await userRepository.save(user);

    const { password, verificationToken, verificationTokenExpiry, ...userProfile } = user;
    
    res.json({
      data: userProfile,
      message: 'Profile updated successfully',
    });
  } catch (error) {
    logger.error('Update profile error', { error: error instanceof Error ? error.message : 'Unknown error' });
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

/**
 * POST /api/auth/avatar
 * Upload avatar using multipart form data
 */
router.post(
  '/avatar',
  authenticate,
  uploadLimiter,
  UploadService.createUploadMiddleware(UploadType.AVATAR, 'avatar', 1),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No avatar file provided' });
        return;
      }

      const userRepository = AppDataSource.getRepository(User);
      const user = await userRepository.findOne({ where: { id: req.user!.id } });

      if (!user) {
        // Clean up uploaded file
        UploadService.cleanupFiles([req.file]);
        res.status(404).json({ error: 'User not found' });
        return;
      }

      // Delete old avatar if exists
      if (user.avatar && user.avatar.startsWith('/uploads/')) {
        UploadService.deleteFile(user.avatar);
      }

      // Save new avatar URL
      const avatarInfo = UploadService.getFileInfo(req.file, UploadType.AVATAR);
      user.avatar = avatarInfo.url;
      await userRepository.save(user);

      const { password, verificationToken, verificationTokenExpiry, ...userProfile } = user;

      res.json({
        data: userProfile,
        message: 'Avatar uploaded successfully',
      });
    } catch (error) {
      // Clean up uploaded file if error
      if (req.file) {
        UploadService.cleanupFiles([req.file]);
      }
      logger.error('Error uploading avatar', { 
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({ error: 'Failed to upload avatar' });
    }
  }
);

/**
 * GET /api/auth/notification-preferences
 * Get user notification preferences
 */
router.get('/notification-preferences', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { id: req.user!.id } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Return preferences or default values
    const defaultPreferences = {
      email: {
        agentActivities: true,
        taskCompletions: true,
        approvalRequests: true,
        projectUpdates: false,
        weeklySummary: true,
        billingAlerts: true,
      },
      inApp: {
        realTimeAlerts: true,
        agentMessages: true,
        systemUpdates: true,
      },
      quietHours: {
        enabled: false,
        start: '22:00',
        end: '08:00',
      },
    };

    res.json({
      data: user.notificationPreferences || defaultPreferences,
    });
  } catch (error) {
    logger.error('Get notification preferences error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    res.status(500).json({ error: 'Failed to fetch notification preferences' });
  }
});

/**
 * PATCH /api/auth/notification-preferences
 * Update user notification preferences
 */
router.patch('/notification-preferences', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { notificationPreferences } = req.body;

    if (!notificationPreferences) {
      res.status(400).json({ error: 'Notification preferences are required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { id: req.user!.id } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Update notification preferences
    user.notificationPreferences = notificationPreferences;
    await userRepository.save(user);

    res.json({
      data: user.notificationPreferences,
      message: 'Notification preferences updated successfully',
    });
  } catch (error) {
    logger.error('Update notification preferences error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

/**
 * PATCH /api/auth/password
 * Update user password
 */
router.patch('/password', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required' });
      return;
    }

    // ✅ SECURITY: Enforce strong password policy
    if (!PasswordResetService.validatePasswordStrength(newPassword)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters with uppercase, lowercase, number, and special character',
      });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { id: req.user!.id } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Check if user has password (not passwordless)
    if (!user.password) {
      res.status(400).json({ error: 'Cannot update password for passwordless account. Please set a password first.' });
      return;
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isPasswordValid) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    // ✅ SECURITY: Use bcrypt with 12 rounds (more secure than 10)
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    user.password = hashedPassword;
    await userRepository.save(user);

    // Send confirmation email
    await emailService.sendPasswordChangedEmail(user.email, user.name);

    logger.info('Password updated successfully', {
      userId: user.id,
      email: user.email,
    });

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    logger.error('Update password error', { error: error instanceof Error ? error.message : 'Unknown error' });
    res.status(500).json({ error: 'Failed to update password' });
  }
});

/**
 * DELETE /api/auth/account
 * Delete user account
 */
router.delete('/account', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({
      where: { id: req.user!.id },
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Soft delete by marking as inactive
    user.isActive = false;
    await userRepository.save(user);

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    logger.error('Delete account error', { error: error instanceof Error ? error.message : 'Unknown error' });
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

/**
 * GET /api/auth/google
 * Initiate Google OAuth flow
 * Redirects to Google consent screen
 */
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
  })
);

/**
 * GET /api/auth/google/callback
 * Google OAuth callback
 * Handles Google OAuth response and redirects to frontend with JWT
 */
router.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${config.frontendUrl}/login?error=oauth_failed`,
  }),
  (req: AuthRequest, res: Response) => {
    try {
      const user = req.user as User;

      if (!user) {
        logger.error('❌ Google OAuth: No user in callback');
        res.redirect(`${config.frontendUrl}/login?error=no_user`);
        return;
      }

      // Generate JWT token
      const token = generateToken(user.id);

      logger.info('✅ Google OAuth success', {
        userId: user.id,
        email: user.email,
        name: user.name,
      });

      // Redirect to frontend with token in URL
      // Frontend will extract token and store it
      res.redirect(`${config.frontendUrl}/auth/callback?token=${token}`);
    } catch (error) {
      logger.error('❌ Google OAuth callback error', {
        error: error instanceof Error ? error.message : 'Unknown',
        stack: error instanceof Error ? error.stack : undefined,
      });
      res.redirect(`${config.frontendUrl}/login?error=callback_failed`);
    }
  }
);

/**
 * POST /api/auth/forgot-password
 * Request password reset email
 */
router.post('/forgot-password', passwordResetLimiter, async (req, res: Response) => {
  try {
    const { email } = req.body;

    if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    // Request password reset (service handles all logic including security)
    await PasswordResetService.requestPasswordReset(email);

    // ⚠️ SECURITY: Always return success, never reveal if email exists
    res.json({
      message: 'If an account exists with that email, a password reset link has been sent.',
    });
  } catch (error) {
    logger.error('Forgot password error', {
      email: req.body.email,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to process password reset request' });
  }
});

/**
 * POST /api/auth/reset-password
 * Reset password with token
 */
router.post('/reset-password', async (req, res: Response) => {
  try {
    const { token, newPassword } = req.body;

    if (!token) {
      res.status(400).json({ error: 'Reset token is required' });
      return;
    }

    if (!newPassword) {
      res.status(400).json({ error: 'New password is required' });
      return;
    }

    // Reset password
    await PasswordResetService.resetPassword(token, newPassword);

    res.json({
      message: 'Password reset successful. You can now login with your new password.',
    });
  } catch (error) {
    logger.error('Reset password error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    const errorMessage = error instanceof Error ? error.message : 'Failed to reset password';
    res.status(400).json({ error: errorMessage });
  }
});

/**
 * POST /api/auth/send-magic-link
 * Send magic link for passwordless login
 */
router.post('/send-magic-link', magicLinkLimiter, async (req, res: Response) => {
  try {
    const { email } = req.body;

    if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { email, isActive: true } });

    if (!user) {
      // ⚠️ SECURITY: Don't reveal if email exists
      logger.info('Magic link requested for non-existent email', { email });
      res.json({
        message: 'If an account exists with that email, a magic link has been sent.',
      });
      return;
    }

    // Generate magic link token
    const magicToken = crypto.randomBytes(32).toString('hex');
    const magicTokenHash = crypto
      .createHash('sha256')
      .update(magicToken)
      .digest('hex');

    // Token expires in 15 minutes
    const magicExpiry = new Date();
    magicExpiry.setMinutes(magicExpiry.getMinutes() + 15);

    // Save token to database
    user.magicLinkToken = magicTokenHash;
    user.magicLinkExpiry = magicExpiry;
    await userRepository.save(user);

    // Send magic link email
    await emailService.sendMagicLinkEmail(user.email, magicToken);

    logger.info('Magic link generated', {
      userId: user.id,
      email: user.email,
      expiresAt: magicExpiry,
    });

    res.json({
      message: 'If an account exists with that email, a magic link has been sent.',
    });
  } catch (error) {
    logger.error('Send magic link error', {
      email: req.body.email,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to send magic link' });
  }
});

/**
 * GET /api/auth/magic-login/:token
 * Login with magic link token
 */
router.get('/magic-login/:token', async (req, res: Response) => {
  try {
    const { token } = req.params;

    if (!token) {
      res.status(400).json({ error: 'Magic link token is required' });
      return;
    }

    // Hash the token to compare with database
    const tokenHash = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({
      where: {
        magicLinkToken: tokenHash,
        isActive: true,
      },
    });

    if (!user) {
      res.status(401).json({ error: 'Invalid or expired magic link' });
      return;
    }

    // Check if token is expired
    if (!user.magicLinkExpiry || user.magicLinkExpiry < new Date()) {
      res.status(401).json({ error: 'Magic link has expired. Please request a new one.' });
      return;
    }

    // Clear magic link token (one-time use)
    user.magicLinkToken = null;
    user.magicLinkExpiry = null;
    
    // ✅ Verify email automatically on first magic link login
    if (!user.emailVerified) {
      user.emailVerified = true;
      logger.info('Email verified via magic link', {
        userId: user.id,
        email: user.email,
      });
    }
    
    // Record successful login
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    await PasswordResetService.recordSuccessfulLogin(user, ipAddress);

    // Generate JWT token
    const jwtToken = generateToken(user.id);

    logger.info('Magic link login successful', {
      userId: user.id,
      email: user.email,
          emailVerified: user.emailVerified,
    });

    // ✅ Return HTML page with button to redirect to dashboard with token
    const frontendUrl = process.env.FRONTEND_URL || 'https://emotix.co';
    const dashboardUrl = `${frontendUrl}/dashboard?token=${jwtToken}&verified=true`;

    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Email Verified - Emotix</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          
          body {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            background-color: #f8f8f8;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
          }
          
          .card {
            background: #ffffff;
            border-radius: 16px;
            border: 1px solid #e7e7e9;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
            padding: 48px 40px;
            max-width: 420px;
            width: 100%;
            text-align: center;
          }
          
          .logo {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            margin-bottom: 32px;
          }
          
          .logo-icon {
            width: 36px;
            height: 36px;
          }
          
          .logo-text {
            font-size: 20px;
            font-weight: 600;
            color: #0f1013;
          }
          
          .success-icon {
            width: 64px;
            height: 64px;
            background: #d1fae5;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 24px;
          }
          
          .success-icon svg {
            width: 28px;
            height: 28px;
            color: #10b981;
          }
          
          h1 {
            font-size: 24px;
            font-weight: 600;
            color: #0f1013;
            margin-bottom: 8px;
            line-height: 1.3;
          }
          
          p {
            font-size: 15px;
            color: #636466;
            line-height: 1.6;
            margin-bottom: 32px;
          }
          
          .button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            width: 100%;
            background: #6172f3;
            color: #ffffff;
            padding: 14px 24px;
            border-radius: 10px;
            text-decoration: none;
            font-weight: 500;
            font-size: 15px;
            transition: background-color 0.15s ease;
            border: none;
            cursor: pointer;
          }
          
          .button:hover {
            background: #4c5fd5;
          }
          
          .button svg {
            width: 18px;
            height: 18px;
          }
          
          .footer {
            margin-top: 24px;
            font-size: 13px;
            color: #939395;
          }
          
          .footer a {
            color: #6172f3;
            text-decoration: none;
          }
          
          .footer a:hover {
            text-decoration: underline;
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="logo">
            <svg class="logo-icon" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">
              <g clip-path="url(#clip0_auth)">
              <mask id="mask0_auth" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="34" height="34">
              <path d="M34 0H0V34H34V0Z" fill="white"/>
              </mask>
              <g mask="url(#mask0_auth)">
              <path d="M29.5503 32.878C29.1518 32.9762 28.1493 32.9914 22.6352 32.9846C17.6422 32.9778 17.2796 33.1071 15.77 32.8773C15.5418 32.8232 15.0527 32.6375 14.6832 32.4647C13.7337 32.0209 12.8773 31.1814 12.378 30.2048C11.9936 29.4529 11.9093 29.0853 11.7772 27.5675C11.6342 25.9272 11.0583 24.7521 9.85265 23.64C9.34008 23.1674 9.01971 22.9459 8.4665 22.6817C7.54448 22.241 7.0444 22.1192 5.79343 22.031C4.02908 21.9069 3.14613 21.5515 2.1155 20.5513C1.41148 19.8685 1.10205 19.3905 0.782473 18.4931C0.592598 17.9603 0.56525 17.7701 0.56447 16.9709C0.562906 15.9106 0.672298 15.4714 1.16925 14.5352C1.79122 13.3631 3.06564 12.3865 4.38695 12.0699C4.73075 11.9877 5.46915 11.8834 6.02784 11.8392C6.59043 11.7943 7.25928 11.6923 7.52729 11.6094C9.26194 11.0727 10.6786 9.80699 11.3466 8.1964C11.642 7.48397 11.7529 6.96715 11.8084 6.04084C11.892 4.67003 12.1913 3.77796 12.8687 2.88438C13.4649 2.09812 14.2148 1.13689 15.4824 0.948747C15.6941 0.917325 16.0294 0.910735 16.0294 0.910735L22.4148 0.888662C28.5947 0.866588 28.8221 0.871156 29.4659 1.01958C31.3811 1.46256 32.8298 2.81588 33.3423 4.63958C33.4884 5.16173 33.5072 5.37637 33.4721 6.16187C33.4274 7.15287 33.3111 7.57988 32.8547 8.42932C32.4977 9.09379 31.5014 10.049 30.7973 10.4014C29.6105 10.9967 30.2317 10.9495 22.8273 11.0005C16.4053 11.0438 16.1662 11.0507 15.5927 11.2052C12.7508 11.9679 10.9896 14.1737 10.9896 16.9709C10.9896 18.0388 11.1638 18.739 11.667 19.6934C11.9709 20.272 12.1686 20.5239 12.7828 21.1191C13.6119 21.9222 14.3206 22.343 15.3653 22.652C15.9497 22.8249 15.9693 22.8249 22.632 22.869C28.826 22.9094 29.344 22.923 29.7426 23.0516C32.0922 23.8136 33.4932 25.6532 33.4932 27.9755C33.4932 29.3684 33.0055 30.504 31.9733 31.5163C31.4749 32.0042 31.2068 32.1975 30.6802 32.448C30.3152 32.6215 29.8066 32.8148 29.5503 32.878Z" fill="#6A52F4"/>
              <path d="M4.48484 10.2309C5.23195 10.4471 6.32282 10.4478 7.08156 10.2335C8.43607 9.84988 9.63103 8.72298 10.1152 7.3731C10.3268 6.78521 10.3774 5.51502 10.2151 4.89231C9.87276 3.57659 9.05169 2.58159 7.81428 1.98031C6.44813 1.31743 5.08197 1.32412 3.67541 2.00174C3.29399 2.18453 3.01186 2.3921 2.60441 2.78782C1.98742 3.38643 1.71692 3.80625 1.4389 4.59703C1.27524 5.06239 1.2499 5.23849 1.24716 5.93619C1.24374 6.86958 1.33824 7.25259 1.7765 8.07884C2.30173 9.06848 3.35083 9.90278 4.48484 10.2309Z" fill="#6A52F4"/>
              <path d="M4.38523 32.5747C5.13234 32.7909 6.2232 32.7916 6.98195 32.5773C8.33646 32.1936 9.53142 31.0667 10.0156 29.7168C10.2272 29.129 10.2778 27.8588 10.1155 27.236C9.77315 25.9204 8.95208 24.9253 7.71467 24.324C6.34852 23.6612 4.98237 23.6679 3.5758 24.3455C3.19438 24.5283 2.91225 24.7359 2.5048 25.1315C1.8878 25.7302 1.61731 26.15 1.33929 26.9408C1.17563 27.4061 1.15029 27.5823 1.14755 28.2799C1.14413 29.2133 1.23863 29.5963 1.67689 30.4226C2.20213 31.4122 3.25122 32.2466 4.38523 32.5747Z" fill="#6A52F4"/>
              <path d="M16.3618 21.1914C17.1089 21.4057 18.1998 21.4064 18.9586 21.194C20.313 20.8136 21.508 19.6964 21.9921 18.3579C22.2038 17.7751 22.2544 16.5158 22.0921 15.8984C21.7497 14.5939 20.9286 13.6074 19.6913 13.0112C18.3251 12.354 16.959 12.3607 15.5525 13.0325C15.171 13.2137 14.8888 13.4196 14.4814 13.8118C13.8644 14.4053 13.5939 14.8216 13.3159 15.6056C13.1522 16.0671 13.1269 16.2416 13.1241 16.9333C13.1207 17.8587 13.2153 18.2384 13.6535 19.0577C14.1787 20.0389 15.2278 20.866 16.3618 21.1914Z" fill="#6A52F4"/>
              <path d="M27.6909 21.1914C28.438 21.4057 29.5289 21.4064 30.2877 21.194C31.6421 20.8136 32.8371 19.6964 33.3212 18.3579C33.5328 17.7751 33.5835 16.5158 33.4212 15.8984C33.0788 14.5939 32.2577 13.6074 31.0203 13.0112C29.6542 12.354 28.288 12.3607 26.8814 13.0325C26.5001 13.2137 26.2179 13.4196 25.8105 13.8118C25.1935 14.4053 24.923 14.8216 24.645 15.6056C24.4813 16.0671 24.4559 16.2416 24.4532 16.9333C24.4498 17.8587 24.5443 18.2384 24.9825 19.0577C25.5078 20.0389 26.5569 20.866 27.6909 21.1914Z" fill="#6A52F4"/>
              </g>
              </g>
              <defs>
              <clipPath id="clip0_auth">
              <rect width="34" height="34" fill="white"/>
              </clipPath>
              </defs>
            </svg>
            <span class="logo-text">Emotix</span>
          </div>
          
          <div class="success-icon">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          
          <h1>You're all set!</h1>
          <p>Your email has been verified successfully. You can now access your dashboard and start working with your AI team.</p>
          
          <a href="${dashboardUrl}" class="button">
            Continue to Dashboard
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6"></path>
            </svg>
          </a>
          
          <div class="footer">
            Having trouble? <a href="mailto:support@emotix.co">Contact Support</a>
          </div>
        </div>
      </body>
      </html>
    `);
  } catch (error) {
    logger.error('Magic login error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to process magic link login' });
  }
});

/**
 * POST /api/auth/admin-login
 * Password-based login for SuperAdmin panel
 * This is separate from the passwordless user login
 */
router.post('/admin-login', authLimiter, async (req, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .andWhere('user.isActive = :isActive', { isActive: true })
      .getOne();

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    // Check if user has a password set
    if (!user.password) {
      res.status(401).json({ error: 'Password not set for this account. Please use magic link.' });
      return;
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      // Record failed attempt
      await PasswordResetService.recordFailedLogin(user);
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    // Check if user is superadmin
    if (!user.isSuperAdmin) {
      res.status(403).json({ error: 'Access denied. Superadmin role required.' });
      return;
    }

    // Generate token
    const token = generateToken(user.id);

    // Record successful login
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    await PasswordResetService.recordSuccessfulLogin(user, ipAddress);

    // Set httpOnly cookie for superadmin (XSS-proof)
    res.cookie('superadmin_token', token, {
      httpOnly: true, // Cannot be accessed by JavaScript
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // Strict same-site policy
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      path: '/',
    });

    // Generate and set CSRF token
    const csrfToken = CsrfService.setToken(res);

    logger.info('SuperAdmin login successful', {
      userId: user.id,
      email: user.email,
      cookieSet: true,
    });

    // Return user data (NO TOKEN in response body for security)
    res.json({
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          isSuperAdmin: user.isSuperAdmin,
        },
        csrfToken, // Send CSRF token for client to store
      },
    });
  } catch (error) {
    logger.error('Admin login error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Login failed' });
  }
});

/**
 * POST /api/auth/logout
 * Logout user by blacklisting current token
 * Also clears httpOnly cookies for superadmin
 */
router.post('/logout', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const token = req.token!;
    const userId = req.userId!;

    // Decode token to get expiration
    const decoded = jwt.decode(token) as { exp: number };
    const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);

    // Blacklist current access token
    if (expiresIn > 0) {
      await TokenBlacklistService.blacklistToken(token, expiresIn);
    }

    // Delete refresh token (logout from all devices)
    await TokenBlacklistService.deleteRefreshToken(userId);

    // Clear httpOnly cookie for superadmin (if present)
    if (req.cookies && req.cookies.superadmin_token) {
      res.clearCookie('superadmin_token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
      });
      // Also clear CSRF token
      res.clearCookie('csrf-token', {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
      });
    }

    logger.info('User logged out', {
      userId,
      email: req.user?.email,
      clearedCookies: !!req.cookies?.superadmin_token,
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    logger.error('Logout error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to logout' });
  }
});

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', async (req, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({ error: 'Refresh token is required' });
      return;
    }

    // Verify refresh token
    const userId = verifyRefreshToken(refreshToken);
    if (!userId) {
      res.status(401).json({ error: 'Invalid refresh token' });
      return;
    }

    // Check if refresh token exists in Redis
    const storedToken = await TokenBlacklistService.getRefreshToken(userId);
    if (!storedToken || storedToken !== refreshToken) {
      res.status(401).json({ error: 'Refresh token not found or expired' });
      return;
    }

    // Verify user still exists and is active
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({
      where: { id: userId, isActive: true },
    });

    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    // Generate new access token
    const newAccessToken = generateToken(userId);

    logger.info('Access token refreshed', {
      userId,
      email: user.email,
    });

    res.json({
      data: {
        token: newAccessToken,
        refreshToken, // Return same refresh token
      },
      message: 'Token refreshed successfully',
    });
  } catch (error) {
    logger.error('Refresh token error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to refresh token' });
  }
});

/**
 * DELETE /api/auth/unlink/google
 * Unlink Google OAuth account
 */
router.delete('/unlink/google', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(User);
    const user = await userRepository.findOne({ where: { id: req.user!.id } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Check if user has a password set
    if (!user.password) {
      res.status(400).json({
        error: 'Cannot unlink Google account. Please set a password first to maintain account access.',
      });
      return;
    }

    // Unlink Google account
    user.googleId = null;
    user.avatar = null; // Remove Google avatar
    await userRepository.save(user);

    logger.info('Google account unlinked', {
      userId: user.id,
      email: user.email,
    });

    res.json({
      message: 'Google account unlinked successfully. You can now only sign in with your email and password.',
    });
  } catch (error) {
    logger.error('Unlink Google error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to unlink Google account' });
  }
});

// =============================================================================
// 📨 INVITATION ACCEPTANCE (Public)
// =============================================================================

/**
 * GET /api/auth/invite/:token
 * Validate invitation token and return invitation info
 */
router.get('/invite/:token', authLimiter, async (req, res: Response) => {
  try {
    const invitation = await InvitationService.validateToken(req.params.token);
    res.json({
      id: invitation.id,
      email: invitation.email,
      companyName: invitation.companyName,
      initialCredits: Number(invitation.initialCredits),
      expiresAt: invitation.expiresAt,
    });
  } catch (error) {
    logger.error('Validate invitation token error', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid invitation' });
  }
});

/**
 * POST /api/auth/invite/accept
 * Accept invitation and create account
 */
router.post('/invite/accept', authLimiter, async (req, res: Response) => {
  try {
    const { token, name, password } = req.body;

    if (!token || !name || !password) {
      res.status(400).json({ error: 'Token, name, and password are required' });
      return;
    }

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Name must be between 2 and 100 characters' });
      return;
    }

    if (!PasswordResetService.validatePasswordStrength(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters with uppercase, lowercase, number, and special character',
      });
      return;
    }

    const { user, invitation } = await InvitationService.acceptInvitation({
      rawToken: token,
      name: sanitizeInput(name) || name,
      password,
    });

    // Generate JWT
    const jwtToken = generateToken(user.id);

    res.json({
      token: jwtToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: user.emailVerified,
      },
      invitationId: invitation.id,
    });
  } catch (error) {
    logger.error('Accept invitation error', { error: error instanceof Error ? error.message : 'Unknown' });
    const message = error instanceof Error ? error.message : 'Failed to accept invitation';
    const status = message.includes('already exists') ? 409 : 400;
    res.status(status).json({ error: message });
  }
});

/**
 * POST /api/auth/invite/verify-code
 * Verify the 6-digit email verification code
 */
router.post('/invite/verify-code', authLimiter, async (req, res: Response) => {
  try {
    const { invitationId, code } = req.body;

    if (!invitationId || !code) {
      res.status(400).json({ error: 'Invitation ID and code are required' });
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Code must be 6 digits' });
      return;
    }

    const invitation = await InvitationService.verifyCode({ invitationId, code });
    res.json({ message: 'Email verified successfully', invitation: { id: invitation.id, status: invitation.status } });
  } catch (error) {
    logger.error('Verify invitation code error', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(400).json({ error: error instanceof Error ? error.message : 'Verification failed' });
  }
});

/**
 * POST /api/auth/invite/resend-code
 * Resend verification code (rate-limited, public)
 */
router.post('/invite/resend-code', authLimiter, async (req, res: Response) => {
  try {
    const { invitationId } = req.body;

    if (!invitationId) {
      res.status(400).json({ error: 'Invitation ID is required' });
      return;
    }

    await InvitationService.resendVerificationCode(invitationId);
    res.json({ message: 'Verification code resent' });
  } catch (error) {
    logger.error('Resend invitation code error', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to resend code' });
  }
});

export default router;

