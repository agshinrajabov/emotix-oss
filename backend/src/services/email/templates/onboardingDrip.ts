import { baseLayout, heading, paragraph, button, spacer, card, checkItem, divider } from '../components';

/**
 * Onboarding Drip Email Templates (5 emails over 14-day trial)
 *
 * Email 1 (Day 0): Welcome - Your AI research team is ready
 * Email 2 (Day 2): Value demo - real data examples
 * Email 3 (Day 5): Differentiation - ChatGPT vs Emotix
 * Email 4 (Day 10): Urgency - 4 days left
 * Email 5 (Day 13): Final conversion - tomorrow your trial ends
 */

const APP_URL = process.env.FRONTEND_URL || 'https://app.emotix.co';

// ── Email 1: Day 0 ─────────────────────────────────────────────────────────
export function onboardingDay0Template(firstName: string): string {
  const content = `
    ${heading(`Your AI research team is ready, ${firstName}`)}
    ${spacer(10)}
    ${paragraph("You're in. Your 14-day Pro trial is active. Unlimited research queries, all card types, real source URLs.")}
    ${spacer(20)}
    ${paragraph("Here's how to get your first result in 30 seconds:", { muted: true })}
    ${spacer(12)}
    ${card(`
      ${checkItem('Go to app.emotix.co')}
      ${checkItem('Ask a market research question')}
      ${checkItem('Watch AI agents search 7+ real sources and deliver your answer')}
    `)}
    ${spacer(20)}
    ${paragraph('Try one of these:')}
    ${spacer(8)}
    ${card(`
      ${paragraph('"Who are the main competitors to [your product]?"')}
      ${spacer(6)}
      ${paragraph('"What\'s the market size for [your industry]?"')}
      ${spacer(6)}
      ${paragraph('"How do companies in [your space] price their products?"')}
    `, { accent: true })}
    ${spacer(8)}
    ${paragraph("No templates. No forms. Just ask.", { muted: true })}
    ${spacer(24)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Ask your first question', `${APP_URL}/dashboard`)}</td></tr>
    </table>
    ${spacer(20)}
    ${paragraph("Over the next 14 days, I'll send you tips on getting the most out of Emotix. You can unsubscribe anytime.", { muted: true, small: true })}
    ${spacer(12)}
    ${paragraph('Agshin', { muted: true })}
    ${paragraph('Founder, Emotix', { muted: true, small: true })}
  `;

  return baseLayout({
    title: 'Your AI research team is ready',
    preheader: 'Your 14-day Pro trial is active. Ask any market research question.',
    content,
  });
}

// ── Email 2: Day 2 ─────────────────────────────────────────────────────────
export function onboardingDay2Template(firstName: string): string {
  const content = `
    ${heading('$233B and growing at 19.1%')}
    ${spacer(10)}
    ${paragraph(`Hey ${firstName},`)}
    ${spacer(8)}
    ${paragraph('That number came from an Emotix research query about the EdTech market.')}
    ${spacer(8)}
    ${paragraph('Not from ChatGPT (which said "the market is experiencing significant growth"). No numbers, no source.')}
    ${spacer(8)}
    ${paragraph('From Emotix: "$233.81B in 2025, projected to reach $1,506.65B by 2035 at 19.1% CAGR". Source: Grand View Research (clickable URL).')}
    ${spacer(16)}
    ${card(`
      ${paragraph('<strong>This week, founders on Emotix researched:</strong>')}
      ${spacer(8)}
      ${checkItem('Food delivery market trends (reached $2T projection from Statista)')}
      ${checkItem('B2B procurement automation competitors (found 5 real companies with pricing)')}
      ${checkItem('SaaS pricing strategies across 10 project management tools')}
    `)}
    ${spacer(16)}
    ${paragraph("What's YOUR market research question?")}
    ${spacer(20)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Ask it now', `${APP_URL}/dashboard`)}</td></tr>
    </table>
    ${spacer(16)}
    ${paragraph('Agshin', { muted: true })}
  `;

  return baseLayout({
    title: '$233B and growing at 19.1%',
    preheader: 'Real numbers from real sources. Not ChatGPT guesses.',
    content,
  });
}

// ── Email 3: Day 5 ─────────────────────────────────────────────────────────
export function onboardingDay5Template(firstName: string): string {
  const content = `
    ${heading('ChatGPT vs Emotix (real comparison)')}
    ${spacer(10)}
    ${paragraph(`Hey ${firstName},`)}
    ${spacer(8)}
    ${paragraph('I asked both the same question: "What is the market size for online education?"')}
    ${spacer(16)}
    ${card(`
      ${paragraph('<strong>ChatGPT:</strong>')}
      ${spacer(4)}
      ${paragraph('"The global online education market is experiencing significant growth, driven by technological advancements and increased demand for flexible learning..."', { muted: true })}
      ${spacer(4)}
      ${paragraph('No numbers. No sources. No URLs.', { muted: true, small: true })}
    `)}
    ${spacer(12)}
    ${card(`
      ${paragraph('<strong>Emotix:</strong>')}
      ${spacer(4)}
      ${paragraph('"The EdTech market was valued at $233.81 billion in 2025, projected to reach $1,506.65 billion by 2035 at 19.1% CAGR."')}
      ${spacer(4)}
      ${checkItem('Source: grandviewresearch.com (clickable link)')}
      ${checkItem('4 market segments: K-12, Higher Ed, Corporate Training, Lifelong Learning')}
    `, { accent: true })}
    ${spacer(16)}
    ${paragraph('One hallucinates. The other cites real sources.')}
    ${spacer(8)}
    ${paragraph('Which would you share with your co-founder or investor?')}
    ${spacer(20)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Try it yourself', `${APP_URL}/dashboard`)}</td></tr>
    </table>
    ${spacer(16)}
    ${paragraph('Agshin', { muted: true })}
  `;

  return baseLayout({
    title: 'ChatGPT vs Emotix (real comparison)',
    preheader: 'One hallucinates. The other cites real sources.',
    content,
  });
}

// ── Email 4: Day 10 ────────────────────────────────────────────────────────
export function onboardingDay10Template(firstName: string): string {
  const content = `
    ${heading('4 days left on your trial')}
    ${spacer(10)}
    ${paragraph(`Hey ${firstName},`)}
    ${spacer(8)}
    ${paragraph('Your 14-day Pro trial ends in 4 days.')}
    ${spacer(8)}
    ${paragraph("Everything you've researched is saved in your account. Market data, competitor analysis, personas. It's all still there.")}
    ${spacer(16)}
    ${card(`
      ${paragraph('<strong>During your trial you have:</strong>')}
      ${spacer(8)}
      ${checkItem('Unlimited research queries')}
      ${checkItem('Real source URLs on every data point')}
      ${checkItem('Market sizing, competitor analysis, user personas')}
      ${checkItem('Export to PDF')}
    `)}
    ${spacer(16)}
    ${paragraph("After the trial, you'll move to 5 free sessions per month.")}
    ${spacer(12)}
    ${card(`
      ${paragraph('<strong>To keep unlimited access:</strong>')}
      ${spacer(8)}
      ${paragraph('Starter: $19/month (30 queries)')}
      ${spacer(4)}
      ${paragraph('Pro: $49/month (unlimited)')}
      ${spacer(4)}
      ${paragraph('Annual Pro: $39/month (save 20%)')}
    `, { accent: true })}
    ${spacer(20)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Upgrade now', `${APP_URL}/billing`)}</td></tr>
    </table>
    ${spacer(12)}
    ${paragraph("Questions? Just reply. I read every email.", { muted: true })}
    ${spacer(12)}
    ${paragraph('Agshin', { muted: true })}
  `;

  return baseLayout({
    title: '4 days left on your Pro trial',
    preheader: 'Your research is saved. Keep unlimited access from $19/month.',
    content,
  });
}

// ── Email 5: Day 13 ────────────────────────────────────────────────────────
export function onboardingDay13Template(firstName: string): string {
  const content = `
    ${heading('Tomorrow your trial ends')}
    ${spacer(10)}
    ${paragraph(`Hey ${firstName},`)}
    ${spacer(8)}
    ${paragraph('Your Emotix Pro trial ends tomorrow.')}
    ${spacer(8)}
    ${paragraph("After that, you'll have 5 free research sessions per month. Your saved research stays. Nothing is deleted.")}
    ${spacer(16)}
    ${card(`
      ${paragraph("<strong>If Emotix has been useful, here's a thank-you offer:</strong>")}
      ${spacer(8)}
      ${paragraph('<strong>20% off your first month of Pro: $39 instead of $49</strong>')}
      ${spacer(4)}
      ${paragraph('Use code <strong>EARLY20</strong> at checkout')}
      ${spacer(4)}
      ${paragraph('This expires when your trial does.', { muted: true, small: true })}
    `, { accent: true })}
    ${spacer(20)}
    <table cellpadding="0" cellspacing="0" border="0" width="100%" role="presentation">
      <tr><td align="center">${button('Upgrade with 20% off', `${APP_URL}/billing`)}</td></tr>
    </table>
    ${spacer(16)}
    ${divider()}
    ${spacer(12)}
    ${paragraph("If it wasn't useful, I'd genuinely love to know why. Reply with one sentence. It helps me build a better product.", { muted: true })}
    ${spacer(8)}
    ${paragraph('Either way, thanks for trying Emotix.', { muted: true })}
    ${spacer(12)}
    ${paragraph('Agshin', { muted: true })}
    ${spacer(4)}
    ${paragraph("P.S. 25% of founders who upgrade do so in the week AFTER their trial ends. Your data will be waiting.", { muted: true, small: true })}
  `;

  return baseLayout({
    title: 'Tomorrow your trial ends',
    preheader: 'Last chance: 20% off Pro with code EARLY20',
    content,
    footerExtra: 'Reply to this email to reach Agshin directly.',
  });
}
