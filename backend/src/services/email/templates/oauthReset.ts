import { baseLayout, heading, paragraph, button, infoBox, spacer } from '../components';

export function oauthResetTemplate(): string {
  const content = `
    ${heading('You signed up with Google')}
    ${spacer(10)}
    ${paragraph('Your Emotix account uses Google Sign-In, so there\'s no separate password to reset.', { muted: true })}
    ${spacer(20)}
    ${infoBox('To sign in, use the <strong>Continue with Google</strong> button on the login page. If you\'re having trouble with your Google account, visit <a href="https://accounts.google.com" style="color:#1e40af;text-decoration:none;font-weight:500;">accounts.google.com</a> for help.')}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Go to Login', `${process.env.FRONTEND_URL}/login`)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: 'Password reset — Emotix',
    preheader: 'Your Emotix account uses Google Sign-In',
    content,
  });
}
