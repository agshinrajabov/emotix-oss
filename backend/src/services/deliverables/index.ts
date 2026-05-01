/**
 * Unified Deliverable Rendering Architecture
 * 
 * This module provides a professional, extensible system for
 * processing and rendering deliverables with quality assurance.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

// Core types
export * from './types';

// Schema registry
export { DeliverableSchemaRegistry } from './DeliverableSchemaRegistry';

// Data transformation
export { DataTransformer, createTransformer } from './DataTransformer';

// Visualization engine
export { VisualizationEngine, visualizationEngine } from './VisualizationEngine';

// Quality gate
export { QualityGate, qualityGate } from './QualityGate';

// Schemas
export * from './schemas';

// ============================================================================
// UNIFIED PIPELINE
// ============================================================================

import { DeliverableType } from '../../models/Deliverable';
import { DeliverableSchemaRegistry } from './DeliverableSchemaRegistry';
import { DataTransformer } from './DataTransformer';
import { visualizationEngine } from './VisualizationEngine';
import { qualityGate } from './QualityGate';
import { DeliverablePipelineResult } from './types';
import { logger } from '../../config/logger';

/**
 * Process a deliverable through the unified pipeline
 * 
 * 1. Get schema for type
 * 2. Transform/normalize data
 * 3. Render to all formats
 * 4. Score quality
 * 
 * @param type - Deliverable type
 * @param rawData - Raw output from tool
 * @returns Processed deliverable with all formats and quality score
 */
export async function processDeliverablePipeline(
  type: DeliverableType,
  rawData: any
): Promise<DeliverablePipelineResult> {
  const startTime = Date.now();

  try {
    // 1. Get schema
    const schema = DeliverableSchemaRegistry.getSchema(type);
    
    let transformedData: any;
    let transformations: string[] = [];
    
    if (schema) {
      // 2. Transform data using schema
      const transformer = new DataTransformer(schema);
      const transformResult = transformer.transform(rawData);
      transformedData = transformResult.data;
      transformations = transformResult.transformations;
      
      if (!transformResult.isValid) {
        logger.warn('⚠️ Data validation issues during pipeline', {
          type,
          warnings: transformResult.warnings,
          completeness: Math.round(transformResult.completeness * 100) + '%',
        });
      }
    } else {
      // No schema, use raw data
      transformedData = rawData;
      logger.debug('No schema for type, using raw data', { type });
    }

    // 3. Render to all formats
    const renderResult = await visualizationEngine.render(type, transformedData);

    // 4. Score quality
    const quality = qualityGate.score(type, transformedData, renderResult);

    const processingTimeMs = Date.now() - startTime;

    logger.info('✅ Deliverable pipeline complete', {
      type,
      qualityScore: quality.score,
      qualityLevel: quality.level,
      renderer: renderResult.rendererUsed,
      processingTimeMs,
    });

    return {
      data: transformedData,
      formats: renderResult.formats,
      quality,
      metadata: {
        transformations,
        rendererUsed: renderResult.rendererUsed,
        processingTimeMs,
        schemaVersion: schema?.version || 'none',
      },
    };
  } catch (error) {
    logger.error('❌ Deliverable pipeline failed', {
      type,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    
    // Return minimal result on error
    return {
      data: rawData,
      formats: {
        json: rawData,
      },
      quality: {
        score: 0,
        level: 'poor',
        breakdown: [],
        needsRegeneration: true,
        suggestions: ['Pipeline processing failed, please try again'],
      },
      metadata: {
        transformations: [],
        rendererUsed: 'none',
        processingTimeMs: Date.now() - startTime,
        schemaVersion: 'none',
      },
    };
  }
}
