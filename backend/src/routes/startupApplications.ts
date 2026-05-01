import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { StartupApplicationService } from '../services/StartupApplicationService';
import { emailService } from '../services/email/EmailService';
import { logger } from '../config/logger';

const router = Router();

// Rate limit: 3 submissions per IP per 24h
const applicationLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 3,
  message: { success: false, error: 'Too many applications from this IP. Please try again tomorrow.' },
  standardHeaders: true,
  legacyHeaders: false,
});

/** Count words in a string. */
function wordCount(str: string): number {
  return str.trim().split(/\s+/).filter(Boolean).length;
}

const submitApplicationSchema = z.object({
  founderName: z.string().min(2),
  email: z.string().email(),
  startupName: z.string().min(2),
  websiteUrl: z
    .string()
    .url()
    .optional()
    .or(z.literal(''))
    .transform((v) => v || undefined),
  stage: z.enum(['idea', 'pre_seed', 'seed', 'series_a']),
  industry: z.enum([
    'saas',
    'fintech',
    'healthtech',
    'edtech',
    'ecommerce',
    'developer_tools',
    'ai_ml',
    'consumer',
    'media_content',
    'climate',
    'logistics',
    'other',
  ]),
  teamSize: z.enum(['1_2', '3_5', '6_10', '10_plus']),
  description: z.string().refine(
    (v) => wordCount(v) >= 10 && wordCount(v) <= 150,
    { message: 'Description must be 10–150 words' },
  ),
  challenge: z.string().refine(
    (v) => wordCount(v) >= 10 && wordCount(v) <= 100,
    { message: 'Challenge must be 10–100 words' },
  ),
  referralSource: z.enum([
    'google',
    'twitter_x',
    'linkedin',
    'friend',
    'producthunt',
    'newsletter',
    'youtube',
    'other',
  ]),
  _honey: z.string().optional(),
});

/**
 * POST /api/startup-applications
 * Public — rate-limited to 3 submissions per IP per 24 hours.
 * Honeypot field (_honey) silently accepts bots without processing.
 */
router.post('/', applicationLimiter, async (req: Request, res: Response) => {
  // Honeypot: silently succeed for bots without storing anything
  if (req.body._honey) {
    return res.status(201).json({
      success: true,
      message: "Application submitted successfully. We'll review it and get back to you within 48 hours.",
    });
  }

  const result = submitApplicationSchema.safeParse(req.body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const err of result.error.errors) {
      fields[err.path.join('.')] = err.message;
    }
    return res.status(400).json({ success: false, error: 'Validation failed', fields });
  }

  try {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      req.socket.remoteAddress;

    const application = await StartupApplicationService.submitApplication({
      founderName: result.data.founderName!,
      email: result.data.email!,
      startupName: result.data.startupName!,
      websiteUrl: result.data.websiteUrl,
      stage: result.data.stage!,
      industry: result.data.industry!,
      teamSize: result.data.teamSize!,
      description: result.data.description!,
      challenge: result.data.challenge!,
      referralSource: result.data.referralSource!,
      submissionIp: ip,
    });

    // Send confirmation email — non-blocking, errors logged inside the method
    emailService
      .sendStartupConfirmationEmail(application.email, application.founderName, application.startupName)
      .catch((err) => {
        logger.error('Failed to send startup confirmation email', {
          error: err.message,
          applicationId: application.id,
        });
      });

    return res.status(201).json({
      success: true,
      message: "Application submitted successfully. We'll review it and get back to you within 48 hours.",
    });
  } catch (error: any) {
    if (error.message === 'ALREADY_APPLIED') {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_APPLIED',
        message: "You've already applied with this email — we'll be in touch soon.",
      });
    }
    logger.error('Startup application submission error', { error: error.message });
    return res.status(500).json({ success: false, error: 'Failed to submit application' });
  }
});

/**
 * GET /api/startup-applications/status/:email
 * Public — lets an applicant poll their own application status.
 */
router.get('/status/:email', async (req: Request, res: Response) => {
  const { email } = req.params;

  const application = await StartupApplicationService.findByEmail(email);
  if (!application) {
    return res.status(404).json({ error: 'No application found for this email' });
  }

  return res.json({ status: application.status, submittedAt: application.createdAt });
});

export default router;
