/**
 * Error Handling Utilities
 * Provides type-safe error handling and formatting
 */

export interface ErrorDetails {
  message: string;
  stack?: string;
  code?: string;
  statusCode?: number;
}

/**
 * Type-safe error formatter
 * Replaces: error instanceof Error ? error.message : String(error)
 */
export class ErrorFormatter {
  /**
   * Extract error message safely
   */
  static getMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    
    if (typeof error === 'string') {
      return error;
    }
    
    if (error && typeof error === 'object' && 'message' in error) {
      return String((error as { message: unknown }).message);
    }
    
    return 'Unknown error occurred';
  }

  /**
   * Extract error stack safely
   */
  static getStack(error: unknown): string | undefined {
    if (error instanceof Error) {
      return error.stack;
    }
    return undefined;
  }

  /**
   * Extract error code safely
   */
  static getCode(error: unknown): string | undefined {
    if (error && typeof error === 'object' && 'code' in error) {
      return String((error as { code: unknown }).code);
    }
    return undefined;
  }

  /**
   * Convert error to JSON-serializable object
   */
  static toJSON(error: unknown): ErrorDetails {
    return {
      message: this.getMessage(error),
      stack: this.getStack(error),
      code: this.getCode(error),
    };
  }

  /**
   * Format error for logging
   */
  static toLogFormat(error: unknown): Record<string, unknown> {
    const details = this.toJSON(error);
    return {
      error: details.message,
      errorCode: details.code,
      stack: details.stack?.substring(0, 500), // Truncate for logs
    };
  }

  /**
   * Check if error is a specific type
   */
  static isNetworkError(error: unknown): boolean {
    const message = this.getMessage(error).toLowerCase();
    return (
      message.includes('network') ||
      message.includes('econnrefused') ||
      message.includes('econnreset') ||
      message.includes('etimedout') ||
      message.includes('timeout')
    );
  }

  /**
   * Check if error is a validation error
   */
  static isValidationError(error: unknown): boolean {
    const message = this.getMessage(error).toLowerCase();
    return (
      message.includes('validation') ||
      message.includes('invalid') ||
      message.includes('required')
    );
  }
}

/**
 * Custom error classes for better type safety
 */
export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
    public readonly value?: unknown
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NetworkError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly endpoint?: string
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

export class TimeoutError extends Error {
  constructor(
    message: string,
    public readonly timeoutMs: number
  ) {
    super(message);
    this.name = 'TimeoutError';
  }
}

