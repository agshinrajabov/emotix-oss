import { baseLayout, heading, paragraph, button, infoBox, spacer } from '../components';

export function magicLinkTemplate(magicUrl: string): string {
  const content = `
    ${heading('Sign in to Emotix')}
    ${spacer(10)}
    ${paragraph('Click below to sign in instantly. No password needed.', { muted: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Sign In', magicUrl)}</td></tr>
    </table>
    ${spacer(28)}
    ${infoBox('This link expires in <strong>15 minutes</strong> and can only be used once.')}
  `;

  return baseLayout({
    title: 'Sign in — Emotix',
    preheader: 'Your magic sign-in link for Emotix',
    content,
  });
}
