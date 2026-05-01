import { baseLayout, heading, paragraph, button, spacer, card } from '../components';
import { EMAIL_TOKENS as T } from '../tokens';

export function startupConfirmationTemplate(founderName: string, startupName: string): string {
  const content = `
    ${heading('Application received')}
    ${spacer(10)}
    ${paragraph(`Hi ${founderName}, we've received your application for <strong>${startupName}</strong>.`, { muted: true })}
    ${spacer(24)}
    ${card(`
      <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
        <tr>
          <td style="width:12px;vertical-align:top;padding-top:2px;padding-right:12px;">
            <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${T.accent};"></span>
          </td>
          <td>
            <p style="margin:0 0 4px;font-size:14px;font-weight:600;color:${T.ink};font-family:${T.fontFamily};">What happens next</p>
            <p style="margin:0;font-size:13px;line-height:20px;color:${T.stone};font-family:${T.fontFamily};">We'll review your application within 48 hours and send you a follow-up email with the result.</p>
          </td>
        </tr>
      </table>
    `)}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Open Emotix', `${process.env.FRONTEND_URL}`)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: 'Application received — Emotix for Startups',
    preheader: `Hi ${founderName}, we received your application for ${startupName}. We'll be in touch within 48 hours.`,
    content,
  });
}
