import { baseLayout, heading, paragraph, button, infoBox, spacer } from '../components';

export function passwordResetTemplate(resetUrl: string): string {
  const content = `
    ${heading('Reset your password')}
    ${spacer(10)}
    ${paragraph('We received a request to reset your password. Click below to choose a new one.', { muted: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Reset Password', resetUrl)}</td></tr>
    </table>
    ${spacer(28)}
    ${infoBox('This link expires in <strong>1 hour</strong>. If you didn\'t request a password reset, you can safely ignore this email.')}
  `;

  return baseLayout({
    title: 'Reset your password — Emotix',
    preheader: 'Reset your Emotix password',
    content,
  });
}
