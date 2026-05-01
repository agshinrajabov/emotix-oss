import { Request, Response, NextFunction } from 'express';
import { config } from '../config/env';
import { logger } from '../config/logger';

/**
 * Standard error response shape used across all routes
 */
export interface ErrorResponse {
  error: string;
  code?: string;
  details?: string;
}

/**
 * Application error with HTTP status code
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Helper to send a standardized error response
 */
export function sendError(res: Response, statusCode: number, error: string, code?: string): void {
  const body: ErrorResponse = { error };
  if (code) body.code = code;
  res.status(statusCode).json(body);
}

/**
 * Global error handler middleware
 */
export const errorHandler = (
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  logger.error('Global error handler caught error', {
    error: error.message,
    stack: error.stack
  });

  if (error instanceof AppError) {
    const body: ErrorResponse = { error: error.message };
    if (error.code) body.code = error.code;
    res.status(error.statusCode).json(body);
    return;
  }

  const isDevelopment = config.nodeEnv === 'development';

  res.status(500).json({
    error: 'Internal server error',
    details: isDevelopment ? error.message : undefined,
  } satisfies ErrorResponse);
};

/**
 * 404 Not Found handler
 */
export const notFoundHandler = (
  req: Request,
  res: Response
): void => {
  res.status(404).json({
    error: `Not found: ${req.path}`,
  } satisfies ErrorResponse);
};
