import { EMAIL_TOKENS as T } from '../tokens';
import { baseLayout, heading, paragraph, button, card, spacer, divider, escapeHtml } from '../components';

interface BackgroundAgentData {
  agentName: string;
  agentType: string;
  summary: string;
  insights: string[];
  tasksCreated: number;
  workspaceName?: string;
}

export function backgroundAgentTemplate(data: BackgroundAgentData): string {
  // Summary box with accent left border
  const summaryBox = `
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td style="padding:20px 22px;background:${T.accentBg};border-left:3px solid ${T.accent};border-radius:${T.borderRadiusXs};">
          <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:${T.accent};font-family:${T.fontFamily};text-transform:uppercase;letter-spacing:0.05em;">Summary</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:${T.ink};font-family:${T.fontFamily};">${escapeHtml(data.summary)}</p>
        </td>
      </tr>
    </table>
  `;

  // Insights
  const insightsHtml = data.insights.length > 0
    ? `
      ${spacer(24)}
      ${divider()}
      ${spacer(20)}
      ${heading('Key insights', 2)}
      ${spacer(14)}
      ${data.insights.map(insight => `
        <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="margin-bottom:8px;">
          <tr>
            <td style="padding:14px 18px;background:${T.paper};border:1px solid ${T.whisper};border-radius:${T.borderRadiusXs};">
              <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
                <tr>
                  <td style="width:8px;vertical-align:top;padding-top:5px;padding-right:12px;">
                    <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${T.accent};"></span>
                  </td>
                  <td style="font-size:14px;line-height:22px;color:${T.stone};font-family:${T.fontFamily};">
                    ${escapeHtml(insight)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      `).join('')}
    `
    : '';

  const content = `
    ${heading(escapeHtml(data.agentName))}
    ${data.workspaceName ? `${spacer(6)}${paragraph(escapeHtml(data.workspaceName), { muted: true, small: true })}` : ''}
    ${spacer(24)}
    ${summaryBox}
    ${insightsHtml}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('View Dashboard', `${process.env.FRONTEND_URL}/dashboard`)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: `${data.agentName} — Emotix`,
    preheader: `${data.agentName} has new insights for you`,
    content,
  });
}
