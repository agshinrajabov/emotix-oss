/**
 * UUID Parameter Validation Middleware
 *
 * Validates that route parameters expected to be UUIDs are valid UUID format.
 * Prevents PostgreSQL "invalid input syntax for type uuid" crashes when
 * users/bots send non-UUID values like "new", "undefined", or injection attempts.
 *
 * Usage:
 *   router.get('/:id', validateUUID('id'), authenticate, handler)
 *   router.get('/:projectId/tasks/:taskId', validateUUID('projectId', 'taskId'), authenticate, handler)
 */

import { Request, Response, NextFunction } from 'express';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Create middleware that validates one or more route params are valid UUIDs.
 * @param paramNames - The route parameter name(s) to validate
 */
export function validateUUID(...paramNames: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    for (const name of paramNames) {
      const value = req.params[name];
      if (value && !UUID_REGEX.test(value)) {
        return res.status(400).json({ error: `Invalid ${name} format` });
      }
    }
    next();
  };
}
