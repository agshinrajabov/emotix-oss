/**
 * Deliverable Type Definitions
 * Shared types for deliverable creation and management
 */

import type { Task } from '../../models/Task';
import type { Agent } from '../../models/Agent';
import type { DeliverableType } from '../../models/Deliverable';

export interface CreateDeliverableParams {
  toolName: string;
  toolOutput: unknown;
  task: Task;
  agent: Agent;
}

export interface ProcessedToolOutput {
  type: DeliverableType;
  title: string;
  content: {
    html?: string;
    svg?: string;
    json?: string;
    markdown?: string;
    raw?: string;
  };
  metadata?: Record<string, unknown>;
  wireframeId?: string;
}

export interface DisplayOptions {
  showStats: boolean;
  showVisual: boolean;
  allowExport: boolean;
  exportFormats: Array<'html' | 'pdf' | 'json' | 'jpeg'>;
}

export interface RenderOptions {
  escapeHtml?: boolean;
  sanitize?: boolean;
  theme?: 'light' | 'dark';
}

// Re-export from models for convenience
export type { DeliverableType };

