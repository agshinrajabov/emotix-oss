/**
 * Design Tokens - Single Source of Truth for Visual Styling
 * 
 * This module defines all design tokens used across renderers.
 * All colors, typography, spacing, and effects are defined here.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

// =============================================================================
// COLOR PALETTE
// =============================================================================

export const COLORS = {
  // Primary Brand Colors
  primary: {
    50: '#EEF2FF',
    100: '#E0EAFF',
    200: '#C7D7FE',
    300: '#A4BCFD',
    400: '#8098F9',
    500: '#6172F3',  // Main brand color
    600: '#444CE7',
    700: '#3538CD',
    800: '#2D31A6',
    900: '#2D3282',
  },

  // Neutral / Gray Scale
  neutral: {
    0: '#FFFFFF',
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
    950: '#0F1013',
  },

  // Semantic Colors
  success: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    200: '#A7F3D0',
    500: '#10B981',
    600: '#059669',
    700: '#047857',
  },

  warning: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    200: '#FDE68A',
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
    800: '#92400E',
  },

  error: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    200: '#FECACA',
    500: '#EF4444',
    600: '#DC2626',
    700: '#B91C1C',
  },

  info: {
    50: '#EFF6FF',
    100: '#DBEAFE',
    500: '#3B82F6',
    600: '#2563EB',
    700: '#1D4ED8',
  },

  // Accent Colors (for visuals, charts, etc.)
  violet: {
    100: '#EDE9FE',
    500: '#8B5CF6',
    600: '#7C3AED',
    700: '#6D28D9',
  },

  pink: {
    100: '#FCE7F3',
    500: '#EC4899',
    600: '#DB2777',
  },

  teal: {
    100: '#CCFBF1',
    500: '#14B8A6',
    600: '#0D9488',
  },

  orange: {
    100: '#FFEDD5',
    500: '#F97316',
    600: '#EA580C',
  },

  cyan: {
    100: '#CFFAFE',
    500: '#06B6D4',
    600: '#0891B2',
    700: '#0E7490',
  },
} as const;

// =============================================================================
// SURFACE COLORS (Semantic naming for UI surfaces)
// =============================================================================

export const SURFACES = {
  pure: COLORS.neutral[0],
  background: COLORS.neutral[50],
  elevated: COLORS.neutral[0],
  muted: COLORS.neutral[100],
  subtle: COLORS.neutral[200],
} as const;

// =============================================================================
// TEXT COLORS
// =============================================================================

export const TEXT = {
  primary: COLORS.neutral[950],
  secondary: COLORS.neutral[600],
  tertiary: COLORS.neutral[400],
  muted: COLORS.neutral[300],
  inverse: COLORS.neutral[0],
  link: COLORS.primary[600],
  linkHover: COLORS.primary[700],
} as const;

// =============================================================================
// TYPOGRAPHY
// =============================================================================

export const TYPOGRAPHY = {
  fontFamily: {
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
    heading: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },

  fontSize: {
    xs: '11px',
    sm: '13px',
    base: '14px',
    md: '15px',
    lg: '18px',
    xl: '20px',
    '2xl': '24px',
    '3xl': '30px',
    '4xl': '36px',
    '5xl': '48px',
  },

  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },

  lineHeight: {
    tight: 1.25,
    normal: 1.5,
    relaxed: 1.625,
    loose: 2,
  },

  letterSpacing: {
    tight: '-0.025em',
    normal: '0',
    wide: '0.025em',
  },
} as const;

// =============================================================================
// SPACING
// =============================================================================

export const SPACING = {
  0: '0',
  px: '1px',
  0.5: '2px',
  1: '4px',
  1.5: '6px',
  2: '8px',
  2.5: '10px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  7: '28px',
  8: '32px',
  9: '36px',
  10: '40px',
  12: '48px',
  14: '56px',
  16: '64px',
  20: '80px',
  24: '96px',
} as const;

// =============================================================================
// BORDERS
// =============================================================================

export const BORDERS = {
  radius: {
    none: '0',
    sm: '4px',
    md: '6px',
    lg: '8px',
    xl: '12px',
    '2xl': '16px',
    '3xl': '24px',
    full: '9999px',
  },

  width: {
    none: '0',
    thin: '1px',
    medium: '2px',
    thick: '3px',
  },

  color: {
    default: COLORS.neutral[200],
    subtle: COLORS.neutral[100],
    strong: COLORS.neutral[300],
    focus: COLORS.primary[500],
  },
} as const;

// =============================================================================
// SHADOWS
// =============================================================================

export const SHADOWS = {
  none: 'none',
  xs: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  sm: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
  xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
  '2xl': '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
  inner: 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.05)',
  // Colored shadows for cards
  primary: '0 4px 14px 0 rgba(97, 114, 243, 0.25)',
  success: '0 4px 14px 0 rgba(16, 185, 129, 0.25)',
  warning: '0 4px 14px 0 rgba(245, 158, 11, 0.25)',
  error: '0 4px 14px 0 rgba(239, 68, 68, 0.25)',
} as const;

// =============================================================================
// TRANSITIONS
// =============================================================================

export const TRANSITIONS = {
  duration: {
    fast: '150ms',
    normal: '200ms',
    slow: '300ms',
    slower: '500ms',
  },

  timing: {
    ease: 'ease',
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
    linear: 'linear',
  },

  // Common transition presets
  default: 'all 200ms ease',
  colors: 'color 200ms ease, background-color 200ms ease, border-color 200ms ease',
  transform: 'transform 200ms ease',
  opacity: 'opacity 200ms ease',
} as const;

// =============================================================================
// CHART COLORS (For data visualization)
// =============================================================================

export const CHART_COLORS = {
  // Categorical palette (distinct colors for categories)
  categorical: [
    COLORS.primary[500],
    COLORS.success[500],
    COLORS.warning[500],
    COLORS.violet[500],
    COLORS.pink[500],
    COLORS.teal[500],
    COLORS.orange[500],
    COLORS.cyan[500],
  ],

  // Sequential palette (for gradients/heatmaps)
  sequential: {
    blue: [COLORS.primary[100], COLORS.primary[300], COLORS.primary[500], COLORS.primary[700]],
    green: [COLORS.success[100], COLORS.success[500], COLORS.success[700]],
  },

  // Diverging palette (for positive/negative)
  diverging: {
    positive: COLORS.success[500],
    neutral: COLORS.neutral[300],
    negative: COLORS.error[500],
  },
} as const;

// =============================================================================
// REPORT-SPECIFIC THEMES
// =============================================================================

export const REPORT_THEMES = {
  interview: {
    primary: COLORS.primary[500],
    accent: COLORS.warning[500],
    badge: { bg: COLORS.primary[100], text: COLORS.primary[700] },
  },

  competitor: {
    primary: COLORS.violet[500],
    accent: COLORS.pink[500],
    badge: { bg: COLORS.violet[100], text: COLORS.violet[700] },
  },

  journey: {
    primary: COLORS.success[500],
    accent: COLORS.primary[500],
    badge: { bg: COLORS.success[100], text: COLORS.success[700] },
  },

  survey: {
    primary: COLORS.orange[500],
    accent: COLORS.teal[500],
    badge: { bg: COLORS.orange[100], text: COLORS.orange[600] },
  },

  strategic: {
    primary: COLORS.violet[600],
    accent: COLORS.pink[500],
    badge: { bg: COLORS.violet[100], text: COLORS.violet[700] },
  },

  wireframe: {
    primary: COLORS.neutral[500],
    accent: COLORS.cyan[500],
    badge: { bg: COLORS.neutral[100], text: COLORS.neutral[700] },
  },
} as const;

// =============================================================================
// TYPE EXPORTS
// =============================================================================

export type ColorScale = typeof COLORS.primary;
export type SpacingKey = keyof typeof SPACING;
export type FontSizeKey = keyof typeof TYPOGRAPHY.fontSize;
export type ShadowKey = keyof typeof SHADOWS;
export type ReportThemeKey = keyof typeof REPORT_THEMES;
