/**
 * RenderingService - Orchestrator for Plugin-Based Rendering
 * 
 * This service manages all renderers and dispatches render requests
 * to the appropriate renderer based on deliverable type.
 * 
 * Features:
 * - Plugin architecture (register custom renderers)
 * - Priority-based renderer selection
 * - Fallback handling
 * - Performance tracking
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';
import { logger } from '../../config/logger';
import {
  Renderer,
  RendererRegistration,
  RenderOptions,
  RenderResult,
  RenderedOutput,
  IRenderingService,
} from './types';

// Import renderers
import { InterviewRenderer } from './renderers/InterviewRenderer';
import { TrendAnalysisRenderer } from './renderers/TrendAnalysisRenderer';
import { JourneyMapRenderer } from './renderers/JourneyMapRenderer';
import { CompetitorRenderer } from './renderers/CompetitorRenderer';
import { WireframeRenderer } from './renderers/WireframeRenderer';
import { DocumentRenderer } from './renderers/DocumentRenderer';
import { SWOTRenderer } from './renderers/SWOTRenderer';
import { BMCRenderer } from './renderers/BMCRenderer';

// =============================================================================
// RENDERING SERVICE
// =============================================================================

class RenderingServiceImpl implements IRenderingService {
  private renderers: Map<string, RendererRegistration> = new Map();
  private typeToRenderers: Map<DeliverableType, string[]> = new Map();

  constructor() {
    this.registerDefaultRenderers();
  }

  /**
   * Register default renderers
   */
  private registerDefaultRenderers(): void {
    // Register all built-in renderers
    this.register(new InterviewRenderer(), 100);
    this.register(new TrendAnalysisRenderer(), 100);
    this.register(new JourneyMapRenderer(), 100);
    this.register(new CompetitorRenderer(), 100);
    this.register(new WireframeRenderer(), 100);
    this.register(new DocumentRenderer(), 100);
    this.register(new SWOTRenderer(), 100);
    this.register(new BMCRenderer(), 100);
    
    logger.info('🎨 RenderingService initialized', {
      rendererCount: this.renderers.size,
      renderers: Array.from(this.renderers.keys()),
    });
  }

  /**
   * Register a renderer
   */
  register(renderer: Renderer, priority = 50): void {
    const registration: RendererRegistration = { renderer, priority };
    this.renderers.set(renderer.name, registration);

    // Update type-to-renderer mapping
    for (const type of renderer.supportedTypes) {
      const existing = this.typeToRenderers.get(type) || [];
      if (!existing.includes(renderer.name)) {
        existing.push(renderer.name);
        // Sort by priority (highest first)
        existing.sort((a, b) => {
          const prioA = this.renderers.get(a)?.priority || 0;
          const prioB = this.renderers.get(b)?.priority || 0;
          return prioB - prioA;
        });
        this.typeToRenderers.set(type, existing);
      }
    }

    logger.debug('🔌 Renderer registered', {
      name: renderer.name,
      priority,
      supportedTypes: renderer.supportedTypes,
    });
  }

  /**
   * Render data for a given deliverable type
   */
  async render(
    type: DeliverableType,
    data: any,
    options: RenderOptions = {}
  ): Promise<RenderResult> {
    const startTime = Date.now();

    // Find renderer for this type
    const rendererNames = this.typeToRenderers.get(type);
    if (!rendererNames || rendererNames.length === 0) {
      logger.warn('⚠️ No renderer found for type', { type });
      return {
        success: false,
        error: `No renderer registered for type: ${type}`,
        renderTime: Date.now() - startTime,
      };
    }

    // Try renderers in priority order
    for (const name of rendererNames) {
      const registration = this.renderers.get(name);
      if (!registration) continue;

      const renderer = registration.renderer;

      // Validate data if validator exists
      if (renderer.validate) {
        const validationResult = renderer.validate(data);
        if (validationResult !== true) {
          logger.debug('🚫 Renderer validation failed, trying next', {
            renderer: name,
            error: validationResult,
          });
          continue;
        }
      }

      try {
        const output = await renderer.render(data, options);
        const renderTime = Date.now() - startTime;

        logger.debug('✅ Render successful', {
          renderer: name,
          type,
          renderTime,
          formats: Object.keys(output).filter(k => output[k as keyof RenderedOutput]),
        });

        return {
          success: true,
          output,
          rendererUsed: name,
          renderTime,
        };
      } catch (error) {
        logger.error('❌ Renderer failed', {
          renderer: name,
          type,
          error: error instanceof Error ? error.message : String(error),
        });
        // Continue to next renderer
      }
    }

    return {
      success: false,
      error: `All renderers failed for type: ${type}`,
      renderTime: Date.now() - startTime,
    };
  }

  /**
   * Get all renderers for a type
   */
  getRenderersForType(type: DeliverableType): Renderer[] {
    const names = this.typeToRenderers.get(type) || [];
    return names
      .map(name => this.renderers.get(name)?.renderer)
      .filter((r): r is Renderer => r !== undefined);
  }

  /**
   * Get supported formats for a type
   */
  getSupportedFormats(type: DeliverableType): (keyof RenderedOutput)[] {
    const renderers = this.getRenderersForType(type);
    const formats = new Set<keyof RenderedOutput>();
    
    for (const renderer of renderers) {
      for (const format of renderer.supportedFormats) {
        formats.add(format);
      }
    }
    
    return Array.from(formats);
  }

  /**
   * Check if a type can be rendered
   */
  canRender(type: DeliverableType): boolean {
    return this.typeToRenderers.has(type);
  }

  /**
   * Get all registered renderer names
   */
  getRegisteredRenderers(): string[] {
    return Array.from(this.renderers.keys());
  }

  /**
   * Get all supported types
   */
  getSupportedTypes(): DeliverableType[] {
    return Array.from(this.typeToRenderers.keys());
  }

  /**
   * Log current configuration
   */
  logConfiguration(): void {
    logger.info('📋 RenderingService Configuration', {
      rendererCount: this.renderers.size,
      renderers: this.getRegisteredRenderers(),
      supportedTypes: this.getSupportedTypes(),
    });
  }
}

// =============================================================================
// SINGLETON EXPORT
// =============================================================================

export const renderingService = new RenderingServiceImpl();

// Also export the class for testing
export { RenderingServiceImpl as RenderingService };
