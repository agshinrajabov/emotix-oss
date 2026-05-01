import { baseLayout, heading, paragraph, infoBox, spacer } from '../components';

export function accountLockedTemplate(name: string, minutes: number): string {
  const content = `
    ${heading('Account temporarily locked')}
    ${spacer(10)}
    ${paragraph(`Hi ${name}, your account has been temporarily locked due to multiple failed login attempts.`, { muted: true })}
    ${spacer(20)}
    ${infoBox(`Your account will automatically unlock in <strong>${minutes} minutes</strong>. Please wait and try again.`, 'warning')}
    ${spacer(20)}
    ${paragraph('If this wasn\'t you, we recommend resetting your password once the lock expires. Contact <a href="mailto:agshin@emotix.co" style="color:#6172f3;text-decoration:none;font-weight:500;">agshin@emotix.co</a> if you need help.', { small: true, muted: true })}
  `;

  return baseLayout({
    title: 'Account locked — Emotix',
    preheader: 'Your Emotix account has been temporarily locked',
    content,
  });
}
