/**
 * Data Transformer
 * 
 * Transforms and normalizes AI tool output to match schema expectations.
 * Handles field alias mapping, type coercion, and default value injection.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

import { DeliverableSchema, SchemaField, TransformResult } from './types';
import { logger } from '../../config/logger';

export class DataTransformer {
  private schema: DeliverableSchema;

  constructor(schema: DeliverableSchema) {
    this.schema = schema;
  }

  /**
   * Transform raw AI output to match schema expectations
   */
  transform(rawData: any): TransformResult {
    const result: TransformResult = {
      data: {},
      transformations: [],
      warnings: [],
      isValid: true,
      completeness: 0,
    };

    // Handle null/undefined input
    if (!rawData || typeof rawData !== 'object') {
      result.isValid = false;
      result.warnings.push('Input data is null, undefined, or not an object');
      return result;
    }

    // 1. Process top-level fields
    let validFieldCount = 0;
    let totalRequiredFields = 0;

    for (const field of this.schema.fields) {
      const { value, transformed, warning } = this.processField(field, rawData);
      
      if (transformed) {
        result.transformations.push(transformed);
      }
      
      if (warning) {
        result.warnings.push(warning);
        if (field.required) {
          result.isValid = false;
        }
      }
      
      result.data[field.name] = value;
      
      if (field.required) {
        totalRequiredFields++;
        if (value !== undefined && value !== null) {
          validFieldCount++;
        }
      }
    }

    // 2. Process nested schemas
    this.processNestedSchemas(rawData, result);

    // 3. Validate minimum array lengths
    this.validateArrayLengths(result);

    // 4. Calculate completeness score
    result.completeness = totalRequiredFields > 0 
      ? validFieldCount / totalRequiredFields 
      : 1;

    logger.debug('🔄 Data transformation complete', {
      type: this.schema.type,
      transformations: result.transformations.length,
      warnings: result.warnings.length,
      isValid: result.isValid,
      completeness: Math.round(result.completeness * 100) + '%',
    });

    return result;
  }

  /**
   * Process a single field from input data
   */
  private processField(
    field: SchemaField, 
    data: any
  ): { value: any; transformed?: string; warning?: string } {
    let value = data[field.name];
    let transformed: string | undefined;
    let warning: string | undefined;

    // Try aliases if main field is missing
    if (value === undefined && field.aliases) {
      for (const alias of field.aliases) {
        if (data[alias] !== undefined) {
          value = data[alias];
          transformed = `Mapped '${alias}' → '${field.name}'`;
          break;
        }
      }
    }

    // Apply transform function
    if (value !== undefined && field.transform) {
      const originalValue = value;
      value = field.transform(value);
      if (value !== originalValue) {
        transformed = transformed 
          ? `${transformed}, transformed value`
          : `Transformed '${field.name}'`;
      }
    }

    // Type coercion
    if (value !== undefined) {
      value = this.coerceType(value, field);
    }

    // Apply default if still undefined
    if (value === undefined && field.defaultValue !== undefined) {
      value = JSON.parse(JSON.stringify(field.defaultValue)); // Deep clone default
      transformed = `Applied default for '${field.name}'`;
    }

    // Check required
    if (value === undefined && field.required) {
      warning = `Missing required field: ${field.name}`;
    }

    // Validate enum
    if (value !== undefined && field.type === 'enum' && field.enumValues) {
      if (!field.enumValues.includes(value)) {
        warning = `Invalid enum value '${value}' for '${field.name}', expected one of: ${field.enumValues.join(', ')}`;
        // Try to find closest match or use first value
        const lowerValue = String(value).toLowerCase();
        const match = field.enumValues.find(ev => ev.toLowerCase() === lowerValue);
        if (match) {
          value = match;
          transformed = `Normalized enum value for '${field.name}'`;
          warning = undefined;
        } else if (field.defaultValue !== undefined) {
          value = field.defaultValue;
          transformed = `Used default enum value for '${field.name}'`;
          warning = undefined;
        }
      }
    }

    return { value, transformed, warning };
  }

  /**
   * Coerce value to expected type
   */
  private coerceType(value: any, field: SchemaField): any {
    switch (field.type) {
      case 'string':
        if (typeof value !== 'string') {
          return String(value);
        }
        break;
      
      case 'number':
        if (typeof value !== 'number') {
          const parsed = parseFloat(value);
          return isNaN(parsed) ? (field.defaultValue ?? 0) : parsed;
        }
        break;
      
      case 'boolean':
        if (typeof value !== 'boolean') {
          return Boolean(value);
        }
        break;
      
      case 'array':
        if (!Array.isArray(value)) {
          // Try to wrap single value in array
          if (value !== null && value !== undefined) {
            return [value];
          }
          return field.defaultValue ?? [];
        }
        break;
      
      case 'object':
        if (typeof value !== 'object' || Array.isArray(value)) {
          return field.defaultValue ?? {};
        }
        break;
    }
    
    return value;
  }

  /**
   * Process nested schemas (arrays and objects)
   */
  private processNestedSchemas(_rawData: any, result: TransformResult): void {
    if (!this.schema.nestedSchemas) return;

    for (const [path, fields] of Object.entries(this.schema.nestedSchemas)) {
      if (path.endsWith('[]')) {
        // Array nested schema (e.g., 'stages[]')
        const arrayName = path.slice(0, -2);
        const array = result.data[arrayName];
        
        if (Array.isArray(array)) {
          result.data[arrayName] = array.map((item, idx) => 
            this.transformNestedObject(item, fields, `${arrayName}[${idx}]`, result)
          );
        }
      } else if (path.includes('[].')) {
        // Deeply nested array (e.g., 'interviews[].transcript[]')
        // This is handled when processing the parent array
        continue;
      } else {
        // Object nested schema (e.g., 'persona')
        const obj = result.data[path];
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          result.data[path] = this.transformNestedObject(obj, fields, path, result);
        }
      }
    }
  }

  /**
   * Transform a nested object according to its schema
   */
  private transformNestedObject(
    obj: any, 
    fields: SchemaField[], 
    pathPrefix: string,
    result: TransformResult
  ): any {
    const transformed: any = {};
    
    for (const field of fields) {
      const { value, transformed: t, warning } = this.processField(field, obj);
      
      if (t) {
        result.transformations.push(`${pathPrefix}.${field.name}: ${t}`);
      }
      
      if (warning) {
        result.warnings.push(`${pathPrefix}.${field.name}: ${warning}`);
      }
      
      if (value !== undefined) {
        transformed[field.name] = value;
      }
    }
    
    // Preserve any extra fields not in schema (for flexibility)
    for (const key of Object.keys(obj)) {
      if (!(key in transformed)) {
        transformed[key] = obj[key];
      }
    }
    
    return transformed;
  }

  /**
   * Validate minimum array lengths
   */
  private validateArrayLengths(result: TransformResult): void {
    if (!this.schema.minArrayLengths) return;

    for (const [fieldPath, minLength] of Object.entries(this.schema.minArrayLengths)) {
      // Handle dot notation for nested paths
      const value = this.getValueByPath(result.data, fieldPath);
      
      if (Array.isArray(value)) {
        if (value.length < minLength) {
          result.warnings.push(
            `Array '${fieldPath}' has ${value.length} items, minimum is ${minLength}`
          );
          result.isValid = false;
        }
      } else if (value === undefined || value === null) {
        result.warnings.push(`Array '${fieldPath}' is missing`);
        result.isValid = false;
      }
    }
  }

  /**
   * Get value by dot-notation path
   */
  private getValueByPath(obj: any, path: string): any {
    const parts = path.split('.');
    let current = obj;
    
    for (const part of parts) {
      if (current === undefined || current === null) {
        return undefined;
      }
      current = current[part];
    }
    
    return current;
  }
}

/**
 * Factory function to create transformer for a deliverable type
 */
export function createTransformer(schema: DeliverableSchema): DataTransformer {
  return new DataTransformer(schema);
}
