import { baseLayout, heading, paragraph, button, spacer } from '../components';

interface StartupRejectedData {
  founderName: string;
  startupName: string;
}

export function startupRejectedTemplate(data: StartupRejectedData): string {
  const { founderName, startupName } = data;

  const content = `
    ${heading('Thanks for applying')}
    ${spacer(10)}
    ${paragraph(`Hi ${founderName}, thank you for your interest in the Emotix Startup Program. After reviewing your application for <strong>${startupName}</strong>, we're not able to offer a place at this time.`, { muted: true })}
    ${spacer(16)}
    ${paragraph("This doesn't mean the door is closed. We'd love to connect again as your startup grows and evolves.", { muted: true })}
    ${spacer(16)}
    ${paragraph("In the meantime, you're welcome to explore Emotix on our standard plan.", { muted: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Explore Emotix', `${process.env.FRONTEND_URL}`, { secondary: true })}</td></tr>
    </table>
  `;

  return baseLayout({
    title: 'Your Emotix Startup Program application',
    preheader: `Thank you for applying, ${founderName}. A note about your Emotix Startup Program application.`,
    content,
  });
}
