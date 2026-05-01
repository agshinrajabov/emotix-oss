/**
 * Deliverable Schema Registry
 * 
 * Central registry for all deliverable type schemas.
 * Provides type-safe schema definitions and validation.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';
import { DeliverableSchema, SchemaField } from './types';
import { logger } from '../../config/logger';

// Import individual schemas
import { journeyMapSchema } from './schemas/journeyMap.schema';
import { interviewSchema } from './schemas/interview.schema';
import { personaSchema } from './schemas/persona.schema';
import { userFlowSchema } from './schemas/userFlow.schema';
import { competitorAnalysisSchema } from './schemas/competitorAnalysis.schema';
import { webResearchSchema } from './schemas/webResearch.schema';
import { professionalDocumentSchema } from './schemas/professionalDocument.schema';
import { wireframeSchema } from './schemas/wireframe.schema';
import { trendAnalysisSchema } from './schemas/trendAnalysis.schema';

/**
 * Registry of all deliverable schemas
 */
class SchemaRegistry {
  private schemas: Map<DeliverableType, DeliverableSchema> = new Map();
  private static instance: SchemaRegistry;

  private constructor() {
    this.registerDefaultSchemas();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): SchemaRegistry {
    if (!SchemaRegistry.instance) {
      SchemaRegistry.instance = new SchemaRegistry();
    }
    return SchemaRegistry.instance;
  }

  /**
   * Register all default schemas
   */
  private registerDefaultSchemas(): void {
    // Register core schemas
    this.register(journeyMapSchema);
    this.register(interviewSchema);
    this.register(personaSchema);
    this.register(userFlowSchema);
    this.register(competitorAnalysisSchema);
    this.register(webResearchSchema);
    this.register(professionalDocumentSchema);
    this.register(wireframeSchema);
    this.register(trendAnalysisSchema);

    logger.info('📋 DeliverableSchemaRegistry initialized', {
      registeredSchemas: this.schemas.size,
      types: Array.from(this.schemas.keys()),
    });
  }

  /**
   * Register a schema
   */
  register(schema: DeliverableSchema): void {
    if (this.schemas.has(schema.type)) {
      logger.warn('⚠️ Overwriting existing schema', { type: schema.type });
    }
    this.schemas.set(schema.type, schema);
  }

  /**
   * Get schema for a deliverable type
   */
  getSchema(type: DeliverableType): DeliverableSchema | undefined {
    return this.schemas.get(type);
  }

  /**
   * Check if a schema exists for a type
   */
  hasSchema(type: DeliverableType): boolean {
    return this.schemas.has(type);
  }

  /**
   * Get all registered types
   */
  getRegisteredTypes(): DeliverableType[] {
    return Array.from(this.schemas.keys());
  }

  /**
   * Validate data against a schema with recursive nested validation
   */
  validate(type: DeliverableType, data: any): { valid: boolean; errors: string[] } {
    const schema = this.getSchema(type);
    if (!schema) {
      return { valid: false, errors: [`No schema registered for type: ${type}`] };
    }

    const errors: string[] = [];

    // 1. Check top-level required fields with alias resolution and type checking
    for (const field of schema.fields) {
      const value = this.resolveField(data, field);
      if (field.required && value === undefined) {
        errors.push(`Missing required field: ${field.name}`);
      }
      if (value !== undefined) {
        const typeError = this.checkType(field, value);
        if (typeError) errors.push(typeError);
      }
    }

    // 2. Check nested schemas
    if (schema.nestedSchemas) {
      for (const [path, nestedFields] of Object.entries(schema.nestedSchemas)) {
        const target = this.resolveNestedPath(data, path);
        if (!target) continue; // Parent doesn't exist, skip

        const isArrayPath = path.endsWith('[]');
        const items = isArrayPath ? (Array.isArray(target) ? target : []) : [target];

        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          for (const nf of nestedFields) {
            const nValue = this.resolveField(item, nf);
            if (nf.required && nValue === undefined) {
              errors.push(`Missing required field: ${path}.${nf.name}`);
            }
            if (nValue !== undefined) {
              if (nf.type === 'enum' && nf.enumValues) {
                if (!nf.enumValues.includes(nValue)) {
                  errors.push(`Invalid enum value for ${path}.${nf.name}: "${nValue}"`);
                }
              }
              const typeError = this.checkType(nf, nValue);
              if (typeError) errors.push(`${path}.${typeError}`);
            }
          }
        }
      }
    }

    // 3. Check minimum array lengths with nested path resolution
    if (schema.minArrayLengths) {
      for (const [fieldPath, minLength] of Object.entries(schema.minArrayLengths)) {
        const value = fieldPath.includes('.')
          ? this.resolveNestedPath(data, fieldPath)
          : data[fieldPath];
        if (Array.isArray(value) && value.length < minLength) {
          errors.push(`Array '${fieldPath}' has ${value.length} items, minimum is ${minLength}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Resolve a field value from data, checking field.name first then aliases
   */
  private resolveField(data: any, field: SchemaField): any {
    if (data[field.name] !== undefined && data[field.name] !== null) {
      return data[field.name];
    }
    if (field.aliases) {
      for (const alias of field.aliases) {
        if (data[alias] !== undefined && data[alias] !== null) {
          return data[alias];
        }
      }
    }
    return undefined;
  }

  /**
   * Resolve a dot-separated path like "persona.goals" or "persona.goals[]"
   * Returns the value at the path, stripping trailing [] for the lookup
   */
  private resolveNestedPath(data: any, path: string): any {
    // Strip trailing [] for array paths
    const cleanPath = path.replace(/\[\]$/, '');
    const segments = cleanPath.split('.');
    let current = data;
    for (const segment of segments) {
      if (current === undefined || current === null) return undefined;
      current = current[segment];
    }
    return current;
  }

  /**
   * Check that a value matches the expected SchemaField type
   */
  private checkType(field: SchemaField, value: any): string | null {
    switch (field.type) {
      case 'string':
        if (typeof value !== 'string') return `Field '${field.name}' expected string, got ${typeof value}`;
        break;
      case 'number':
        if (typeof value !== 'number') return `Field '${field.name}' expected number, got ${typeof value}`;
        break;
      case 'boolean':
        if (typeof value !== 'boolean') return `Field '${field.name}' expected boolean, got ${typeof value}`;
        break;
      case 'array':
        if (!Array.isArray(value)) return `Field '${field.name}' expected array, got ${typeof value}`;
        break;
      case 'object':
        if (typeof value !== 'object' || Array.isArray(value)) return `Field '${field.name}' expected object, got ${Array.isArray(value) ? 'array' : typeof value}`;
        break;
      case 'enum':
        // Enum type check handled separately with enumValues
        break;
    }
    return null;
  }
}

// Export singleton instance
export const DeliverableSchemaRegistry = SchemaRegistry.getInstance();

// Re-export types for convenience
export type { DeliverableSchema, SchemaField };
