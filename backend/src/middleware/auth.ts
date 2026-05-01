import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { TokenBlacklistService } from '../services/TokenBlacklistService';

// Extend Express namespace for Multer types
declare global {
  namespace Express {
    namespace Multer {
      interface File {
        fieldname: string;
        originalname: string;
        encoding: string;
        mimetype: string;
        size: number;
        destination: string;
        filename: string;
        path: string;
        buffer: Buffer;
      }
    }
  }
}

export interface AuthRequest extends Request {
  user?: User;
  userId?: string;
  token?: string; // Store original token for logout
  file?: Express.Multer.File; // Multer single file upload
  files?: Express.Multer.File[] | { [fieldname: string]: Express.Multer.File[] }; // Multer multiple files
}

/**
 * Middleware to verify JWT token and attach user to request
 * Supports both:
 * 1. httpOnly cookies (for superadmin) - more secure, XSS-proof
 * 2. Authorization header (for regular API) - traditional JWT
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let token: string | undefined;

    // Priority 1: Check for httpOnly cookie (superadmin)
    if (req.cookies && req.cookies.superadmin_token) {
      token = req.cookies.superadmin_token;
    }
    // Priority 2: Check Authorization header (regular API)
    else {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7); // Remove 'Bearer ' prefix
      }
    }

    if (!token) {
      res.status(401).json({ error: 'No token provided' });
      return;
    }

    // ✅ SECURITY: Check if token is blacklisted (logout)
    const isBlacklisted = await TokenBlacklistService.isBlacklisted(token);
    if (isBlacklisted) {
      res.status(401).json({ error: 'Token has been revoked. Please login again.' });
      return;
    }

    try {
      const decoded = jwt.verify(token, config.jwt.secret) as { userId: string; type?: string };

      // Reject refresh tokens used as access tokens
      if (decoded.type && decoded.type !== 'access') {
        res.status(401).json({ error: 'Invalid token type' });
        return;
      }

      const userRepository = AppDataSource.getRepository(User);
      const user = await userRepository.findOne({
        where: { id: decoded.userId, isActive: true },
      });

      if (!user) {
        res.status(401).json({ error: 'Invalid token' });
        return;
      }

      req.user = user;
      req.userId = user.id;
      req.token = token; // Store for logout
      next();
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        res.status(401).json({
          error: 'Token expired',
          code: 'TOKEN_EXPIRED'
        });
        return;
      }
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
  } catch (error) {
    res.status(500).json({ error: 'Authentication error' });
    return;
  }
};

/**
 * Alias for authenticate middleware
 */
export const authMiddleware = authenticate;

/**
 * Generate JWT access token for user
 * Default: 30 days (configurable via JWT_EXPIRES_IN env var)
 */
export const generateToken = (userId: string, _rememberMe: boolean = false): string => {
  // Use config default (30d) or explicit rememberMe logic
  const expiresIn = config.jwt.expiresIn; // Now defaults to 30d
  
  return jwt.sign(
    { userId, type: 'access' },
    config.jwt.secret,
    {
      expiresIn,
      algorithm: 'HS512', // More secure
      issuer: 'emotix-api',
      audience: 'emotix-client',
    }
  );
};

/**
 * Generate refresh token for user
 * Refresh tokens are long-lived (30 days) and stored in Redis
 */
export const generateRefreshToken = (userId: string): string => {
  return jwt.sign(
    { userId, type: 'refresh' },
    config.jwt.secret,
    {
      expiresIn: '30d', // 30 days
      algorithm: 'HS512',
      issuer: 'emotix-api',
      audience: 'emotix-client',
    }
  );
};

/**
 * Verify refresh token and return userId
 */
export const verifyRefreshToken = (token: string): string | null => {
  try {
    const decoded = jwt.verify(token, config.jwt.secret, {
      issuer: 'emotix-api',
      audience: 'emotix-client',
    }) as { userId: string; type: string };
    
    if (decoded.type !== 'refresh') {
      return null;
    }
    
    return decoded.userId;
  } catch (error) {
    return null;
  }
};

