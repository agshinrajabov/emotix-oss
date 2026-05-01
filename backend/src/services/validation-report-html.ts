/**
 * Validation Report HTML Generator
 *
 * Produces a self-contained, printable HTML document for a validation report.
 * All styles are inlined — no external CSS dependencies.
 *
 * Branch: 052-market-validation-engine
 */

import { ValidationReport, ValidationScores, ValidationRecommendation } from '../models/ValidationReport';
import { EvidenceItem } from '../models/EvidenceItem';

// ── Color helpers ────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

function scoreBg(score: number): string {
  if (score <= 3) return '#fef2f2';
  if (score <= 5) return '#fffbeb';
  if (score <= 7) return '#eff6ff';
  return '#f0fdf4';
}

const SOURCE_LABELS: Record<string, string> = {
  reddit: 'Reddit',
  hackernews: 'Hacker News',
  producthunt: 'Product Hunt',
  g2: 'G2',
  capterra: 'Capterra',
  appstore: 'App Store',
  playstore: 'Play Store',
  crunchbase: 'Crunchbase',
  twitter: 'Twitter/X',
  other: 'Web',
};

const REC_ICONS: Record<string, string> = {
  opportunity: '&#128161;', // light bulb
  warning: '&#9888;&#65039;',
  pivot: '&#8618;&#65039;',
  next_step: '&#128640;',
};

const PRIORITY_COLORS: Record<string, { bg: string; text: string }> = {
  high: { bg: '#fef2f2', text: '#ef4444' },
  medium: { bg: '#fffbeb', text: '#f59e0b' },
  low: { bg: '#f3f4f6', text: '#9ca3af' },
};

const REC_BORDER_COLORS: Record<string, string> = {
  opportunity: '#22c55e',
  warning: '#f59e0b',
  pivot: '#3b82f6',
  next_step: '#6366f1',
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

// ── Dimension table rows ─────────────────────────────────────────────────────

function dimensionRows(scores: ValidationScores): string {
  const dims = [
    { label: 'Demand Strength', data: scores.demandStrength },
    { label: 'Competition Density', data: scores.competitionDensity },
    { label: 'Willingness to Pay', data: scores.willingnessToPay },
    { label: 'Market Timing', data: scores.marketTiming },
    { label: 'Accessibility', data: scores.accessibility },
  ];

  return dims
    .map(
      ({ label, data: dim }) => `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e5e7eb; font-weight: 500; color: #374151;">${escapeHtml(label)}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e5e7eb; text-align: center;">
          <span style="display: inline-block; min-width: 32px; padding: 2px 10px; border-radius: 6px; font-weight: 700; font-size: 16px; color: ${scoreColor(dim.score)}; background: ${scoreBg(dim.score)};">
            ${dim.score}
          </span>
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e5e7eb; text-align: center;">
          <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; color: ${scoreColor(dim.score)}; background: ${scoreBg(dim.score)};">
            ${escapeHtml(dim.label)}
          </span>
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #6b7280; line-height: 1.5;">
          ${escapeHtml(dim.justification)}
        </td>
      </tr>`,
    )
    .join('');
}

// ── Recommendations ──────────────────────────────────────────────────────────

function recommendationHtml(recs: ValidationRecommendation[]): string {
  const sorted = [...recs].sort((a, b) => {
    const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
    return (order[a.priority] ?? 1) - (order[b.priority] ?? 1);
  });

  return sorted
    .slice(0, 5)
    .map((rec) => {
      const icon = REC_ICONS[rec.type] || '&#128204;';
      const priority = PRIORITY_COLORS[rec.priority] || PRIORITY_COLORS.medium;
      const borderColor = REC_BORDER_COLORS[rec.type] || '#e5e7eb';

      return `
      <div style="border: 1px solid #e5e7eb; border-left: 4px solid ${borderColor}; border-radius: 8px; padding: 14px 16px; margin-bottom: 10px; break-inside: avoid;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
          <span style="font-size: 16px;">${icon}</span>
          <span style="font-size: 14px; font-weight: 600; color: #111827; flex: 1;">${escapeHtml(rec.title)}</span>
          <span style="font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 4px; background: ${priority.bg}; color: ${priority.text}; text-transform: uppercase;">
            ${escapeHtml(rec.priority)}
          </span>
        </div>
        <div style="font-size: 13px; color: #6b7280; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(rec.body)}</div>
      </div>`;
    })
    .join('');
}

// ── Evidence grouped by source ───────────────────────────────────────────────

function evidenceHtml(items: EvidenceItem[]): string {
  // Group by source category
  const grouped = new Map<string, EvidenceItem[]>();
  for (const item of items) {
    const list = grouped.get(item.sourceCategory) || [];
    list.push(item);
    grouped.set(item.sourceCategory, list);
  }

  // Sort groups by count descending, limit to top 20 total items
  const sortedGroups = Array.from(grouped.entries()).sort((a, b) => b[1].length - a[1].length);
  let remaining = 20;

  const sections = sortedGroups
    .map(([source, items]) => {
      if (remaining <= 0) return '';
      const toShow = items.slice(0, remaining);
      remaining -= toShow.length;
      const sourceLabel = SOURCE_LABELS[source] || source;

      const rows = toShow
        .map(
          (ev) => `
          <tr style="break-inside: avoid;">
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6; vertical-align: top;">
              <a href="${escapeHtml(ev.sourceUrl)}" style="color: #6172f3; text-decoration: none; font-size: 13px; font-weight: 500;">
                ${escapeHtml(ev.sourceTitle)}
              </a>
            </td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6; font-size: 12px; color: #6b7280; font-style: italic; vertical-align: top; line-height: 1.5;">
              &ldquo;${escapeHtml(ev.snippet.length > 200 ? ev.snippet.substring(0, 200) + '...' : ev.snippet)}&rdquo;
            </td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6; text-align: center; vertical-align: top;">
              <span style="font-size: 11px; text-transform: capitalize; color: ${ev.sentiment === 'positive' ? '#22c55e' : ev.sentiment === 'negative' ? '#ef4444' : ev.sentiment === 'mixed' ? '#f59e0b' : '#9ca3af'};">
                ${escapeHtml(ev.sentiment)}
              </span>
            </td>
          </tr>`,
        )
        .join('');

      return `
        <div style="margin-bottom: 16px; break-inside: avoid;">
          <h4 style="font-size: 14px; font-weight: 600; color: #374151; margin: 0 0 8px 0; display: flex; align-items: center; gap: 8px;">
            <span style="display: inline-block; padding: 2px 10px; border-radius: 4px; background: #6172f310; color: #6172f3; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;">${escapeHtml(sourceLabel)}</span>
            <span style="font-size: 12px; color: #9ca3af; font-weight: 400;">${items.length} item${items.length !== 1 ? 's' : ''}</span>
          </h4>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <thead>
              <tr>
                <th style="text-align: left; padding: 6px 12px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 600; color: #9ca3af; text-transform: uppercase;">Source</th>
                <th style="text-align: left; padding: 6px 12px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 600; color: #9ca3af; text-transform: uppercase;">Snippet</th>
                <th style="text-align: center; padding: 6px 12px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 600; color: #9ca3af; text-transform: uppercase;">Sentiment</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  return sections;
}

// ── Main generator ───────────────────────────────────────────────────────────

/**
 * Generate a self-contained HTML document for a validation report.
 * Optimized for both screen viewing and print-to-PDF.
 */
export function generateValidationReportHtml(
  report: ValidationReport,
  evidence: EvidenceItem[],
): string {
  const overallScore = report.overallScore ?? 0;
  const color = scoreColor(overallScore);
  const bg = scoreBg(overallScore);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Validation Report — ${escapeHtml(report.ideaDescription.substring(0, 60))}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.6;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .container { max-width: 800px; margin: 0 auto; padding: 40px 32px; }
    .section { margin-bottom: 32px; break-inside: avoid; }
    .section-title {
      font-size: 13px;
      font-weight: 700;
      color: #9ca3af;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 12px;
    }
    @media print {
      .container { padding: 16px; max-width: 100%; }
      .section { break-inside: avoid; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="container">

    <!-- ── Header ── -->
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 32px; padding-bottom: 20px; border-bottom: 2px solid #e5e7eb;">
      <div>
        <div style="font-size: 24px; font-weight: 700; color: #6172f3; letter-spacing: -0.01em;">Emotix</div>
        <div style="font-size: 12px; color: #9ca3af; margin-top: 2px;">Market Validation Report</div>
      </div>
      <div style="text-align: right; font-size: 12px; color: #9ca3af;">
        Generated ${escapeHtml(formatDate(report.createdAt))}
      </div>
    </div>

    <!-- ── How to Read This Report ── -->
    <div style="background: #f8f8f8; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px;">
      <h3 style="font-size: 14px; font-weight: 600; margin: 0 0 8px;">How to Read This Report</h3>
      <p style="font-size: 12px; color: #636466; line-height: 1.6; margin: 0;">
        This validation report was generated by Emotix using real-time data from Reddit, Hacker News, G2, Product Hunt,
        App Store, Crunchbase, and other sources. Each score (1&ndash;10) is computed from actual evidence found on the live internet &mdash;
        not AI-generated estimates. Every claim links to its original source for verification.
      </p>
    </div>

    <!-- ── Idea Description ── -->
    <div class="section">
      <div class="section-title">Idea</div>
      <div style="font-size: 16px; color: #374151; line-height: 1.6;">
        ${escapeHtml(report.ideaDescription)}
      </div>
    </div>

    <!-- ── Overall Score ── -->
    <div class="section" style="display: flex; align-items: center; gap: 24px; padding: 24px 28px; border-radius: 16px; background: ${bg}; border: 2px solid ${color}30;">
      <div style="width: 96px; height: 96px; border-radius: 50%; background: ${color}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 12px ${color}33;">
        <div style="width: 80px; height: 80px; border-radius: 50%; background: #ffffff; display: flex; align-items: center; justify-content: center;">
          <span style="font-size: 40px; font-weight: 800; color: ${color}; line-height: 1; font-variant-numeric: tabular-nums;">${overallScore}</span>
        </div>
      </div>
      <div>
        <div style="font-size: 11px; color: #9ca3af; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 2px;">
          Validation Score
        </div>
        <div style="font-size: 24px; font-weight: 700; color: ${color};">
          ${escapeHtml(report.overallLabel || '')}
        </div>
        ${report.evidenceStats ? `
        <div style="font-size: 12px; color: #9ca3af; margin-top: 6px;">
          Based on <strong style="color: #374151;">${report.evidenceStats.totalResults}</strong> evidence items from <strong style="color: #374151;">${report.evidenceStats.sourcesWithResults}</strong> sources
        </div>` : ''}
      </div>
    </div>

    <!-- ── Dimension Breakdown ── -->
    ${report.scores ? `
    <div class="section">
      <div class="section-title">Score Breakdown</div>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            <th style="text-align: left; padding: 8px 14px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase;">Dimension</th>
            <th style="text-align: center; padding: 8px 14px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase;">Score</th>
            <th style="text-align: center; padding: 8px 14px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase;">Rating</th>
            <th style="text-align: left; padding: 8px 14px; border-bottom: 2px solid #e5e7eb; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase;">Justification</th>
          </tr>
        </thead>
        <tbody>
          ${dimensionRows(report.scores)}
        </tbody>
      </table>
    </div>` : ''}

    <!-- ── Recommendations ── -->
    ${report.recommendations && report.recommendations.length > 0 ? `
    <div class="section">
      <div class="section-title">Top Recommendations</div>
      ${recommendationHtml(report.recommendations)}
    </div>` : ''}

    <!-- ── Evidence ── -->
    ${evidence.length > 0 ? `
    <div class="section">
      <div class="section-title">Evidence (Top 20)</div>
      ${evidenceHtml(evidence)}
    </div>` : ''}

    <!-- ── Methodology ── -->
    <div style="border-top: 1px solid #e7e5e4; padding-top: 16px; margin-top: 24px;">
      <h3 style="font-size: 14px; font-weight: 600; margin: 0 0 12px;">Scoring Methodology</h3>
      <table style="width: 100%; font-size: 12px; border-collapse: collapse;">
        <tr>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; font-weight: 500;">Demand Strength (25%)</td>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; color: #636466;">Real user complaints, forum discussions, and review volume weighted by recency</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; font-weight: 500;">Competition Density (20%)</td>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; color: #636466;">Number of direct competitors, funding levels, and review ratings</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; font-weight: 500;">Willingness to Pay (25%)</td>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; color: #636466;">Competitor pricing data, positive review sentiment, and market spending patterns</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; font-weight: 500;">Market Timing (15%)</td>
          <td style="padding: 6px 0; border-bottom: 1px solid #f0f0f0; color: #636466;">Recent product launches, funding rounds, and trend activity</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-weight: 500;">Market Accessibility (15%)</td>
          <td style="padding: 6px 0; color: #636466;">Entry barriers including regulatory requirements, capital needs, and incumbent strength</td>
        </tr>
      </table>
    </div>

    <!-- ── Footer ── -->
    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; display: flex; align-items: center; justify-content: space-between;">
      <div style="font-size: 12px; color: #9ca3af;">
        Generated by <strong style="color: #6172f3;">Emotix</strong> &mdash; <a href="https://emotix.co" style="color: #6172f3; text-decoration: none;">emotix.co</a>
      </div>
      <div style="font-size: 11px; color: #d1d5db;">
        ${escapeHtml(formatDate(report.createdAt))}${report.executionTimeMs ? ` &middot; ${Math.round(report.executionTimeMs / 1000)}s` : ''}
      </div>
    </div>

  </div>
</body>
</html>`;
}

// ── Comparison HTML generator ────────────────────────────────────────────────

/**
 * Generate a self-contained HTML document for a side-by-side idea comparison.
 * Optimized for both screen viewing and print-to-PDF.
 */
export function generateComparisonHtml(
  comparison: { name: string; recommendation: string | null; createdAt: Date },
  reports: Array<{
    projectName: string;
    overallScore: number | null;
    overallLabel: string | null;
    scores: any;
    evidenceCount: number;
  }>,
): string {
  const dimKeys = [
    { key: 'demandStrength', label: 'Demand Strength' },
    { key: 'competitionDensity', label: 'Competition Density' },
    { key: 'willingnessToPay', label: 'Willingness to Pay' },
    { key: 'marketTiming', label: 'Market Timing' },
    { key: 'accessibility', label: 'Accessibility' },
  ];

  // Determine winner
  const bestScore = Math.max(...reports.map((r) => r.overallScore ?? 0));

  const ideaColumns = reports
    .map((r) => {
      const score = r.overallScore ?? 0;
      const color = scoreColor(score);
      const bg = scoreBg(score);
      const isWinner = score === bestScore && reports.filter((x) => (x.overallScore ?? 0) === bestScore).length === 1;

      const dimRows = dimKeys
        .map(({ key, label }) => {
          const dimScore = r.scores?.[key]?.score ?? 0;
          const dimLabel = r.scores?.[key]?.label ?? '';
          return `
            <tr>
              <td style="padding: 5px 8px; border-bottom: 1px solid #f0f0f0; font-size: 12px; color: #374151;">${escapeHtml(label)}</td>
              <td style="padding: 5px 8px; border-bottom: 1px solid #f0f0f0; text-align: center;">
                <span style="font-weight: 700; font-size: 14px; color: ${scoreColor(dimScore)};">${dimScore}</span>
              </td>
              <td style="padding: 5px 8px; border-bottom: 1px solid #f0f0f0; text-align: center;">
                <span style="font-size: 10px; padding: 1px 6px; border-radius: 3px; background: ${scoreBg(dimScore)}; color: ${scoreColor(dimScore)}; font-weight: 600;">${escapeHtml(dimLabel)}</span>
              </td>
            </tr>`;
        })
        .join('');

      return `
        <td style="width: ${Math.floor(100 / reports.length)}%; vertical-align: top; padding: 0 8px;">
          <div style="border: 2px solid ${isWinner ? color : '#e5e7eb'}; border-radius: 12px; padding: 20px; text-align: center; ${isWinner ? `background: ${bg};` : ''}">
            ${isWinner ? '<div style="font-size: 10px; font-weight: 700; color: ' + color + '; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">Winner</div>' : ''}
            <div style="font-size: 14px; font-weight: 600; color: #111827; margin-bottom: 12px;">${escapeHtml(r.projectName)}</div>
            <div style="width: 72px; height: 72px; border-radius: 50%; background: ${color}; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 8px;">
              <div style="width: 60px; height: 60px; border-radius: 50%; background: #ffffff; display: flex; align-items: center; justify-content: center;">
                <span style="font-size: 28px; font-weight: 800; color: ${color};">${score}</span>
              </div>
            </div>
            <div style="font-size: 14px; font-weight: 600; color: ${color}; margin-bottom: 4px;">${escapeHtml(r.overallLabel || '')}</div>
            <div style="font-size: 11px; color: #9ca3af; margin-bottom: 16px;">${r.evidenceCount} evidence items</div>
            <table style="width: 100%; border-collapse: collapse;">
              ${dimRows}
            </table>
          </div>
        </td>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Idea Comparison — ${escapeHtml(comparison.name)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.6;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .container { max-width: 900px; margin: 0 auto; padding: 40px 32px; }
    @media print {
      .container { padding: 16px; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="container">

    <!-- ── Header ── -->
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 32px; padding-bottom: 20px; border-bottom: 2px solid #e5e7eb;">
      <div>
        <div style="font-size: 24px; font-weight: 700; color: #6172f3; letter-spacing: -0.01em;">Emotix</div>
        <div style="font-size: 12px; color: #9ca3af; margin-top: 2px;">Idea Comparison Report</div>
      </div>
      <div style="text-align: right; font-size: 12px; color: #9ca3af;">
        Generated ${escapeHtml(formatDate(comparison.createdAt))}
      </div>
    </div>

    <!-- ── Title ── -->
    <div style="margin-bottom: 24px;">
      <h1 style="font-size: 20px; font-weight: 700; color: #111827; margin: 0 0 4px;">${escapeHtml(comparison.name)}</h1>
      <div style="font-size: 13px; color: #9ca3af;">Comparing ${reports.length} ideas side by side</div>
    </div>

    <!-- ── Side-by-side columns ── -->
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 28px;">
      <tr>
        ${ideaColumns}
      </tr>
    </table>

    <!-- ── AI Recommendation ── -->
    ${comparison.recommendation ? `
    <div style="padding: 20px 24px; border-radius: 12px; background: #6172f308; border: 1px solid #6172f325; margin-bottom: 28px;">
      <div style="font-size: 11px; font-weight: 700; color: #6172f3; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">AI Recommendation</div>
      <div style="font-size: 14px; color: #111827; line-height: 1.7;">${escapeHtml(comparison.recommendation)}</div>
    </div>` : ''}

    <!-- ── Footer ── -->
    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; display: flex; align-items: center; justify-content: space-between;">
      <div style="font-size: 12px; color: #9ca3af;">
        Generated by <strong style="color: #6172f3;">Emotix</strong> &mdash; <a href="https://emotix.co" style="color: #6172f3; text-decoration: none;">emotix.co</a>
      </div>
      <div style="font-size: 11px; color: #d1d5db;">
        ${escapeHtml(formatDate(comparison.createdAt))}
      </div>
    </div>

  </div>
</body>
</html>`;
}
