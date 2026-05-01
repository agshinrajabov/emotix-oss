import { EMAIL_TOKENS as T } from '../tokens';
import { baseLayout, heading, paragraph, button, spacer, divider, escapeHtml } from '../components';

interface MarketAlertEmailData {
  alertType: string;
  severity: string;
  title: string;
  description: string;
  projectName: string;
  reportId?: string;
  overallScore?: number;
  overallLabel?: string;
}

const SEVERITY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  critical: { bg: T.errorBg, text: T.errorText, border: T.error },
  high: { bg: T.warningBg, text: T.warningText, border: T.warning },
  medium: { bg: T.infoBg, text: T.infoText, border: T.info },
  low: { bg: '#f5f5f4', text: T.stone, border: T.whisper },
};

const ALERT_TYPE_LABELS: Record<string, string> = {
  new_competitor: 'New Competitor',
  discussion_spike: 'Discussion Spike',
  pricing_change: 'Pricing Change',
  funding: 'Funding Signal',
  score_change: 'Score Change',
  new_launch: 'New Launch',
};

export function marketAlertTemplate(data: MarketAlertEmailData): string {
  const sev = SEVERITY_COLORS[data.severity] || SEVERITY_COLORS.medium;
  const typeLabel = ALERT_TYPE_LABELS[data.alertType] || data.alertType;

  const severityBadge = `
    <span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;background:${sev.bg};color:${sev.text};border:1px solid ${sev.border};">
      ${escapeHtml(data.severity)}
    </span>
  `;

  const typeBadge = `
    <span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;background:${T.accentBg};color:${T.accent};margin-left:6px;">
      ${escapeHtml(typeLabel)}
    </span>
  `;

  const alertBox = `
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td style="padding:20px 22px;background:${sev.bg};border-left:3px solid ${sev.border};border-radius:${T.borderRadiusXs};">
          <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
            <tr>
              <td style="padding-bottom:10px;">
                ${severityBadge}${typeBadge}
              </td>
            </tr>
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:16px;font-weight:600;color:${T.ink};font-family:${T.fontFamily};line-height:1.4;">
                  ${escapeHtml(data.title)}
                </p>
                <p style="margin:0;font-size:14px;line-height:22px;color:${T.stone};font-family:${T.fontFamily};">
                  ${escapeHtml(data.description)}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;

  const scoreSection = data.overallScore != null ? `
    ${spacer(16)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td style="padding:14px 18px;background:${T.paper};border:1px solid ${T.whisper};border-radius:${T.borderRadiusXs};">
          <p style="margin:0;font-size:13px;color:${T.stone};font-family:${T.fontFamily};">
            Current Validation Score: <strong style="color:${T.ink};font-size:18px;">${data.overallScore}/10</strong>
            <span style="margin-left:8px;color:${T.stone};">(${escapeHtml(data.overallLabel || '')})</span>
          </p>
        </td>
      </tr>
    </table>
  ` : '';

  const content = `
    ${heading('Market Alert')}
    ${spacer(6)}
    ${paragraph(`Project: ${escapeHtml(data.projectName)}`, { muted: true, small: true })}
    ${spacer(20)}
    ${alertBox}
    ${scoreSection}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('View Report', `${process.env.FRONTEND_URL}/dashboard`)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: `Market Alert — ${data.projectName}`,
    preheader: `${data.severity.toUpperCase()}: ${data.title}`,
    content,
  });
}
