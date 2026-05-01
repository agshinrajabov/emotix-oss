import { z } from 'zod';

// ── Intent Classification Schemas ──────────────────────────────────────────

export const IntentCategory = z.enum([
  'broad_exploration',
  'competitive_analysis',
  'user_research',
  'product_design',
  'go_to_market',
  'technical_architecture',
  'market_validation',
  'follow_up',
  'regenerate',
  'nonsense',
  'clarify_required',
]);

export type IntentCategory = z.infer<typeof IntentCategory>;

// ── Deliverable Assignment (per-agent, per-session) ────────────────────────

export const DeliverableAssignmentSchema = z.object({
  cardType: z.string(),
  assignedRole: z.string(),
  tools: z.array(z.string()).optional(),
  promptSuffix: z.string().optional(),
});

export type DeliverableAssignment = z.infer<typeof DeliverableAssignmentSchema>;

export const ClarifyingQuestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  options: z.array(z.string()).optional(),
});

export type ClarifyingQuestion = z.infer<typeof ClarifyingQuestionSchema>;

export const PromptType = z.enum([
  'b2b_saas',
  'consumer_app',
  'marketplace',
  'technical',
  'general',
]);

export type PromptType = z.infer<typeof PromptType>;

export const PlatformType = z.enum([
  'mobile_app',
  'web_app',
  'tablet_app',
  'cross_platform',
]);

export type PlatformType = z.infer<typeof PlatformType>;

export const SessionMode = z.enum(['new_idea', 'existing_product', 'hybrid']);
export type SessionMode = z.infer<typeof SessionMode>;

export const ProductContextSchema = z.object({
  productName: z.string().nullable().optional(),
  productCategory: z.string().nullable().optional(),
  analysisAngle: z.string().nullable().optional(),
});
export type ProductContext = z.infer<typeof ProductContextSchema>;

export const IntentClassificationResultSchema = z.object({
  intent: IntentCategory,
  confidence: z.number().min(0).max(1),
  agentRoles: z.array(z.string()),
  toolFilter: z.array(z.string()),
  reasoning: z.string(),
  maxAgents: z.number().int().min(1).max(10).default(5),
  deliverablePlan: z.array(DeliverableAssignmentSchema).optional(),
  ambiguityScore: z.number().min(0).max(1).default(0),
  promptType: PromptType.default('general'),
  platformType: PlatformType.default('cross_platform'),
  clarifyingQuestions: z.array(ClarifyingQuestionSchema).optional(),
  sessionMode: SessionMode.default('new_idea'),
  productContext: ProductContextSchema.nullable().optional(),
  isNarrowRequest: z.boolean().default(false),
  translatedIdea: z.string().optional(),
  correctionDetected: z.boolean().default(false),
});

export type IntentClassificationResult = z.infer<typeof IntentClassificationResultSchema>;

// ── Agent Dispatch Plan ────────────────────────────────────────────────────

export const SessionDeliverableSummarySchema = z.object({
  agentName: z.string(),
  agentRole: z.string(),
  deliverableType: z.string(),
  deliverableLabel: z.string(),
});

export type SessionDeliverableSummary = z.infer<typeof SessionDeliverableSummarySchema>;

export interface AgentDeliverableConfig {
  cardTypes: string[];
  tools: string[];
  promptSuffix: string;
}

export interface AgentDispatchPlan {
  agents: any[]; // Agent entities from TypeORM
  agentTools: Map<string, string[]>; // agentId → tool whitelist
  agentDeliverableAssignments: Map<string, AgentDeliverableConfig>; // agentId → deliverable config
  sessionContext: string; // Summary of existing deliverables for dedup
  isOverride: boolean; // True if @-mention bypassed classification
  isFallback: boolean; // True if classification failed
  platformType: PlatformType; // Detected platform type for wireframe device selection
  sessionMode: SessionMode; // Whether analyzing existing product or new idea
  intent: IntentCategory; // Classified intent for post-processing gates
}
