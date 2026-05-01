/**
 * Data Normalization Utilities
 * Provides type-safe data normalization and validation
 */

/**
 * Generic data normalizer for handling various input formats
 */
export class DataNormalizer {
  /**
   * Normalize mixed string/object arrays
   * Replaces: typeof data[0] === 'string' checks everywhere
   * 
   * @example
   * // Input: ['item1', 'item2'] or [{ id: 1, name: 'item1' }]
   * // Output: [{ id: 1, name: 'item1' }, { id: 2, name: 'item2' }]
   */
  static normalizeArray<T>(
    data: T[] | string[],
    converter: (item: string, index: number) => T
  ): T[] {
    if (!Array.isArray(data) || data.length === 0) {
      return [];
    }

    // Check first element to determine type
    if (typeof data[0] === 'string') {
      return (data as string[]).map(converter);
    }

    return data as T[];
  }

  /**
   * Normalize tool arguments (handle JSON strings and objects)
   * Replaces: Multiple JSON.parse checks with any types
   */
  static normalizeToolArgs(args: unknown): Record<string, unknown> {
    // Handle null/undefined
    if (args === null || args === undefined) {
      return {};
    }

    // Handle string (JSON)
    if (typeof args === 'string') {
      try {
        const parsed = JSON.parse(args);
        if (typeof parsed === 'object' && parsed !== null) {
          return parsed as Record<string, unknown>;
        }
      } catch (error) {
        throw new Error(`Failed to parse tool arguments: ${args.substring(0, 100)}`);
      }
    }

    // Handle object
    if (typeof args === 'object' && args !== null) {
      return args as Record<string, unknown>;
    }

    throw new Error(`Invalid tool arguments type: ${typeof args}`);
  }

  /**
   * Normalize question format for surveys
   * Replaces: Survey tool question normalization
   */
  static normalizeQuestions<T extends { question: string }>(
    questions: T[] | string[]
  ): T[] {
    return this.normalizeArray(questions, (q, idx) => ({
      id: `q${idx + 1}`,
      question: q,
      type: 'text',
    } as unknown as T));
  }

  /**
   * Normalize sections for IA diagrams
   * Replaces: IA tool section normalization
   */
  static normalizeSections<T extends { name: string; subsections?: unknown[] }>(
    sections: T[] | string[]
  ): T[] {
    return this.normalizeArray(sections, (name) => ({
      name,
      subsections: [],
    } as unknown as T));
  }

  /**
   * Safe JSON parse with type validation
   */
  static parseJSON<T = unknown>(
    json: string,
    validator?: (data: unknown) => data is T
  ): T {
    let parsed: unknown;

    try {
      parsed = JSON.parse(json);
    } catch (error) {
      throw new Error(`Invalid JSON: ${json.substring(0, 100)}`);
    }

    // Validate if validator provided
    if (validator && !validator(parsed)) {
      throw new Error('Parsed JSON does not match expected type');
    }

    return parsed as T;
  }

  /**
   * Ensure value is an array
   */
  static ensureArray<T>(value: T | T[]): T[] {
    if (Array.isArray(value)) {
      return value;
    }
    return [value];
  }

  /**
   * Normalize string to lowercase with trimming
   */
  static normalizeString(value: unknown): string {
    if (typeof value === 'string') {
      return value.trim().toLowerCase();
    }
    return String(value).trim().toLowerCase();
  }

  /**
   * Normalize boolean values (handles string 'true'/'false')
   */
  static normalizeBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true' || value === '1';
    }
    return Boolean(value);
  }

  /**
   * Normalize number values (handles string numbers)
   */
  static normalizeNumber(value: unknown): number {
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = parseFloat(value);
      if (!isNaN(parsed)) {
        return parsed;
      }
    }
    throw new Error(`Cannot normalize to number: ${value}`);
  }
}

/**
 * Object utilities for safe property access
 */
export class ObjectUtils {
  /**
   * Safe get with type checking
   */
  static get<T = unknown>(
    obj: Record<string, unknown>,
    key: string,
    defaultValue?: T
  ): T | undefined {
    const value = obj[key];
    return value !== undefined ? (value as T) : defaultValue;
  }

  /**
   * Check if object has property with type guard
   */
  static has<K extends string>(
    obj: unknown,
    key: K
  ): obj is Record<K, unknown> {
    return typeof obj === 'object' && obj !== null && key in obj;
  }

  /**
   * Pick specific properties from object
   */
  static pick<T extends Record<string, unknown>, K extends keyof T>(
    obj: T,
    keys: K[]
  ): Pick<T, K> {
    const result = {} as Pick<T, K>;
    for (const key of keys) {
      if (key in obj) {
        result[key] = obj[key];
      }
    }
    return result;
  }

  /**
   * Omit specific properties from object
   */
  static omit<T extends Record<string, unknown>, K extends keyof T>(
    obj: T,
    keys: K[]
  ): Omit<T, K> {
    const result = { ...obj };
    for (const key of keys) {
      delete result[key];
    }
    return result;
  }
}

