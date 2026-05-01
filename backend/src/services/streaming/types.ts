/**
 * Streaming Types - Interfaces for real-time progress updates
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

// =============================================================================
// STREAM EVENT TYPES
// =============================================================================

/**
 * Progress update event
 */
export interface ProgressEvent {
  type: 'progress';
  percent: number;       // 0-100
  message: string;       // Human-readable status
  stage?: string;        // Current stage/section
}

/**
 * Section start event
 */
export interface SectionStartEvent {
  type: 'section_start';
  section: string;       // Section name
  index: number;         // Section index
  total: number;         // Total sections
}

/**
 * Section complete event
 */
export interface SectionCompleteEvent {
  type: 'section_complete';
  section: string;       // Section name
  content?: any;         // Optional content preview
  duration: number;      // Time taken in ms
}

/**
 * Generation complete event
 */
export interface CompleteEvent {
  type: 'complete';
  deliverableId?: string;
  totalDuration: number; // Total time in ms
  qualityScore?: number; // Optional quality score
}

/**
 * Error event
 */
export interface ErrorEvent {
  type: 'error';
  message: string;
  code?: string;
  recoverable: boolean;
}

/**
 * Token/chunk streaming event (for real-time text)
 */
export interface TokenEvent {
  type: 'token';
  content: string;       // Partial content
  section?: string;      // Which section this belongs to
}

/**
 * Union type for all stream events
 */
export type StreamEvent = 
  | ProgressEvent
  | SectionStartEvent
  | SectionCompleteEvent
  | CompleteEvent
  | ErrorEvent
  | TokenEvent;

// =============================================================================
// STREAM CONTEXT
// =============================================================================

/**
 * Context for a streaming session
 */
export interface StreamContext {
  taskId: string;
  connectionId?: string;
  startTime: Date;
  currentSection?: string;
  sectionIndex: number;
  totalSections: number;
}

/**
 * Stream listener callback
 */
export type StreamListener = (event: StreamEvent) => void;

/**
 * Stream listener options
 */
export interface StreamListenerOptions {
  /** Only receive events of these types */
  eventTypes?: StreamEvent['type'][];
  
  /** Whether to receive token events (can be high frequency) */
  includeTokens?: boolean;
}

// =============================================================================
// STREAM SESSION
// =============================================================================

/**
 * A streaming session for a specific task
 */
export interface StreamSession {
  taskId: string;
  listeners: Map<string, { listener: StreamListener; options: StreamListenerOptions }>;
  context: StreamContext;
  isActive: boolean;
}

// =============================================================================
// GENERATION STAGES
// =============================================================================

/**
 * Standard generation stages for reports
 */
export const GENERATION_STAGES = {
  INITIALIZING: 'Initializing',
  ANALYZING_CONTEXT: 'Analyzing Context',
  GENERATING_STRUCTURE: 'Generating Structure',
  GENERATING_CONTENT: 'Generating Content',
  ENHANCING_QUALITY: 'Enhancing Quality',
  RENDERING: 'Rendering',
  VALIDATING: 'Validating',
  FINALIZING: 'Finalizing',
} as const;

export type GenerationStage = typeof GENERATION_STAGES[keyof typeof GENERATION_STAGES];
