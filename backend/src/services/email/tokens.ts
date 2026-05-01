/**
 * Email Design Tokens
 * ═══════════════════════════════════════════════════════
 * Mirrors the landing-page design system (tokens.css).
 * Hardcoded hex — email clients don't support CSS vars.
 *
 * Source of truth: landing-page/src/styles/tokens.css
 * ═══════════════════════════════════════════════════════
 */
export const EMAIL_TOKENS = {
  // ── Core Palette ──────────────────────────────────────
  ink: '#0a0a0b',
  paper: '#fafaf9',
  stone: '#78716c',
  whisper: '#e7e5e4',
  caption: '#a8a29e',

  // ── Accent ────────────────────────────────────────────
  accent: '#6172f3',
  accentHover: '#4f5ed9',
  accentText: '#4338ca',
  accentDim: '#eef0fe',
  accentBg: '#f8f9ff',

  // ── Semantic ──────────────────────────────────────────
  success: '#16a34a',
  successBg: '#f0fdf4',
  successBorder: '#dcfce7',
  successText: '#166534',

  error: '#ef4444',
  errorBg: '#fef2f2',
  errorBorder: '#fecaca',
  errorText: '#991b1b',

  warning: '#f59e0b',
  warningBg: '#fffbeb',
  warningBorder: '#fde68a',
  warningText: '#92400e',

  info: '#3b82f6',
  infoBg: '#eff6ff',
  infoBorder: '#dbeafe',
  infoText: '#1e40af',

  // ── Layout ────────────────────────────────────────────
  bgOuter: '#f5f5f4',
  white: '#ffffff',

  // ── Typography (matching landing-page Inter setup) ────
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",

  // ── Sizing (matching landing-page --radius-lg / --radius-md) ──
  cardWidth: 600,
  borderRadius: '16px',
  borderRadiusSm: '10px',
  borderRadiusXs: '6px',
  shadow: '0 1px 3px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.02)',

  // ── Brand ─────────────────────────────────────────────
  logoColor: '#6A52F4',
  logoUrl: 'https://app.emotix.co/email-logo.png',
  fromEmail: 'Emotix <noreply@emotix.co>',
  siteUrl: 'https://emotix.co',
  appUrl: 'https://app.emotix.co',
} as const;
