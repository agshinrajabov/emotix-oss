/**
 * Deliverable Orchestrator Service
 *
 * Manages the lifecycle of deliverable assignments within a session.
 * Tracks assigned vs produced deliverables, detects gaps, and coordinates
 * targeted retries for missing card types.
 *
 * All state is in-memory per session — not persisted to DB.
 */
import { v4 as uuidv4 } from 'uuid';
import { Agent } from '../models/Agent';
import { cardTypeRegistry } from '../config/CardTypeRegistry';
import { CapabilityMatcher } from './CapabilityMatcher';
import {
  DeliverableContract,
  CompletionReport,
  SessionDeliverableSummary,
} from '../types/deliverable.types';
import { logger } from '../config/logger';

const MAX_RETRIES = 2;

export class DeliverableOrchestrator {
  /** sessionId → contracts[] */
  private sessions = new Map<string, DeliverableContract[]>();

  // ── Session Initialization ─────────────────────────────────────────────

  /**
   * Create contracts for a session, assigning card types to agents
   * using capability-based matching.
   */
  createContracts(
    sessionId: string,
    deliverablePlan: string[],
    agents: Agent[],
  ): DeliverableContract[] {
    const assignments = CapabilityMatcher.assignDeliverables(agents, deliverablePlan);
    const contracts: DeliverableContract[] = [];

    for (const [agentId, cardTypes] of assignments) {
      for (const cardType of cardTypes) {
        contracts.push({
          contractId: uuidv4(),
          sessionId,
          cardType,
          assignedAgentId: agentId,
          status: 'assigned',
          retryCount: 0,
          producedAt: null,
          validationErrors: [],
          qualityScore: null,
        });
      }
    }

    this.sessions.set(sessionId, contracts);

    logger.info('📋 Deliverable contracts created', {
      sessionId,
      totalContracts: contracts.length,
      assignments: Object.fromEntries(
        Array.from(assignments.entries()).map(([id, types]) => {
          const agent = agents.find(a => a.id === id);
          return [agent?.name ?? id, types];
        })
      ),
    });

    return contracts;
  }

  /**
   * Create contracts from an existing dispatch plan (pre-assigned by IntentClassifier).
   * Used during migration when the LLM-based classifier already assigned roles.
   */
  createContractsFromPlan(
    sessionId: string,
    agentAssignments: Map<string, string[]>,
  ): DeliverableContract[] {
    const contracts: DeliverableContract[] = [];

    for (const [agentId, cardTypes] of agentAssignments) {
      for (const cardType of cardTypes) {
        contracts.push({
          contractId: uuidv4(),
          sessionId,
          cardType,
          assignedAgentId: agentId,
          status: 'assigned',
          retryCount: 0,
          producedAt: null,
          validationErrors: [],
          qualityScore: null,
        });
      }
    }

    this.sessions.set(sessionId, contracts);
    return contracts;
  }

  // ── Assignment Queries ─────────────────────────────────────────────────

  getAssignmentsForAgent(sessionId: string, agentId: string): DeliverableContract[] {
    const contracts = this.sessions.get(sessionId) ?? [];
    return contracts.filter(c => c.assignedAgentId === agentId);
  }

  getCardTypesForAgent(sessionId: string, agentId: string): string[] {
    return this.getAssignmentsForAgent(sessionId, agentId).map(c => c.cardType);
  }

  // ── Post-Generation Verification ──────────────────────────────────────

  /**
   * Compare assigned vs produced card types for an agent.
   * Updates contract statuses and returns what's missing.
   */
  reportProduced(
    sessionId: string,
    agentId: string,
    producedCardTypes: string[],
  ): CompletionReport {
    const contracts = this.getAssignmentsForAgent(sessionId, agentId);
    const producedSet = new Set(producedCardTypes);
    const produced: string[] = [];
    const missing: string[] = [];

    for (const contract of contracts) {
      if (producedSet.has(contract.cardType)) {
        contract.status = 'produced';
        contract.producedAt = new Date();
        produced.push(contract.cardType);
      } else if (contract.status === 'assigned' || contract.status === 'retrying') {
        missing.push(contract.cardType);
      }
    }

    const complete = missing.length === 0;

    if (!complete) {
      logger.warn('📋 Missing deliverables detected', {
        sessionId,
        agentId,
        produced,
        missing,
        total: contracts.length,
      });
    }

    return { complete, produced, missing, contracts };
  }

  // ── Targeted Retry ─────────────────────────────────────────────────────

  /**
   * Build a focused retry prompt requesting only the missing card types.
   * Includes the card type schemas and templates from the registry.
   */
  buildRetryPrompt(
    sessionId: string,
    agentId: string,
    missingCardTypes: string[],
  ): string {
    const sections: string[] = [];

    sections.push(`You previously produced some deliverables but MISSED the following card types. You MUST produce them now.`);
    sections.push(`IMPORTANT: Produce ONLY the missing card types listed below. Do NOT reproduce any cards you already created.`);
    sections.push('');

    for (const cardType of missingCardTypes) {
      const template = cardTypeRegistry.getPromptTemplate(cardType);
      const def = cardTypeRegistry.get(cardType);

      sections.push(`--- MISSING CARD TYPE: ${cardType} ---`);
      if (template) {
        sections.push(template);
      }
      if (def) {
        const tools = def.toolIds.filter(t => t !== 'web_search');
        if (tools.length > 0) {
          sections.push(`Required tools: ${tools.join(', ')}`);
        }
      }
      sections.push('');
    }

    sections.push(`Temperature: Use deterministic output. Be precise and complete.`);
    sections.push(`Output format: Return the missing deliverables as tool calls, one per card type.`);

    return sections.join('\n');
  }

  /**
   * Record the result of a retry attempt.
   * Transitions contract to 'produced' on success or 'skipped' on max retries.
   */
  recordRetryAttempt(sessionId: string, cardType: string, success: boolean): void {
    const contracts = this.sessions.get(sessionId) ?? [];
    const contract = contracts.find(c => c.cardType === cardType);
    if (!contract) return;

    contract.retryCount++;

    if (success) {
      contract.status = 'produced';
      contract.producedAt = new Date();
      logger.info('✅ Retry successful', {
        sessionId,
        cardType,
        retryCount: contract.retryCount,
      });
    } else if (contract.retryCount >= MAX_RETRIES) {
      contract.status = 'skipped';
      logger.warn('⏭️ Max retries reached, skipping deliverable', {
        sessionId,
        cardType,
        retryCount: contract.retryCount,
      });
    } else {
      contract.status = 'retrying';
      logger.info('🔄 Retry attempt recorded', {
        sessionId,
        cardType,
        retryCount: contract.retryCount,
        maxRetries: MAX_RETRIES,
      });
    }
  }

  /**
   * Check if a card type can still be retried.
   */
  canRetry(sessionId: string, cardType: string): boolean {
    const contracts = this.sessions.get(sessionId) ?? [];
    const contract = contracts.find(c => c.cardType === cardType);
    if (!contract) return false;
    return contract.retryCount < MAX_RETRIES && contract.status !== 'skipped';
  }

  // ── Session Summary ────────────────────────────────────────────────────

  getSessionSummary(sessionId: string): SessionDeliverableSummary {
    const contracts = this.sessions.get(sessionId) ?? [];

    const totalAssigned = contracts.length;
    const totalProduced = contracts.filter(c => c.status === 'produced' || c.status === 'validated').length;
    const totalSkipped = contracts.filter(c => c.status === 'skipped').length;
    const totalRetried = contracts.filter(c => c.retryCount > 0).length;
    const completionRate = totalAssigned > 0 ? totalProduced / totalAssigned : 1;

    return {
      totalAssigned,
      totalProduced,
      totalSkipped,
      totalRetried,
      completionRate,
      contracts,
    };
  }

  // ── Cleanup ────────────────────────────────────────────────────────────

  /** Remove session data from memory after completion */
  clearSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }
}

// ── Singleton Export ──────────────────────────────────────────────────────

export const deliverableOrchestrator = new DeliverableOrchestrator();
