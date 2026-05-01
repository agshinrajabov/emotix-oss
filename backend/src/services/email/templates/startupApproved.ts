import { baseLayout, heading, paragraph, button, spacer, accentBadge, checkItem } from '../components';
import { EMAIL_TOKENS as T } from '../tokens';

interface StartupApprovedData {
  founderName: string;
  startupName: string;
  magicLink: string;
}

export function startupApprovedTemplate(data: StartupApprovedData): string {
  const { founderName, startupName, magicLink } = data;

  const content = `
    ${heading("You're in")}
    ${spacer(10)}
    ${paragraph(`Congratulations, ${founderName}! Your application for <strong>${startupName}</strong> has been approved.`, { muted: true })}
    ${spacer(24)}

    <!-- Credits callout -->
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td align="center" style="padding:24px;background:${T.accentBg};border:1px solid ${T.accentDim};border-radius:${T.borderRadiusSm};">
          <span style="display:block;font-size:32px;font-weight:700;color:${T.accent};font-family:${T.fontFamily};line-height:1;letter-spacing:-0.03em;">300</span>
          <span style="display:block;padding-top:6px;font-size:13px;font-weight:500;color:${T.accentText};font-family:${T.fontFamily};">free credits added to your account</span>
        </td>
      </tr>
    </table>

    ${spacer(24)}
    ${heading('Get started', 2)}
    ${spacer(12)}
    ${checkItem('Describe your startup idea')}
    ${spacer(6)}
    ${checkItem('Get AI-powered market research')}
    ${spacer(6)}
    ${checkItem('Receive your product brief')}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Start Building', magicLink)}</td></tr>
    </table>
  `;

  return baseLayout({
    title: "You're approved — Emotix for Startups",
    preheader: `Congratulations ${founderName}! Your application for ${startupName} has been approved. 300 credits added.`,
    content,
  });
}
