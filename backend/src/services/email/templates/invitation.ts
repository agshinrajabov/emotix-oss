import { baseLayout, heading, paragraph, button, spacer, card, accentBadge, escapeHtml } from '../components';
import { EMAIL_TOKENS as T } from '../tokens';

interface InvitationEmailParams {
  email: string;
  acceptUrl: string;
  companyName?: string | null;
  personalNote?: string | null;
  credits: number;
  expiresInDays: number;
}

export function invitationTemplate(params: InvitationEmailParams): string {
  const { acceptUrl, companyName, personalNote, credits, expiresInDays } = params;

  const invitedBy = companyName
    ? `You've been invited to join <strong>${escapeHtml(companyName)}</strong> on Emotix.`
    : `You've been invited to join Emotix, the AI-powered research platform for founders.`;

  let noteSection = '';
  if (personalNote) {
    noteSection = `
      ${spacer(20)}
      <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
        <tr>
          <td style="padding:18px 22px;background:${T.paper};border-left:3px solid ${T.accent};border-radius:${T.borderRadiusXs};">
            <p style="margin:0;font-size:14px;line-height:22px;color:${T.stone};font-style:italic;font-family:${T.fontFamily};">&ldquo;${escapeHtml(personalNote)}&rdquo;</p>
          </td>
        </tr>
      </table>
    `;
  }

  const content = `
    ${heading("You're invited")}
    ${spacer(10)}
    ${paragraph(invitedBy, { muted: true })}
    ${noteSection}
    ${spacer(20)}
    ${card(`
      <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
        <tr>
          <td align="center">
            ${accentBadge(`${credits.toLocaleString()} credits included`)}
          </td>
        </tr>
      </table>
    `, { accent: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Accept Invitation', acceptUrl)}</td></tr>
    </table>
    ${spacer(16)}
    ${paragraph(`This invitation expires in ${expiresInDays} days.`, { muted: true, small: true, center: true })}
  `;

  return baseLayout({
    title: "You're invited to Emotix",
    preheader: `You've been invited to Emotix${companyName ? ` by ${companyName}` : ''}. Accept to get started with ${credits} credits.`,
    content,
  });
}
