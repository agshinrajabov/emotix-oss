import { EMAIL_TOKENS as T } from './tokens';

// ═══════════════════════════════════════════════════════════════════════════
// Utility
// ═══════════════════════════════════════════════════════════════════════════

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ═══════════════════════════════════════════════════════════════════════════
// Primitives
// ═══════════════════════════════════════════════════════════════════════════

export function spacer(height: number = 24): string {
  return `<table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation"><tr><td style="height:${height}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

export function divider(): string {
  return `<table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation"><tr><td style="padding:0;"><div style="border-top:1px solid ${T.whisper};"></div></td></tr></table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Typography — matching landing-page tokens.css scale
// ═══════════════════════════════════════════════════════════════════════════

export function heading(text: string, level: 1 | 2 | 3 = 1): string {
  const styles: Record<number, string> = {
    1: `font-size:26px;font-weight:700;line-height:1.15;letter-spacing:-0.03em`,
    2: `font-size:18px;font-weight:600;line-height:1.3;letter-spacing:-0.02em`,
    3: `font-size:15px;font-weight:600;line-height:1.4;letter-spacing:-0.01em`,
  };
  const tag = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
  return `<${tag} style="margin:0;${styles[level]};color:${T.ink};font-family:${T.fontFamily};">${text}</${tag}>`;
}

export function paragraph(text: string, options?: { muted?: boolean; small?: boolean; center?: boolean }): string {
  const color = options?.muted ? T.stone : T.ink;
  const size = options?.small ? '13px' : '15px';
  const lineHeight = options?.small ? '20px' : '24px';
  const align = options?.center ? 'text-align:center;' : '';
  return `<p style="margin:0;font-size:${size};line-height:${lineHeight};color:${color};font-family:${T.fontFamily};${align}">${text}</p>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Button — Bulletproof (VML for Outlook, <a> for others)
// Landing-page style: rounded, generous padding, single accent color
// ═══════════════════════════════════════════════════════════════════════════

export function button(text: string, url: string, options?: { secondary?: boolean; fullWidth?: boolean }): string {
  const bg = options?.secondary ? T.white : T.accent;
  const fg = options?.secondary ? T.ink : '#ffffff';
  const border = options?.secondary ? `1px solid ${T.whisper}` : 'none';
  const width = options?.fullWidth ? 'width:100%;' : '';
  const vmlWidth = options?.fullWidth ? '100%' : '240';

  return `
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:48px;v-text-anchor:middle;width:${vmlWidth};" arcsize="17%" strokecolor="${options?.secondary ? T.whisper : T.accent}" fillcolor="${bg}">
  <w:anchorlock/>
  <center style="color:${fg};font-family:${T.fontFamily};font-size:15px;font-weight:600;">${escapeHtml(text)}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 auto;${width}">
  <tr>
    <td align="center" style="border-radius:${T.borderRadiusSm};background:${bg};border:${border};${width}">
      <a href="${url}" target="_blank" style="display:inline-block;${width}padding:14px 32px;font-size:15px;font-weight:600;color:${fg};text-decoration:none;font-family:${T.fontFamily};line-height:1;text-align:center;">
        ${escapeHtml(text)}
      </a>
    </td>
  </tr>
</table>
<!--<![endif]-->`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Info Box — semantic left-border accent
// ═══════════════════════════════════════════════════════════════════════════

type InfoVariant = 'info' | 'warning' | 'error' | 'success';

const INFO_STYLES: Record<InfoVariant, { bg: string; accent: string; text: string; border: string }> = {
  info:    { bg: T.infoBg,    accent: T.accent,  text: T.infoText,    border: T.infoBorder },
  warning: { bg: T.warningBg, accent: T.warning, text: T.warningText, border: T.warningBorder },
  error:   { bg: T.errorBg,   accent: T.error,   text: T.errorText,   border: T.errorBorder },
  success: { bg: T.successBg, accent: T.success, text: T.successText, border: T.successBorder },
};

export function infoBox(text: string, variant: InfoVariant = 'info'): string {
  const s = INFO_STYLES[variant];
  return `
<table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
  <tr>
    <td style="padding:14px 18px;background:${s.bg};border-left:3px solid ${s.accent};border-radius:${T.borderRadiusXs};">
      <p style="margin:0;font-size:14px;line-height:22px;color:${s.text};font-family:${T.fontFamily};">${text}</p>
    </td>
  </tr>
</table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Card — sub-card inside content area
// ═══════════════════════════════════════════════════════════════════════════

export function card(content: string, options?: { accent?: boolean }): string {
  const bg = options?.accent ? T.accentBg : T.white;
  const border = options?.accent ? T.accentDim : T.whisper;
  return `
<table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
  <tr>
    <td style="padding:18px 22px;background:${bg};border:1px solid ${border};border-radius:${T.borderRadiusSm};">
      ${content}
    </td>
  </tr>
</table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Accent Badge — inline pill for key info
// ═══════════════════════════════════════════════════════════════════════════

export function accentBadge(text: string): string {
  return `<span style="display:inline-block;padding:5px 14px;background:${T.accentBg};color:${T.accentText};font-size:13px;font-weight:600;border-radius:20px;font-family:${T.fontFamily};border:1px solid ${T.accentDim};">${text}</span>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Stat Block — for displaying key numbers (pulse digest, etc.)
// ═══════════════════════════════════════════════════════════════════════════

export function statBlock(value: string, label: string, color?: string): string {
  return `
<table cellpadding="0" cellspacing="0" border="0" role="presentation">
  <tr>
    <td align="center">
      <span style="display:block;font-size:36px;font-weight:700;color:${color || T.accent};font-family:${T.fontFamily};line-height:1;letter-spacing:-0.03em;">${value}</span>
      <span style="display:block;padding-top:6px;font-size:12px;font-weight:500;color:${T.stone};font-family:${T.fontFamily};text-transform:uppercase;letter-spacing:0.05em;">${label}</span>
    </td>
  </tr>
</table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Check Item — for feature lists, whats-new items
// ═══════════════════════════════════════════════════════════════════════════

export function checkItem(text: string): string {
  return `
<table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
  <tr>
    <td style="width:24px;vertical-align:top;padding-top:2px;">
      <span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:${T.successBg};border:1px solid ${T.successBorder};text-align:center;line-height:18px;font-size:10px;color:${T.success};">&#10003;</span>
    </td>
    <td style="padding-left:10px;font-size:14px;line-height:22px;color:${T.stone};font-family:${T.fontFamily};">
      ${text}
    </td>
  </tr>
</table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Logo Header — Emotix brand mark
// SVG inline as data URI for maximum compatibility
// ═══════════════════════════════════════════════════════════════════════════

export function logoHeader(): string {
  return `
<tr>
  <td style="padding:36px 44px 28px;">
    <a href="${T.siteUrl}" target="_blank" style="text-decoration:none;">
      <table cellpadding="0" cellspacing="0" border="0" role="presentation">
        <tr>
          <td style="padding-right:12px;vertical-align:middle;">
            <img src="${T.logoUrl}" alt="Emotix" width="34" height="34" style="display:block;width:34px;height:34px;border:0;outline:none;" />
          </td>
          <td style="vertical-align:middle;">
            <span style="font-size:17px;font-weight:700;color:${T.ink};letter-spacing:-0.02em;font-family:${T.fontFamily};text-transform:uppercase;">Emotix</span>
          </td>
        </tr>
      </table>
    </a>
  </td>
</tr>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Footer — Professional with social links and legal
// Matches landing-page Footer component style
// ═══════════════════════════════════════════════════════════════════════════

function footerContent(extra?: string): string {
  const year = new Date().getFullYear();
  const linkStyle = `color:${T.stone};text-decoration:none;font-size:12px;font-family:${T.fontFamily};`;
  const linkHoverStyle = `color:${T.accent};`;
  const dotSep = `<span style="color:${T.caption};padding:0 8px;">&middot;</span>`;

  return `
<tr>
  <td style="padding:0 44px;">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td style="border-top:1px solid ${T.whisper};"></td></tr>
    </table>
  </td>
</tr>
<tr>
  <td style="padding:28px 44px 20px;text-align:center;">
    <!-- Brand -->
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 auto;">
      <tr>
        <td style="padding-right:8px;vertical-align:middle;">
          <img src="${T.logoUrl}" alt="Emotix" width="20" height="20" style="display:block;width:20px;height:20px;border:0;outline:none;" />
        </td>
        <td style="vertical-align:middle;">
          <span style="font-size:13px;font-weight:600;color:${T.stone};letter-spacing:-0.01em;font-family:${T.fontFamily};text-transform:uppercase;">Emotix</span>
        </td>
      </tr>
    </table>

    ${spacer(14)}

    <!-- Tagline -->
    <p style="margin:0;font-size:12px;line-height:18px;color:${T.caption};font-family:${T.fontFamily};">
      AI-powered research for founders
    </p>

    ${spacer(16)}

    <!-- Links -->
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 auto;">
      <tr>
        <td><a href="${T.siteUrl}" target="_blank" style="${linkStyle}">Website</a></td>
        <td><span style="color:${T.caption};padding:0 10px;">&middot;</span></td>
        <td><a href="${T.appUrl}/dashboard" target="_blank" style="${linkStyle}">Dashboard</a></td>
        <td><span style="color:${T.caption};padding:0 10px;">&middot;</span></td>
        <td><a href="https://www.linkedin.com/company/emotix-co/" target="_blank" style="${linkStyle}">LinkedIn</a></td>
        <td><span style="color:${T.caption};padding:0 10px;">&middot;</span></td>
        <td><a href="https://x.com/emotixco" target="_blank" style="${linkStyle}">X</a></td>
      </tr>
    </table>

    ${extra ? `${spacer(14)}<p style="margin:0;font-size:12px;line-height:18px;color:${T.caption};font-family:${T.fontFamily};">${extra}</p>` : ''}

    ${spacer(16)}

    <!-- Legal -->
    <p style="margin:0;font-size:11px;line-height:16px;color:${T.caption};font-family:${T.fontFamily};">
      &copy; ${year} Emotix O&Uuml; &middot; Tallinn, Estonia
    </p>
  </td>
</tr>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Base Layout — Full HTML document shell
// Premium editorial design: accent top bar, refined card, full footer
// ═══════════════════════════════════════════════════════════════════════════

export interface BaseLayoutOptions {
  title: string;
  preheader?: string;
  content: string;
  footerExtra?: string;
}

export function baseLayout(options: BaseLayoutOptions): string {
  const { title, preheader, content, footerExtra } = options;

  const preheaderHtml = preheader
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader)}${'&#8204;&nbsp;'.repeat(30)}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escapeHtml(title)}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style>
    body, table, td, p, a, li { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }

    @media only screen and (max-width: 620px) {
      .outer-table { width: 100% !important; }
      .inner-card { width: 100% !important; border-radius: 0 !important; }
      .content-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .header-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .footer-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .btn-full { display: block !important; width: 100% !important; }
      .hide-mobile { display: none !important; }
      .mobile-stack { display: block !important; width: 100% !important; }
    }

    @media (prefers-color-scheme: dark) {
      .outer-table { background-color: #1c1917 !important; }
      .inner-card { background-color: #292524 !important; border-color: #44403c !important; }
      .dark-ink { color: #fafaf9 !important; }
      .dark-stone { color: #a8a29e !important; }
      .dark-whisper { border-color: #44403c !important; }
      .dark-card { background-color: #1c1917 !important; border-color: #44403c !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${T.bgOuter};font-family:${T.fontFamily};-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;">
  ${preheaderHtml}

  <table class="outer-table" cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="background-color:${T.bgOuter};">
    <tr>
      <td align="center" style="padding:40px 16px;">

        <!--[if mso]><table cellpadding="0" cellspacing="0" border="0" width="${T.cardWidth}"><tr><td><![endif]-->
        <table class="inner-card" cellpadding="0" cellspacing="0" border="0" width="${T.cardWidth}" style="max-width:${T.cardWidth}px;width:100%;" role="presentation">

          <!-- ══ Accent Top Bar ══ -->
          <tr>
            <td style="height:4px;background:${T.accent};border-radius:${T.borderRadius} ${T.borderRadius} 0 0;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- ══ Main Card ══ -->
          <tr>
            <td>
              <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation" style="background-color:${T.white};border:1px solid ${T.whisper};border-top:none;border-radius:0 0 ${T.borderRadius} ${T.borderRadius};box-shadow:${T.shadow};">

                <!-- Logo -->
                ${logoHeader()}

                <!-- Content -->
                <tr>
                  <td class="content-pad" style="padding:0 44px 40px;">
                    ${content}
                  </td>
                </tr>

                <!-- Footer -->
                ${footerContent(footerExtra)}

              </table>
            </td>
          </tr>

        </table>
        <!--[if mso]></td></tr></table><![endif]-->

      </td>
    </tr>
  </table>
</body>
</html>`;
}
