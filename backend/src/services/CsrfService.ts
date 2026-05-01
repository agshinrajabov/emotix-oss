/**
 * CSRF Protection Service
 *
 * Implements Double Submit Cookie pattern for CSRF protection
 * - Generates cryptographically secure CSRF tokens
 * - Validates tokens on state-changing requests
 */

import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger';

export class CsrfService {
  /**
   * Generate a cryptographically secure CSRF token
   */
  static generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Set CSRF token in both cookie and response header
   * Uses Double Submit Cookie pattern for stateless CSRF protection
   */
  static setToken(res: Response): string {
    const token = this.generateToken();

    // Set CSRF token in httpOnly cookie (can't be read by JavaScript)
    res.cookie('csrf-token', token, {
      httpOnly: false, // Must be false so frontend can read it for headers
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // Strict same-site policy
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      path: '/',
    });

    // Also send in response header for initial setup
    res.setHeader('X-CSRF-Token', token);

    return token;
  }

  /**
   * Validate CSRF token from request
   * Compares token in cookie with token in header
   */
  static validateToken(req: Request): boolean {
    const cookieToken = req.cookies['csrf-token'];
    const headerToken = req.headers['x-csrf-token'] as string;

    if (!cookieToken || !headerToken) {
      logger.warn('CSRF validation failed: Missing token', {
        hasCookie: !!cookieToken,
        hasHeader: !!headerToken,
        path: req.path,
      });
      return false;
    }

    // Constant-time comparison to prevent timing attacks
    const isValid = crypto.timingSafeEqual(
      Buffer.from(cookieToken),
      Buffer.from(headerToken)
    );

    if (!isValid) {
      logger.warn('CSRF validation failed: Token mismatch', {
        path: req.path,
        ip: req.ip,
      });
    }

    return isValid;
  }

  /**
   * Middleware to protect routes from CSRF attacks
   * Only validates on state-changing methods (POST, PUT, PATCH, DELETE)
   */
  static protect() {
    return (req: Request, res: Response, next: NextFunction) => {
      // Skip CSRF check for safe methods
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
      }

      // Validate CSRF token
      if (!CsrfService.validateToken(req)) {
        res.status(403).json({
          error: 'Invalid CSRF token',
          code: 'CSRF_VALIDATION_FAILED',
        });
        return;
      }

      next();
    };
  }

  /**
   * Middleware to generate and set CSRF token for GET requests
   */
  static generateMiddleware() {
    return (req: Request, res: Response, next: NextFunction) => {
      // Only generate token for GET requests if not already present
      if (req.method === 'GET' && !req.cookies['csrf-token']) {
        CsrfService.setToken(res);
      }
      next();
    };
  }
}
