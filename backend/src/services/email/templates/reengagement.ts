import { EMAIL_TOKENS as T } from '../tokens';
import { baseLayout, heading, paragraph, button, card, spacer, divider, checkItem, accentBadge, escapeHtml } from '../components';

interface ReengagementData {
  userName: string;
  daysSinceLastLogin: number;
  projects: Array<{
    name: string;
    lastActivity: string;
    pendingTasks: number;
  }>;
  creditsRemaining: number;
}

export function reengagementTemplate(data: ReengagementData): string {
  const dashboardUrl = `${process.env.FRONTEND_URL}/dashboard`;
  const hasProjects = data.projects.length > 0;

  // Project status cards
  const projectCards = hasProjects
    ? data.projects.slice(0, 3).map(project => `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="margin-bottom:8px;">
        <tr>
          <td style="padding:14px 18px;background:${T.white};border:1px solid ${T.whisper};border-radius:${T.borderRadiusXs};">
            <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
              <tr>
                <td style="font-size:14px;font-weight:600;color:${T.ink};font-family:${T.fontFamily};">
                  ${escapeHtml(project.name)}
                </td>
                ${project.pendingTasks > 0 ? `
                <td align="right">
                  <span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:11px;font-weight:600;color:${T.warningText};background:${T.warningBg};border:1px solid ${T.warningBorder};font-family:${T.fontFamily};">
                    ${project.pendingTasks} pending
                  </span>
                </td>` : ''}
              </tr>
              <tr>
                <td colspan="2" style="padding-top:4px;font-size:12px;color:${T.caption};font-family:${T.fontFamily};">
                  Last activity: ${escapeHtml(project.lastActivity)}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    `).join('')
    : '';

  const projectsSection = hasProjects
    ? `
      ${heading('Your projects', 2)}
      ${spacer(14)}
      ${projectCards}
    `
    : card(`
      <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
        <tr><td align="center" style="padding-bottom:8px;">${heading('Start your first project', 2)}</td></tr>
        <tr><td align="center">${paragraph('Describe your idea and get a comprehensive product brief in minutes.', { muted: true, small: true })}</td></tr>
      </table>
    `);

  const content = `
    ${heading(`Hey ${escapeHtml(data.userName)}, your ideas are waiting`)}
    ${spacer(10)}
    ${paragraph(`It's been ${data.daysSinceLastLogin} days since your last visit. Your AI research assistant is ready when you are.`, { muted: true })}
    ${spacer(24)}
    ${projectsSection}
    ${spacer(20)}

    <!-- Credits badge -->
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td align="center">
          ${accentBadge(`${data.creditsRemaining} credits remaining`)}
        </td>
      </tr>
    </table>

    ${spacer(24)}
    ${divider()}
    ${spacer(20)}

    ${heading("What's new", 2)}
    ${spacer(14)}
    ${checkItem('Enhanced AI research depth and accuracy')}
    ${spacer(6)}
    ${checkItem('Faster report generation')}
    ${spacer(6)}
    ${checkItem('Improved competitor analysis')}

    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Continue Building', dashboardUrl)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: 'We miss you — Emotix',
    preheader: `Hey ${data.userName}, your projects are waiting for you`,
    content,
    footerExtra: `Don't want these emails? <a href="${process.env.FRONTEND_URL}/settings/notifications" style="color:${T.accent};text-decoration:none;font-weight:500;">Manage preferences</a>`,
  });
}
