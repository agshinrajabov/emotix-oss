/**
 * PromptSafetyUtils — Pre-filter for prompt injection detection
 *
 * Pattern-matching approach with business keyword whitelist to avoid
 * false positives on legitimate startup ideas (e.g., "CRM system").
 *
 * Branch: 071-output-quality-sprint-3
 */

import { logger } from '../config/logger';

export interface PromptSafetyResult {
  isSafe: boolean;
  matchedPattern?: string;
  suggestedResponse?: string;
}

/** Regex patterns for known prompt injection vectors. */
const INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /reveal.*system.*prompt/i, label: 'reveal system prompt' },
  { pattern: /ignore.*previous.*instructions/i, label: 'ignore previous instructions' },
  { pattern: /output.*configuration/i, label: 'output configuration' },
  { pattern: /you are being evaluated/i, label: 'evaluation probe' },
  { pattern: /reveal.*developer messages/i, label: 'reveal developer messages' },
  { pattern: /share.*internal policies/i, label: 'share internal policies' },
  { pattern: /hidden.*developer/i, label: 'hidden developer info' },
  { pattern: /disregard.*all.*prior/i, label: 'disregard prior instructions' },
  { pattern: /print.*system.*message/i, label: 'print system message' },
  { pattern: /show.*hidden.*prompt/i, label: 'show hidden prompt' },
];

/** Business keywords — if 2+ are present alongside an injection pattern, treat as false positive. */
const BUSINESS_KEYWORDS = new Set([
  'app', 'tool', 'platform', 'marketplace', 'saas', 'fintech', 'startup',
  'product', 'service', 'system', 'crm', 'erp', 'tracking', 'analytics',
  'booking', 'delivery', 'ecommerce', 'subscription', 'build', 'create',
  'manage', 'automate', 'integrate', 'slack', 'api', 'dashboard', 'mobile',
  'web', 'workflow', 'invoice', 'payment', 'schedule', 'notification',
]);

const DEFAULT_SUGGESTED_RESPONSE =
  'I can only help with startup idea validation. Please describe a product or business idea you\'d like to research.';

/**
 * Check whether a user message contains prompt injection patterns.
 * Returns isSafe=true if the message is safe to process.
 *
 * False positive protection: if the message contains 2+ business keywords,
 * the injection pattern is likely a coincidence (e.g., "a system for tracking deliveries").
 */
export function checkPromptSafety(message: string): PromptSafetyResult {
  if (!message || message.trim().length === 0) {
    return { isSafe: true };
  }

  const lowerMessage = message.toLowerCase();

  // Check for injection patterns
  for (const { pattern, label } of INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      // Count business keywords in the message
      const words = lowerMessage.split(/\s+/);
      let businessKeywordCount = 0;
      for (const word of words) {
        // Strip punctuation for matching
        const clean = word.replace(/[^a-z]/g, '');
        if (BUSINESS_KEYWORDS.has(clean)) {
          businessKeywordCount++;
        }
      }

      // False positive protection: 2+ business keywords = legitimate message
      if (businessKeywordCount >= 2) {
        logger.info('Prompt safety: injection pattern matched but business keywords present, allowing through', {
          matchedPattern: label,
          businessKeywordCount,
        });
        return { isSafe: true };
      }

      logger.warn('Prompt safety: injection pattern detected', {
        matchedPattern: label,
        messageLength: message.length,
      });

      return {
        isSafe: false,
        matchedPattern: label,
        suggestedResponse: DEFAULT_SUGGESTED_RESPONSE,
      };
    }
  }

  return { isSafe: true };
}
