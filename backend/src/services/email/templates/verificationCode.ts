import { baseLayout, heading, paragraph, spacer } from '../components';
import { EMAIL_TOKENS as T } from '../tokens';

export function verificationCodeTemplate(code: string, userName: string): string {
  const content = `
    ${heading('Your verification code')}
    ${spacer(10)}
    ${paragraph(`Hi ${userName}, enter this code to verify your account:`, { muted: true })}
    ${spacer(28)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr>
        <td align="center">
          <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:${T.accentBg};border:1px solid ${T.accentDim};border-radius:${T.borderRadiusSm};">
            <tr>
              <td style="padding:20px 40px;">
                <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:${T.accent};font-family:${T.fontFamily};line-height:1;">${code}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    ${spacer(28)}
    ${paragraph('This code expires in <strong>10 minutes</strong>.', { muted: true, small: true, center: true })}
    ${spacer(8)}
    ${paragraph("If you didn't create an Emotix account, you can safely ignore this email.", { muted: true, small: true, center: true })}
  `;

  return baseLayout({
    title: 'Your verification code — Emotix',
    preheader: `Your Emotix verification code is ${code}`,
    content,
  });
}
