import { baseLayout, heading, paragraph, button, spacer, card, checkItem } from '../components';

export function welcomeTemplate(name: string): string {
  const content = `
    ${heading(`Welcome, ${name}`)}
    ${spacer(10)}
    ${paragraph('Your account is verified and ready. Here\'s what you can do next:', { muted: true })}
    ${spacer(24)}
    ${card(`
      ${checkItem('Describe your startup idea in plain language')}
      ${checkItem('Get AI-powered market research in minutes')}
      ${checkItem('Receive a comprehensive product brief')}
    `)}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Go to Dashboard', `${process.env.FRONTEND_URL}/dashboard`)}</td></tr>
    </table>
    ${spacer(12)}
    ${paragraph('Join 200+ founders already building with Emotix.', { muted: true, small: true, center: true })}
  `;

  return baseLayout({
    title: 'Welcome to Emotix',
    preheader: `Welcome aboard, ${name}! Your Emotix account is ready.`,
    content,
  });
}
