/**
 * Email Utility
 * 
 * Simple email sending utility using nodemailer.
 * Used for notifications like autonomous workflow completion.
 */

import { logger } from '../config/logger';

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Send an email notification
 * 
 * Falls back gracefully if SMTP is not configured - just logs the attempt.
 */
export async function sendEmail(params: SendEmailParams): Promise<boolean> {
  const { to, subject, html, text } = params;

  // Check if SMTP is configured
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpHost || !smtpUser || !smtpPass) {
    logger.warn('📧 Email not sent - SMTP not configured', { 
      to, 
      subject,
      note: 'Set SMTP_HOST, SMTP_USER, SMTP_PASS in .env to enable emails',
    });
    
    // Log the email content for debugging
    logger.info('📧 Email content (not sent):', { to, subject, html: html.substring(0, 500) });
    
    return false;
  }

  try {
    // Dynamic import to avoid loading nodemailer if not needed
    const nodemailer = await import('nodemailer');
    
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const fromAddress = process.env.SMTP_FROM || smtpUser;

    await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''), // Strip HTML for text version
    });

    logger.info('📧 Email sent successfully', { to, subject });
    return true;
  } catch (error) {
    logger.error('📧 Failed to send email', {
      error: error instanceof Error ? error.message : 'Unknown',
      to,
      subject,
    });
    return false;
  }
}

/**
 * Send a batch of emails
 */
export async function sendBatchEmails(
  emails: SendEmailParams[]
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;

  for (const email of emails) {
    const success = await sendEmail(email);
    if (success) {
      sent++;
    } else {
      failed++;
    }
  }

  return { sent, failed };
}
