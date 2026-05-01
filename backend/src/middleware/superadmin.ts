import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { logger } from '../config/logger';

/**
 * Middleware to check if user is a superadmin
 * Must be used AFTER authenticate middleware
 */
export const superadminAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // User should already be authenticated by auth middleware
    if (!req.userId) {
      logger.warn('SuperAdmin auth: No userId in request');
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    // Check if user is superadmin
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: req.userId },
      select: ['id', 'email', 'isSuperAdmin'],
    });

    if (!user) {
      logger.warn('SuperAdmin auth: User not found', { userId: req.userId });
      res.status(401).json({ error: 'User not found' });
      return;
    }

    if (!user.isSuperAdmin) {
      logger.warn('SuperAdmin auth: Access denied', { 
        userId: req.userId, 
        email: user.email 
      });
      res.status(403).json({ 
        error: 'Forbidden', 
        message: 'SuperAdmin access required' 
      });
      return;
    }

    logger.info('SuperAdmin access granted', { 
      userId: req.userId, 
      email: user.email 
    });

    // User is superadmin, proceed
    next();
  } catch (error: any) {
    logger.error('SuperAdmin auth error', { error: error.message });
    res.status(500).json({ error: 'Internal server error' });
  }
};

