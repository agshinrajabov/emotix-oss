import { baseLayout, heading, paragraph, button, infoBox, spacer } from '../components';

export function verificationTemplate(verificationUrl: string): string {
  const content = `
    ${heading('Verify your email')}
    ${spacer(10)}
    ${paragraph('One quick step and you\'re in. Click below to verify your account.', { muted: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Verify Email', verificationUrl)}</td></tr>
    </table>
    ${spacer(28)}
    ${infoBox('This link expires in <strong>24 hours</strong>. If you didn\'t sign up for Emotix, you can safely ignore this email.')}
  `;

  return baseLayout({
    title: 'Verify your email — Emotix',
    preheader: 'Verify your Emotix account to get started',
    content,
  });
}
