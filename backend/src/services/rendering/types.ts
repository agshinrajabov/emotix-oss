/**
 * Rendering Types - Interfaces for the Plugin-Based Rendering Architecture
 * 
 * This module defines the contracts for all renderers in the system.
 * Renderers are responsible for converting tool output data into visual formats.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';

// =============================================================================
// RENDERED OUTPUT
// =============================================================================

/**
 * Output formats that a renderer can produce
 */
export interface RenderedOutput {
  /** HTML representation */
  html?: string;
  
  /** SVG representation (for diagrams, charts) */
  svg?: string;
  
  /** Markdown representation */
  markdown?: string;
  
  /** Raw JSON data (for API responses) */
  json?: any;
  
  /** Plain text representation */
  text?: string;
}

// =============================================================================
// RENDER OPTIONS
// =============================================================================

/**
 * Options that can be passed to renderers
 */
export interface RenderOptions {
  /** Color theme */
  theme?: 'light' | 'dark';
  
  /** Compact mode (reduced spacing/margins) */
  compact?: boolean;
  
  /** Include inline CSS styles */
  includeStyles?: boolean;
  
  /** Target format priority (which format to focus on) */
  primaryFormat?: keyof RenderedOutput;
  
  /** Custom CSS to inject */
  customCSS?: string;
  
  /** Metadata to pass through */
  metadata?: Record<string, any>;
}

// =============================================================================
// RENDERER INTERFACE
// =============================================================================

/**
 * Base interface for all renderers
 * 
 * Each renderer handles one or more deliverable types and produces
 * consistent output across formats.
 * 
 * @template T - The expected data type from the tool output
 */
export interface Renderer<T = any> {
  /** Unique name for this renderer */
  readonly name: string;
  
  /** Deliverable types this renderer can handle */
  readonly supportedTypes: DeliverableType[];
  
  /** Available output formats */
  readonly supportedFormats: (keyof RenderedOutput)[];
  
  /**
   * Check if this renderer can handle the given type
   */
  canRender(type: DeliverableType): boolean;
  
  /**
   * Render the data into the requested formats
   * 
   * @param data - Tool output data
   * @param options - Rendering options
   * @returns Rendered output in available formats
   */
  render(data: T, options?: RenderOptions): Promise<RenderedOutput>;
  
  /**
   * Validate that the data is in the expected format
   * 
   * @param data - Data to validate
   * @returns true if valid, or string error message if invalid
   */
  validate?(data: any): true | string;
}

// =============================================================================
// REGISTRATION & LOOKUP
// =============================================================================

/**
 * Registry entry for a renderer
 */
export interface RendererRegistration {
  renderer: Renderer;
  priority: number;  // Higher priority = preferred when multiple match
}

/**
 * Result of a render operation
 */
export interface RenderResult {
  success: boolean;
  output?: RenderedOutput;
  error?: string;
  rendererUsed?: string;
  renderTime?: number;  // milliseconds
}

// =============================================================================
// ABSTRACT BASE CLASS
// =============================================================================

/**
 * Abstract base class for renderers providing common functionality
 */
export abstract class BaseRenderer<T = any> implements Renderer<T> {
  abstract readonly name: string;
  abstract readonly supportedTypes: DeliverableType[];
  abstract readonly supportedFormats: (keyof RenderedOutput)[];
  
  canRender(type: DeliverableType): boolean {
    return this.supportedTypes.includes(type);
  }
  
  abstract render(data: T, options?: RenderOptions): Promise<RenderedOutput>;
  
  /**
   * Default validation - can be overridden by subclasses
   */
  validate(data: any): true | string {
    if (data === null || data === undefined) {
      return 'Data cannot be null or undefined';
    }
    return true;
  }
  
  /**
   * Helper to escape HTML
   */
  protected escapeHtml(text: string): string {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
  
  /**
   * Helper to parse inline markdown
   */
  protected parseMarkdown(text: string): string {
    if (!text) return '';
    return text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
  
  /**
   * Helper to format arrays as HTML lists
   */
  protected formatList(items: string[], ordered = false): string {
    if (!items || items.length === 0) return '';
    const tag = ordered ? 'ol' : 'ul';
    const listItems = items.map(item => `<li>${this.parseMarkdown(this.escapeHtml(item))}</li>`).join('\n');
    return `<${tag}>\n${listItems}\n</${tag}>`;
  }
  
  /**
   * Helper to create section HTML
   */
  protected section(title: string, content: string, className = ''): string {
    return `
      <section class="section ${className}">
        <h3 class="section-title">${this.escapeHtml(title)}</h3>
        <div class="section-content">
          ${content}
        </div>
      </section>
    `;
  }
  
  /**
   * Helper to create card HTML
   */
  protected card(title: string, content: string, className = ''): string {
    return `
      <div class="card ${className}">
        ${title ? `<div class="card-header"><h4>${this.escapeHtml(title)}</h4></div>` : ''}
        <div class="card-body">
          ${content}
        </div>
      </div>
    `;
  }
  
  /**
   * Helper to create badge HTML
   */
  protected badge(text: string, variant: 'primary' | 'success' | 'warning' | 'error' = 'primary'): string {
    return `<span class="badge badge-${variant}">${this.escapeHtml(text)}</span>`;
  }
}

// =============================================================================
// DATA INTERFACES (Common tool output shapes)
// =============================================================================

/**
 * Common interview/research data structure
 */
export interface InterviewData {
  title?: string;
  description?: string;
  summary?: string;
  participants?: number;
  duration?: string;
  insights?: string[];
  painPoints?: string[];
  opportunities?: string[];
  quotes?: Array<{ text: string; author?: string }>;
  recommendations?: string[];
  methodology?: string;
}

/**
 * Common journey map data structure
 */
export interface JourneyMapData {
  title?: string;
  persona?: string;
  stages: Array<{
    name: string;
    description?: string;
    touchpoints?: string[];
    emotions?: number;  // -1 to 1
    painPoints?: string[];
    opportunities?: string[];
  }>;
}

/**
 * Common competitor analysis data structure
 */
export interface CompetitorData {
  title?: string;
  competitors: Array<{
    name: string;
    description?: string;
    strengths?: string[];
    weaknesses?: string[];
    marketPosition?: string;
    pricing?: string;
    website?: string;
    keyFeatures?: string[];
    marketData?: {
      fundingRaised?: string;
      monthlyUsers?: string;
      foundedYear?: number | string;
    };
  }>;
  opportunities?: string[];
  threats?: string[];
  recommendations?: string[];
}

/**
 * Common trend analysis data structure
 */
export interface TrendAnalysisData {
  industry?: string;
  timeframe?: string;
  summary?: string;
  trends: Array<{
    name: string;
    description?: string;
    impact?: 'High' | 'Medium' | 'Low';
    timeline?: string;
  }>;
  wildcards?: string[];
}

/**
 * Common wireframe/UI design data structure
 */
export interface WireframeData {
  title?: string;
  description?: string;
  pageName?: string;
  screenName?: string;
  svg?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  components?: Array<{
    name: string;
    type: string;
    description?: string;
  }>;
  annotations?: string[];
  screens?: Array<{
    title: string;
    svg: string;
    annotations?: string[];
    components?: Array<{
      name: string;
      type: string;
      description?: string;
    }>;
  }>;
}

/**
 * Common SWOT analysis data structure
 */
export interface SWOTData {
  title?: string;
  description?: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

/**
 * Common Business Model Canvas data structure
 */
export interface BMCData {
  title: string;
  description?: string;
  keyPartners: { items: string[] };
  keyActivities: { items: string[] };
  keyResources: { items: string[] };
  valuePropositions: { items: string[] };
  customerRelationships: { items: string[] };
  channels: { items: string[] };
  customerSegments: { items: string[] };
  costStructure: { items: string[] };
  revenueStreams: { items: string[] };
}

// =============================================================================
// SERVICE INTERFACE
// =============================================================================

/**
 * Interface for the RenderingService
 */
export interface IRenderingService {
  /**
   * Register a renderer
   */
  register(renderer: Renderer, priority?: number): void;
  
  /**
   * Render data for a given deliverable type
   */
  render(type: DeliverableType, data: any, options?: RenderOptions): Promise<RenderResult>;
  
  /**
   * Get all renderers for a type
   */
  getRenderersForType(type: DeliverableType): Renderer[];
  
  /**
   * Get supported formats for a type
   */
  getSupportedFormats(type: DeliverableType): (keyof RenderedOutput)[];
  
  /**
   * Check if a type can be rendered
   */
  canRender(type: DeliverableType): boolean;
}
