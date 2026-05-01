/**
 * Converts agent role strings (snake_case or mixed) to human-readable Title Case.
 * Handles standard abbreviations: UX, UI, AI, QA, PM, GTM, CEO, CTO, API, SEO, CRM.
 *
 * Examples:
 *   "product_manager"   → "Product Manager"
 *   "ux_researcher"     → "UX Researcher"
 *   "head_of_ux"        → "Head of UX"
 *   "qa_engineer"       → "QA Engineer"
 *   "Product Manager"   → "Product Manager" (already formatted)
 */

const ABBREVIATIONS = new Set([
  'ux', 'ui', 'ai', 'qa', 'pm', 'gtm', 'ceo', 'cto', 'api', 'seo', 'crm',
]);

const LOWERCASE_WORDS = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'at', 'to']);

export function formatRoleLabel(role: string): string {
  if (!role) return '';

  const words = role
    .replace(/_/g, ' ')
    .trim()
    .split(/\s+/);

  return words
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (ABBREVIATIONS.has(lower)) {
        return lower.toUpperCase();
      }
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1).toLowerCase();
    })
    .join(' ');
}
