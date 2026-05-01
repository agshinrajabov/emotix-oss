/**
 * CSS Builder - Utilities for generating CSS from design tokens
 * 
 * This module provides functions to inject design tokens into HTML
 * and generate consistent styling across all renderers.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import {
  COLORS,
  SURFACES,
  TEXT,
  TYPOGRAPHY,
  SPACING,
  BORDERS,
  SHADOWS,
  TRANSITIONS,
  REPORT_THEMES,
  type ReportThemeKey,
} from './tokens';

// =============================================================================
// BASE STYLES
// =============================================================================

/**
 * Generate base CSS reset and common styles
 */
export function getBaseStyles(): string {
  return `
    /* CSS Reset */
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    /* Base Typography */
    html {
      font-size: 16px;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    body {
      font-family: ${TYPOGRAPHY.fontFamily.sans};
      font-size: ${TYPOGRAPHY.fontSize.base};
      line-height: ${TYPOGRAPHY.lineHeight.normal};
      color: ${TEXT.primary};
      background-color: ${SURFACES.background};
    }

    /* Headings */
    h1, h2, h3, h4, h5, h6 {
      font-family: ${TYPOGRAPHY.fontFamily.heading};
      font-weight: ${TYPOGRAPHY.fontWeight.semibold};
      line-height: ${TYPOGRAPHY.lineHeight.tight};
      color: ${TEXT.primary};
    }

    h1 { font-size: ${TYPOGRAPHY.fontSize['4xl']}; }
    h2 { font-size: ${TYPOGRAPHY.fontSize['2xl']}; }
    h3 { font-size: ${TYPOGRAPHY.fontSize.xl}; }
    h4 { font-size: ${TYPOGRAPHY.fontSize.lg}; }
    h5 { font-size: ${TYPOGRAPHY.fontSize.md}; }
    h6 { font-size: ${TYPOGRAPHY.fontSize.base}; }

    /* Links */
    a {
      color: ${TEXT.link};
      text-decoration: none;
      transition: ${TRANSITIONS.colors};
    }

    a:hover {
      color: ${TEXT.linkHover};
      text-decoration: underline;
    }

    /* Code */
    code, pre {
      font-family: ${TYPOGRAPHY.fontFamily.mono};
      font-size: ${TYPOGRAPHY.fontSize.sm};
    }

    code {
      background-color: ${SURFACES.muted};
      padding: ${SPACING[1]} ${SPACING[2]};
      border-radius: ${BORDERS.radius.sm};
    }

    pre {
      background-color: ${COLORS.neutral[900]};
      color: ${COLORS.neutral[100]};
      padding: ${SPACING[4]};
      border-radius: ${BORDERS.radius.lg};
      overflow-x: auto;
    }

    /* Lists */
    ul, ol {
      padding-left: ${SPACING[6]};
    }

    li {
      margin-bottom: ${SPACING[2]};
    }

    /* Tables */
    table {
      width: 100%;
      border-collapse: collapse;
    }

    th, td {
      padding: ${SPACING[3]} ${SPACING[4]};
      text-align: left;
      border-bottom: ${BORDERS.width.thin} solid ${BORDERS.color.default};
    }

    th {
      font-weight: ${TYPOGRAPHY.fontWeight.semibold};
      background-color: ${SURFACES.muted};
    }

    /* Images */
    img {
      max-width: 100%;
      height: auto;
    }
  `;
}

// =============================================================================
// COMPONENT STYLES
// =============================================================================

/**
 * Generate reusable component CSS classes
 */
export function getComponentStyles(): string {
  return `
    /* Cards */
    .card {
      background: ${SURFACES.elevated};
      border: ${BORDERS.width.thin} solid ${BORDERS.color.default};
      border-radius: ${BORDERS.radius.xl};
      padding: ${SPACING[6]};
      box-shadow: ${SHADOWS.sm};
      transition: ${TRANSITIONS.default};
    }

    .card:hover {
      box-shadow: ${SHADOWS.md};
      transform: translateY(-2px);
    }

    .card-header {
      margin-bottom: ${SPACING[4]};
      padding-bottom: ${SPACING[4]};
      border-bottom: ${BORDERS.width.thin} solid ${BORDERS.color.subtle};
    }

    /* Badges */
    .badge {
      display: inline-flex;
      align-items: center;
      padding: ${SPACING[1]} ${SPACING[3]};
      font-size: ${TYPOGRAPHY.fontSize.xs};
      font-weight: ${TYPOGRAPHY.fontWeight.semibold};
      text-transform: uppercase;
      letter-spacing: ${TYPOGRAPHY.letterSpacing.wide};
      border-radius: ${BORDERS.radius.full};
    }

    .badge-primary {
      background: ${COLORS.primary[100]};
      color: ${COLORS.primary[700]};
    }

    .badge-success {
      background: ${COLORS.success[100]};
      color: ${COLORS.success[700]};
    }

    .badge-warning {
      background: ${COLORS.warning[100]};
      color: ${COLORS.warning[700]};
    }

    .badge-error {
      background: ${COLORS.error[100]};
      color: ${COLORS.error[700]};
    }

    /* Sections */
    .section {
      margin-bottom: ${SPACING[8]};
    }

    .section-title {
      font-size: ${TYPOGRAPHY.fontSize.lg};
      font-weight: ${TYPOGRAPHY.fontWeight.semibold};
      margin-bottom: ${SPACING[4]};
      padding-bottom: ${SPACING[2]};
      border-bottom: ${BORDERS.width.medium} solid ${COLORS.primary[500]};
    }

    /* Grids */
    .grid {
      display: grid;
      gap: ${SPACING[6]};
    }

    .grid-2 { grid-template-columns: repeat(2, 1fr); }
    .grid-3 { grid-template-columns: repeat(3, 1fr); }
    .grid-4 { grid-template-columns: repeat(4, 1fr); }

    @media (max-width: 768px) {
      .grid-2, .grid-3, .grid-4 {
        grid-template-columns: 1fr;
      }
    }

    /* Flex utilities */
    .flex { display: flex; }
    .flex-col { flex-direction: column; }
    .items-center { align-items: center; }
    .justify-between { justify-content: space-between; }
    .gap-2 { gap: ${SPACING[2]}; }
    .gap-4 { gap: ${SPACING[4]}; }
    .gap-6 { gap: ${SPACING[6]}; }

    /* Text utilities */
    .text-primary { color: ${TEXT.primary}; }
    .text-secondary { color: ${TEXT.secondary}; }
    .text-muted { color: ${TEXT.muted}; }
    .text-sm { font-size: ${TYPOGRAPHY.fontSize.sm}; }
    .text-lg { font-size: ${TYPOGRAPHY.fontSize.lg}; }
    .font-medium { font-weight: ${TYPOGRAPHY.fontWeight.medium}; }
    .font-semibold { font-weight: ${TYPOGRAPHY.fontWeight.semibold}; }
    .font-bold { font-weight: ${TYPOGRAPHY.fontWeight.bold}; }

    /* Spacing utilities */
    .mt-2 { margin-top: ${SPACING[2]}; }
    .mt-4 { margin-top: ${SPACING[4]}; }
    .mt-6 { margin-top: ${SPACING[6]}; }
    .mb-2 { margin-bottom: ${SPACING[2]}; }
    .mb-4 { margin-bottom: ${SPACING[4]}; }
    .mb-6 { margin-bottom: ${SPACING[6]}; }
    .p-4 { padding: ${SPACING[4]}; }
    .p-6 { padding: ${SPACING[6]}; }

    /* Highlight boxes */
    .highlight {
      padding: ${SPACING[4]};
      border-radius: ${BORDERS.radius.lg};
      border-left: ${BORDERS.width.thick} solid;
    }

    .highlight-info {
      background: ${COLORS.info[50]};
      border-color: ${COLORS.info[500]};
    }

    .highlight-success {
      background: ${COLORS.success[50]};
      border-color: ${COLORS.success[500]};
    }

    .highlight-warning {
      background: ${COLORS.warning[50]};
      border-color: ${COLORS.warning[500]};
    }

    .highlight-error {
      background: ${COLORS.error[50]};
      border-color: ${COLORS.error[500]};
    }

    /* Quotes */
    .quote {
      padding: ${SPACING[4]} ${SPACING[6]};
      background: ${SURFACES.muted};
      border-left: ${BORDERS.width.thick} solid ${COLORS.primary[500]};
      font-style: italic;
      color: ${TEXT.secondary};
      border-radius: 0 ${BORDERS.radius.lg} ${BORDERS.radius.lg} 0;
    }

    .quote-author {
      margin-top: ${SPACING[2]};
      font-style: normal;
      font-weight: ${TYPOGRAPHY.fontWeight.medium};
      color: ${TEXT.primary};
    }

    /* Lists with icons */
    .list-check li::marker {
      content: "✓ ";
      color: ${COLORS.success[500]};
    }

    .list-arrow li::marker {
      content: "→ ";
      color: ${COLORS.primary[500]};
    }

    /* Dividers */
    .divider {
      height: ${BORDERS.width.thin};
      background: ${BORDERS.color.default};
      margin: ${SPACING[6]} 0;
    }
  `;
}

// =============================================================================
// REPORT-SPECIFIC STYLES
// =============================================================================

/**
 * Generate CSS for a specific report theme
 */
export function getReportThemeStyles(theme: ReportThemeKey): string {
  const themeConfig = REPORT_THEMES[theme];
  
  return `
    /* Report Theme: ${theme} */
    .report-container {
      --report-primary: ${themeConfig.primary};
      --report-accent: ${themeConfig.accent};
      --report-badge-bg: ${themeConfig.badge.bg};
      --report-badge-text: ${themeConfig.badge.text};
    }

    .report-header {
      background: linear-gradient(135deg, var(--report-primary), var(--report-accent));
      color: ${SURFACES.pure};
      padding: ${SPACING[8]};
      border-radius: ${BORDERS.radius.xl};
      margin-bottom: ${SPACING[8]};
    }

    .report-badge {
      background: var(--report-badge-bg);
      color: var(--report-badge-text);
    }

    .report-section-title {
      border-color: var(--report-primary);
    }

    .report-highlight {
      background: ${themeConfig.badge.bg};
      border-color: var(--report-primary);
    }

    .report-cta {
      background: var(--report-primary);
      color: ${SURFACES.pure};
      padding: ${SPACING[3]} ${SPACING[6]};
      border-radius: ${BORDERS.radius.lg};
      font-weight: ${TYPOGRAPHY.fontWeight.semibold};
      transition: ${TRANSITIONS.default};
    }

    .report-cta:hover {
      opacity: 0.9;
      transform: translateY(-1px);
    }
  `;
}

// =============================================================================
// FULL STYLESHEET BUILDER
// =============================================================================

export interface StylesheetOptions {
  includeBase?: boolean;
  includeComponents?: boolean;
  reportTheme?: ReportThemeKey;
  customStyles?: string;
}

/**
 * Build a complete stylesheet with all requested styles
 */
export function buildStylesheet(options: StylesheetOptions = {}): string {
  const {
    includeBase = true,
    includeComponents = true,
    reportTheme,
    customStyles = '',
  } = options;

  let css = '';

  if (includeBase) {
    css += getBaseStyles();
  }

  if (includeComponents) {
    css += getComponentStyles();
  }

  if (reportTheme) {
    css += getReportThemeStyles(reportTheme);
  }

  if (customStyles) {
    css += customStyles;
  }

  return css;
}

/**
 * Build a complete <style> tag with all requested styles
 */
export function buildStyleTag(options: StylesheetOptions = {}): string {
  return `<style>\n${buildStylesheet(options)}\n</style>`;
}

// =============================================================================
// HTML WRAPPER
// =============================================================================

export interface HTMLWrapperOptions {
  title?: string;
  reportTheme?: ReportThemeKey;
  customStyles?: string;
  bodyClass?: string;
}

/**
 * Wrap content in a complete HTML document with design tokens
 */
export function wrapInHTML(content: string, options: HTMLWrapperOptions = {}): string {
  const {
    title = 'Report',
    reportTheme,
    customStyles = '',
    bodyClass = '',
  } = options;

  const styleTag = buildStyleTag({
    includeBase: true,
    includeComponents: true,
    reportTheme,
    customStyles,
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  ${styleTag}
</head>
<body class="${bodyClass}">
  ${content}
</body>
</html>`;
}

// =============================================================================
// UTILITIES
// =============================================================================

/**
 * Escape HTML special characters
 */
export function escapeHtml(text: string | any): string {
  // ✅ Guard against non-string inputs - converts objects, arrays, numbers to strings
  if (text === null || text === undefined) return '';
  if (typeof text !== 'string') {
    // Handle objects/arrays by converting to string representation
    text = typeof text === 'object' ? JSON.stringify(text) : String(text);
  }
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Get a color value from the tokens by path
 * @example getColor('primary.500') => '#6172F3'
 */
export function getColor(path: string): string {
  const [scale, shade] = path.split('.');
  const colorScale = COLORS[scale as keyof typeof COLORS];
  if (colorScale && shade) {
    return (colorScale as Record<string, string>)[shade] || path;
  }
  return path;
}

/**
 * Get spacing value by key
 * @example getSpacing(4) => '16px'
 */
export function getSpacing(key: keyof typeof SPACING): string {
  return SPACING[key];
}

/**
 * Convert markdown-style text to HTML
 * Handles: **bold**, *italic*, `code`, [links](url), ### headers, - lists
 */
export function parseInlineMarkdown(text: string | any): string {
  // ✅ Guard against non-string inputs
  if (text === null || text === undefined) return '';
  if (typeof text !== 'string') {
    text = typeof text === 'object' ? JSON.stringify(text) : String(text);
  }
  
  let result = text;
  
  // ✅ Headers: ### text -> <h3>text</h3>
  result = result.replace(/^### (.+)$/gm, '<h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-top: 20px; margin-bottom: 10px;">$1</h3>');
  result = result.replace(/^## (.+)$/gm, '<h2 style="font-size: 20px; font-weight: 600; color: #0f1013; margin-top: 24px; margin-bottom: 12px;">$1</h2>');
  result = result.replace(/^# (.+)$/gm, '<h1 style="font-size: 24px; font-weight: 600; color: #0f1013; margin-top: 28px; margin-bottom: 14px;">$1</h1>');
  
  // ✅ List items: - text -> <li>text</li>
  result = result.replace(/^- (.+)$/gm, '<li style="margin-bottom: 6px; color: #636466;">$1</li>');
  
  // Wrap consecutive <li> items in <ul>
  result = result.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match: string) => {
    return `<ul style="margin: 12px 0; padding-left: 24px; list-style-type: disc;">${match}</ul>`;
  });
  
  // Bold: **text** -> <strong>text</strong>
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong style="color: #0f1013; font-weight: 600;">$1</strong>');
  
  // Italic: *text* -> <em>text</em> (but not **text**)
  result = result.replace(/(?<!\*)\*(?!\*)(.+?)\*(?!\*)/g, '<em>$1</em>');
  
  // Code: `text` -> <code>text</code>
  result = result.replace(/`(.+?)`/g, '<code style="background: #f5f5f5; padding: 2px 6px; border-radius: 4px; font-size: 13px;">$1</code>');
  
  // Links: [text](url) -> <a>text</a>
  result = result.replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color: #6172f3;">$1</a>');
  
  return result;
}
