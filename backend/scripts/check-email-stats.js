/**
 * Check Resend email stats
 *
 * Usage:
 *   RESEND_FULL_KEY=re_xxx node scripts/check-email-stats.js
 *
 * Requires a FULL ACCESS Resend API key (not sending-only).
 * Create one at: https://resend.com/api-keys
 */

const { Resend } = require('resend');

const apiKey = process.env.RESEND_FULL_KEY || process.argv[2];
if (!apiKey) {
  console.error('Usage: RESEND_FULL_KEY=re_xxx node scripts/check-email-stats.js');
  console.error('Or:    node scripts/check-email-stats.js re_xxx');
  console.error('\nCreate a full-access key at: https://resend.com/api-keys');
  process.exit(1);
}

const resend = new Resend(apiKey);

async function main() {
  console.log('Fetching sent emails from Resend...\n');

  try {
    const result = await resend.emails.list();

    if (result.error) {
      console.error('API Error:', result.error.message);
      if (result.error.message.includes('restricted')) {
        console.error('\nYour API key is send-only. Create a FULL ACCESS key at:');
        console.error('https://resend.com/api-keys');
      }
      return;
    }

    const emails = result.data?.data || [];
    console.log(`Total emails found: ${emails.length}\n`);

    if (emails.length === 0) {
      console.log('No emails found.');
      return;
    }

    // Summary stats
    const stats = { delivered: 0, opened: 0, clicked: 0, bounced: 0, other: 0 };
    const pivotEmails = [];
    const otherEmails = [];

    for (const email of emails) {
      const status = (email.last_event || '').toLowerCase();
      if (status === 'delivered') stats.delivered++;
      else if (status === 'opened') stats.opened++;
      else if (status === 'clicked') stats.clicked++;
      else if (status === 'bounced') stats.bounced++;
      else stats.other++;

      const entry = {
        to: Array.isArray(email.to) ? email.to[0] : email.to,
        subject: email.subject,
        status: email.last_event,
        created: email.created_at,
      };

      if (email.subject === "This isn't the Emotix you remember") {
        pivotEmails.push(entry);
      } else {
        otherEmails.push(entry);
      }
    }

    console.log('=== OVERALL STATS ===');
    console.log(`Delivered: ${stats.delivered}`);
    console.log(`Opened:    ${stats.opened}`);
    console.log(`Clicked:   ${stats.clicked}`);
    console.log(`Bounced:   ${stats.bounced}`);
    console.log(`Other:     ${stats.other}`);

    if (pivotEmails.length > 0) {
      console.log(`\n=== PIVOT EMAIL ("This isn't the Emotix you remember") ===`);
      console.log(`Total sent: ${pivotEmails.length}`);

      const pivotOpened = pivotEmails.filter(e => e.status === 'opened' || e.status === 'clicked').length;
      const pivotClicked = pivotEmails.filter(e => e.status === 'clicked').length;
      const pivotBounced = pivotEmails.filter(e => e.status === 'bounced').length;

      console.log(`Opened:  ${pivotOpened} (${((pivotOpened / pivotEmails.length) * 100).toFixed(1)}%)`);
      console.log(`Clicked: ${pivotClicked} (${((pivotClicked / pivotEmails.length) * 100).toFixed(1)}%)`);
      console.log(`Bounced: ${pivotBounced}`);

      console.log('\n--- Who opened/clicked (HOT LEADS) ---');
      pivotEmails
        .filter(e => e.status === 'opened' || e.status === 'clicked')
        .forEach(e => console.log(`  ${e.status.padEnd(8)} ${e.to}`));

      if (pivotBounced > 0) {
        console.log('\n--- Bounced ---');
        pivotEmails
          .filter(e => e.status === 'bounced')
          .forEach(e => console.log(`  ${e.to}`));
      }
    }

    if (otherEmails.length > 0) {
      console.log(`\n=== OTHER EMAILS ===`);
      // Group by subject
      const bySubject = {};
      for (const e of otherEmails) {
        const key = e.subject || '(no subject)';
        if (!bySubject[key]) bySubject[key] = { total: 0, opened: 0, clicked: 0 };
        bySubject[key].total++;
        if (e.status === 'opened' || e.status === 'clicked') bySubject[key].opened++;
        if (e.status === 'clicked') bySubject[key].clicked++;
      }
      for (const [subject, s] of Object.entries(bySubject)) {
        console.log(`  "${subject}" — ${s.total} sent, ${s.opened} opened, ${s.clicked} clicked`);
      }
    }

  } catch (err) {
    console.error('Error:', err.message);
  }
}

main();
