import { EMAIL_TOKENS as T } from '../tokens';
import { baseLayout, heading, paragraph, button, spacer, divider, statBlock, escapeHtml } from '../components';

interface PulseDigestData {
  userName: string;
  projectName: string;
  projectId: string;
  weekNumber: number;
  healthScore: number;
  healthTrend: 'improving' | 'stable' | 'declining';
  insights: Array<{
    type: 'positive' | 'warning' | 'opportunity' | 'neutral';
    title: string;
    description: string;
  }>;
  suggestedTasks: Array<{
    id: string;
    title: string;
    description: string;
    estimatedCredits: number;
    priority: 'high' | 'medium' | 'low';
  }>;
}

function getScoreColor(score: number): string {
  if (score >= 70) return T.success;
  if (score >= 40) return T.warning;
  return T.error;
}

const TREND_LABELS: Record<string, string> = {
  improving: 'Improving',
  stable: 'Stable',
  declining: 'Needs attention',
};

const INSIGHT_STYLES: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  positive:    { bg: T.successBg,  border: T.successBorder,  text: T.successText,  dot: T.success },
  warning:     { bg: T.warningBg,  border: T.warningBorder,  text: T.warningText,  dot: T.warning },
  opportunity: { bg: T.infoBg,     border: T.infoBorder,     text: T.infoText,     dot: T.info },
  neutral:     { bg: '#f9fafb',    border: '#e5e7eb',        text: '#374151',      dot: T.stone },
};

const PRIORITY_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  high:   { bg: T.errorBg,   border: T.errorBorder,   text: T.errorText },
  medium: { bg: T.warningBg, border: T.warningBorder, text: T.warningText },
  low:    { bg: '#f9fafb',   border: '#e5e7eb',       text: T.stone },
};

export function pulseDigestTemplate(data: PulseDigestData): string {
  const scoreColor = getScoreColor(data.healthScore);
  const pulseUrl = `${process.env.FRONTEND_URL}/office/${data.projectId}?tab=pulse`;

  // Health score hero
  const healthCard = `
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td align="center" style="padding:32px;background:${T.paper};border:1px solid ${T.whisper};border-radius:${T.borderRadiusSm};">
          ${statBlock(`${data.healthScore}`, 'Health Score', scoreColor)}
          <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:12px;">
            <tr>
              <td style="padding:4px 14px;background:${scoreColor}14;border-radius:20px;">
                <span style="font-size:12px;font-weight:500;color:${scoreColor};font-family:${T.fontFamily};">${TREND_LABELS[data.healthTrend]}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;

  // Insights section
  const insightsHtml = data.insights.length > 0
    ? `
      ${heading('Key insights', 2)}
      ${spacer(14)}
      ${data.insights.slice(0, 4).map(insight => {
        const s = INSIGHT_STYLES[insight.type] || INSIGHT_STYLES.neutral;
        return `
        <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="margin-bottom:8px;">
          <tr>
            <td style="padding:14px 18px;background:${s.bg};border:1px solid ${s.border};border-radius:${T.borderRadiusXs};">
              <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
                <tr>
                  <td style="width:8px;vertical-align:top;padding-top:5px;padding-right:12px;">
                    <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${s.dot};"></span>
                  </td>
                  <td>
                    <p style="margin:0 0 2px;font-size:14px;font-weight:600;color:${s.text};font-family:${T.fontFamily};">
                      ${escapeHtml(insight.title)}
                    </p>
                    <p style="margin:0;font-size:13px;line-height:19px;color:${T.stone};font-family:${T.fontFamily};">
                      ${escapeHtml(insight.description)}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>`;
      }).join('')}
      ${spacer(20)}
    `
    : '';

  // Suggested tasks section
  const tasksHtml = data.suggestedTasks.length > 0
    ? `
      ${heading('Suggested actions', 2)}
      ${spacer(14)}
      ${data.suggestedTasks.slice(0, 3).map((task, i) => {
        const ps = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.low;
        return `
        <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="margin-bottom:8px;">
          <tr>
            <td style="padding:16px 18px;background:${T.white};border:1px solid ${T.whisper};border-radius:${T.borderRadiusXs};">
              <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
                <tr>
                  <td style="font-size:14px;font-weight:600;color:${T.ink};font-family:${T.fontFamily};">
                    ${escapeHtml(task.title)}
                  </td>
                  <td align="right" style="width:60px;">
                    <span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:${ps.text};background:${ps.bg};border:1px solid ${ps.border};font-family:${T.fontFamily};">${task.priority}</span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:6px;font-size:13px;line-height:19px;color:${T.stone};font-family:${T.fontFamily};">
                    ${escapeHtml(task.description)}
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:8px;font-size:12px;color:${T.caption};font-family:${T.fontFamily};">
                    Est. ${task.estimatedCredits} credits
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>`;
      }).join('')}
      ${spacer(20)}
    `
    : '';

  const content = `
    ${heading(`Week ${data.weekNumber} Pulse`)}
    ${spacer(10)}
    ${paragraph(`Hi ${escapeHtml(data.userName)}, here's your weekly update for <strong>${escapeHtml(data.projectName)}</strong>.`, { muted: true })}
    ${spacer(24)}
    ${healthCard}
    ${spacer(24)}
    ${divider()}
    ${spacer(24)}
    ${insightsHtml}
    ${tasksHtml}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('View Full Report', pulseUrl)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: `Week ${data.weekNumber} Pulse — ${data.projectName}`,
    preheader: `${data.projectName}: Health ${data.healthScore}/100, ${data.healthTrend}`,
    content,
    footerExtra: 'Pulse reports are generated weekly based on your project activity.',
  });
}
