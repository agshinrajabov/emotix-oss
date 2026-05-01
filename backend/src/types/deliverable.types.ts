/**
 * Deliverable Orchestration Types
 *
 * Type definitions for the dynamic deliverable orchestration engine.
 * Used by CardTypeRegistry, DeliverableOrchestrator, CapabilityMatcher,
 * ValidationPipeline, and PromptBuilder services.
 */
import { z } from 'zod';

// ── Card Type Definition (Registry Entry) ────────────────────────────────

export type CardCategory = 'research' | 'design' | 'strategy' | 'technical' | 'validation';

export type Normalizer = (data: Record<string, any>) => Record<string, any>;
export type QualityScorer = (data: Record<string, any>) => number;

export interface CardTypeDefinition {
  typeId: string;
  displayName: string;
  category: CardCategory;
  requiredCapabilities: string[];
  toolIds: string[];
  promptTemplate: string;
  validationSchema: z.ZodSchema;
  normalizers: Normalizer[];
  qualityScorer: QualityScorer;
  minQualityScore: number;
  requiresWebSearch: boolean;
}

// ── Agent Capability Profile ─────────────────────────────────────────────

export interface AgentCapabilityProfile {
  agentId: string;
  capabilities: Map<string, number>; // capabilityId → proficiency 0.0-1.0
  maxDeliverables: number;
}

/** Raw format from Agent.skills JSONB — supports both legacy and new */
export type SkillEntry = string | { id: string; score: number };

// ── Deliverable Contract (Session Lifecycle) ─────────────────────────────

export type ContractStatus = 'assigned' | 'produced' | 'validated' | 'retrying' | 'skipped';

export interface DeliverableContract {
  contractId: string;
  sessionId: string;
  cardType: string;
  assignedAgentId: string;
  status: ContractStatus;
  retryCount: number;
  producedAt: Date | null;
  validationErrors: string[];
  qualityScore: number | null;
}

export interface CompletionReport {
  complete: boolean;
  produced: string[];
  missing: string[];
  contracts: DeliverableContract[];
}

export interface SessionDeliverableSummary {
  totalAssigned: number;
  totalProduced: number;
  totalSkipped: number;
  totalRetried: number;
  completionRate: number;
  contracts: DeliverableContract[];
}

// ── Validation Pipeline ──────────────────────────────────────────────────

export interface RetryContext {
  cardType: string;
  originalData: Record<string, any>;
  missingFields: Array<{ path: string; expectedFormat: string }>;
}

export interface PipelineResult {
  accepted: boolean;
  cardData: Record<string, any> | null;
  qualityScore: number;
  errors: PipelineError[];
  discardReason: string | null;
  retryContext?: RetryContext;
}

export interface PipelineError {
  stage: string;
  message: string;
  severity: 'error' | 'warning';
}

// ── Prompt Builder ───────────────────────────────────────────────────────

export interface PromptContext {
  agent: { name: string; role: string; id: string };
  session: { name: string; aiContext: string; id: string };
  assignedCardTypes: string[];
  contextBundle: any; // AgentContextBundle from SessionService
  enableMultiDeliverable: boolean;
  isRetry: boolean;
  retryCardTypes?: string[];
}

export interface PromptSection {
  priority: number; // Higher = more important (10 = highest)
  name: string;
  content: string;
}
