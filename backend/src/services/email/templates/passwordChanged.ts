import { baseLayout, heading, paragraph, infoBox, spacer } from '../components';

export function passwordChangedTemplate(name: string): string {
  const content = `
    ${heading('Password updated')}
    ${spacer(10)}
    ${paragraph(`Hi ${name}, your password was successfully changed. You can now sign in with your new credentials.`, { muted: true })}
    ${spacer(20)}
    ${infoBox('Your password has been updated.', 'success')}
    ${spacer(20)}
    ${paragraph('If you didn\'t make this change, please contact us immediately at <a href="mailto:agshin@emotix.co" style="color:#6172f3;text-decoration:none;font-weight:500;">agshin@emotix.co</a>.', { small: true, muted: true })}
  `;

  return baseLayout({
    title: 'Password changed — Emotix',
    preheader: 'Your Emotix password was changed successfully',
    content,
  });
}
