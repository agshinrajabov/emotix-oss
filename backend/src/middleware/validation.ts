import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { logger } from '../config/logger';

/**
 * Middleware factory to validate request body against Zod schema
 */
export const validateBody = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // Redact sensitive fields before logging
        const safeBody = req.body ? { ...req.body } : {};
        for (const key of ['password', 'currentPassword', 'newPassword', 'confirmPassword', 'token', 'secret']) {
          if (key in safeBody) safeBody[key] = '[REDACTED]';
        }
        logger.warn('Body validation failed', {
          path: req.path,
          method: req.method,
          body: safeBody,
          errors: error.errors,
        });
        res.status(400).json({
          error: 'Validation failed',
          details: error.errors,
        });
        return;
      }
      res.status(500).json({ error: 'Validation error' });
      return;
    }
  };
};

/**
 * Middleware factory to validate query parameters against Zod schema
 */
export const validateQuery = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      schema.parse(req.query);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({
          error: 'Validation failed',
          details: error.errors,
        });
        return;
      }
      res.status(500).json({ error: 'Validation error' });
      return;
    }
  };
};

/**
 * Middleware factory to validate route parameters against Zod schema
 */
export const validateParams = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      schema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({
          error: 'Validation failed',
          details: error.errors,
        });
        return;
      }
      res.status(500).json({ error: 'Validation error' });
      return;
    }
  };
};

