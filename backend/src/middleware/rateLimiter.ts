import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { logger } from '../config/logger';

// Extend Request interface to include rateLimit property
declare module 'express-serve-static-core' {
  interface Request {
    rateLimit?: {
      resetTime?: Date;
    };
  }
}

/**
 * Rate Limiter configurations for different endpoints
 * Prevents brute force attacks and abuse
 */

/**
 * General API rate limiter
 * 100 requests per 15 minutes per IP
 */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - General', {
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'Too many requests, please try again later.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Auth rate limiter (more strict)
 * 5 requests per 15 minutes per IP for login/register
 * Prevents brute force attacks
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  skipSuccessfulRequests: true, // Don't count successful logins
  message: 'Too many authentication attempts, please try again later.',
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Auth', {
      ip: req.ip,
      path: req.path,
      email: req.body.email || 'unknown',
    });
    res.status(429).json({
      error: 'Too many login attempts. Please try again in 15 minutes.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Password reset rate limiter
 * 3 requests per hour per IP
 * Prevents email bombing
 */
export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 requests per hour
  message: 'Too many password reset requests, please try again later.',
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Password Reset', {
      ip: req.ip,
      email: req.body.email || 'unknown',
    });
    res.status(429).json({
      error: 'Too many password reset requests. Please try again in 1 hour.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Magic link rate limiter
 * 3 requests per 15 minutes per IP
 */
export const magicLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3, // 3 requests per window
  message: 'Too many magic link requests, please try again later.',
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Magic Link', {
      ip: req.ip,
      email: req.body.email || 'unknown',
    });
    res.status(429).json({
      error: 'Too many magic link requests. Please try again in 15 minutes.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * API rate limiter for authenticated requests
 * 1000 requests per hour per user
 */
export const apiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // 1000 requests per hour
  message: 'API rate limit exceeded, please try again later.',
  // Skip keyGenerator - use default which handles IPv6 properly
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - API', {
      userId: (req as any).userId || 'anonymous',
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'API rate limit exceeded. Please upgrade your plan or try again later.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Chat message rate limiter
 * 30 messages per minute per user
 * Prevents rapid-fire AI requests
 */
export const chatMessageLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 messages per minute
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Chat Messages', {
      userId: (req as any).userId || 'anonymous',
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'Too many messages. Please slow down and try again in a moment.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Market validation rate limiter
 * 5 validations per 15 minutes per IP (validations are expensive — AI + search)
 */
export const validationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 validations per window
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Market Validation', {
      userId: (req as any).userId || 'anonymous',
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'Too many validation requests. Please wait a few minutes before running another validation.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Export/share rate limiter
 * 20 exports per 15 minutes per IP (PDF generation is resource-intensive)
 */
export const exportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 exports per window
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Export', {
      userId: (req as any).userId || 'anonymous',
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'Too many export requests. Please try again in a few minutes.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * File upload rate limiter
 * 10 uploads per hour per user
 */
export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 uploads per hour
  message: 'Too many file uploads, please try again later.',
  // Skip keyGenerator - use default which handles IPv6 properly
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded - Upload', {
      userId: (req as any).userId || 'anonymous',
      ip: req.ip,
    });
    res.status(429).json({
      error: 'Upload rate limit exceeded. Please try again in 1 hour.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});
