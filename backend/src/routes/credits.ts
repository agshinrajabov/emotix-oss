import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { CreditService } from '../services/CreditService';
import { CreditTopUp } from '../models/CreditTopUp';
import { AppDataSource } from '../config/database';
import { Subscription } from '../models/Subscription';
import { logger } from '../config/logger';
import { getStripe } from '../utils/stripe';
import { MoreThan } from 'typeorm';
import { validateBody } from '../middleware/validation';
import { creditPurchaseSchema, creditTopUpSchema, autoRefillSchema } from '../schemas/billing.schemas';

const router = Router();

/**
 * GET /api/credits/plans
 * Return new 3-tier structure
 */
router.get('/plans', async (_req, res: Response) => {
  try {
    res.json({
      plans: [
        {
          tier: 'free',
          name: 'Free',
          monthlyCredits: 30,
          dailyBonus: 3,
          price: { monthly: 0, yearly: 0 },
          features: {
            rollover: false,
            topUps: false,
            perUserLimits: false,
          },
        },
        {
          tier: 'starter',
          name: 'Starter',
          monthlyCredits: 150,
          dailyBonus: 5,
          price: { monthly: 29, yearly: 290 },
          features: {
            rollover: true,
            topUps: true,
            perUserLimits: false,
          },
        },
        {
          tier: 'pro',
          name: 'Pro',
          monthlyCredits: 500,
          dailyBonus: 0,
          price: { monthly: 79, yearly: 790 },
          features: {
            rollover: true,
            topUps: true,
            perUserLimits: true,
          },
          note: 'No daily limit — use all 500 credits anytime',
        },
      ],
    });
  } catch (error) {
    logger.error('Failed to get plans', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to retrieve plans' });
  }
});

/**
 * GET /api/credits/balance
 * Return integer balance with daily bonus info
 */
router.get('/balance', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const balance = await CreditService.getBalance(userId);

    res.json({
      data: {
        ...balance,
        currentPeriodUsage: (await CreditService.getOrCreateUserCredits(userId)).currentPeriodUsage,
        status: balance.total <= 5 ? 'critical' : balance.isLowBalance ? 'warning' : 'ok',
      },
      message: 'Credit balance retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to get credit balance', {
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to retrieve credit balance' });
  }
});

/**
 * GET /api/credits/packages
 * Get available credit packages
 */
router.get('/packages', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const packages = await CreditService.getAvailablePackages(userId);
    res.json({ data: packages, message: 'Credit packages retrieved successfully' });
  } catch (error) {
    logger.error('Failed to get credit packages', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to retrieve credit packages' });
  }
});

/**
 * POST /api/credits/purchase
 * Create a checkout session for credit purchase
 */
router.post('/purchase', authenticate, validateBody(creditPurchaseSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { packageId } = req.body;

    if (!packageId) {
      res.status(400).json({ error: 'Missing required field: packageId' });
      return;
    }

    // Server-controlled redirect URLs (prevent open redirect)
    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    const successUrl = `${frontendUrl}/billing?purchase=success`;
    const cancelUrl = `${frontendUrl}/billing?purchase=cancelled`;

    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({ where: { user: { id: userId } } });
    const planTier = subscription?.planTier || 'free';

    const packages = await CreditService.getAvailablePackages(userId);
    const selectedPackage = packages.find((p) => p.id === packageId);

    if (!selectedPackage) {
      res.status(400).json({ error: 'Invalid package' });
      return;
    }

    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: `${selectedPackage.name} Credit Pack`,
            description: `${selectedPackage.credits} credits`,
          },
          unit_amount: Math.round(selectedPackage.priceUsd * 100),
        },
        quantity: 1,
      }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { userId, packageId, type: 'credit_purchase' },
    });

    res.json({ data: { sessionId: session.id, url: session.url }, message: 'Checkout session created' });
  } catch (error) {
    logger.error('Failed to create credit purchase session', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

/**
 * POST /api/credits/top-up
 * Purchase credit top-up blocks (Starter/Pro only)
 */
router.post('/top-up', authenticate, validateBody(creditTopUpSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { quantity } = req.body;

    // Validate quantity
    const validQuantities = [25, 50, 75, 100];
    if (!validQuantities.includes(quantity)) {
      res.status(400).json({ error: 'Invalid quantity. Must be 25, 50, 75, or 100.' });
      return;
    }

    // Check plan
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({ where: { user: { id: userId } } });
    const planTier = subscription?.planTier || 'free';

    // Price: quantity / 25 * $10
    const priceUsd = (quantity / 25) * 10;

    // Map to Stripe Price IDs from env
    const priceIdMap: Record<number, string> = {
      25: process.env.STRIPE_PRICE_TOPUP_25 || '',
      50: process.env.STRIPE_PRICE_TOPUP_50 || '',
      75: process.env.STRIPE_PRICE_TOPUP_75 || '',
      100: process.env.STRIPE_PRICE_TOPUP_100 || '',
    };

    const stripePriceId = priceIdMap[quantity];

    // Server-controlled redirect URLs (prevent open redirect)
    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    const sessionConfig: any = {
      mode: 'payment' as const,
      payment_method_types: ['card'],
      success_url: `${frontendUrl}/billing?topup=success`,
      cancel_url: `${frontendUrl}/billing`,
      metadata: { userId, quantity: String(quantity), type: 'top_up', priceUsd: String(priceUsd) },
    };

    if (stripePriceId) {
      sessionConfig.line_items = [{ price: stripePriceId, quantity: 1 }];
    } else {
      sessionConfig.line_items = [{
        price_data: {
          currency: 'usd',
          product_data: { name: `${quantity} Credit Top-Up`, description: `${quantity} credits, valid for 12 months` },
          unit_amount: Math.round(priceUsd * 100),
        },
        quantity: 1,
      }];
    }

    const session = await getStripe().checkout.sessions.create(sessionConfig);

    res.json({ checkoutUrl: session.url });
  } catch (error) {
    logger.error('Failed to create top-up checkout', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to create top-up checkout' });
  }
});

/**
 * GET /api/credits/top-ups
 * List active top-up purchases
 */
router.get('/top-ups', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const topUpRepo = AppDataSource.getRepository(CreditTopUp);

    const topUps = await topUpRepo.find({
      where: { userId, expired: false, expiryDate: MoreThan(new Date()) },
      order: { purchaseDate: 'ASC' },
    });

    const totalRemaining = topUps.reduce((sum, t) => sum + t.remainingAmount, 0);

    res.json({
      topUps: topUps.map(t => ({
        id: t.id,
        purchasedAmount: t.purchasedAmount,
        remainingAmount: t.remainingAmount,
        priceUsd: Number(t.priceUsd),
        purchaseDate: t.purchaseDate.toISOString(),
        expiryDate: t.expiryDate.toISOString(),
      })),
      totalRemaining,
    });
  } catch (error) {
    logger.error('Failed to get top-ups', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to retrieve top-ups' });
  }
});

/**
 * POST /api/credits/check-message
 * Pre-check if user has enough credits before sending a message
 */
router.post('/check-message', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { messageComplexity } = req.body;

    const complexity = messageComplexity || 'simple';
    const cost = CreditService.MESSAGE_COSTS[complexity as keyof typeof CreditService.MESSAGE_COSTS] || 1;
    const balance = await CreditService.getBalance(userId);

    if (balance.total >= cost) {
      res.json({
        allowed: true,
        cost,
        remainingAfter: balance.total - cost,
      });
    } else {
      res.json({
        allowed: false,
        cost,
        currentBalance: balance.total,
        upgrade: {
          message: `You need ${cost} credits but only have ${balance.total}. Upgrade for more credits.`,
          plans: ['starter', 'pro'],
        },
      });
    }
  } catch (error) {
    logger.error('Failed to check message credits', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to check message credits' });
  }
});

/**
 * @deprecated Use unified /api/billing/webhook
 */
router.post('/webhook', async (_req, res) => {
  res.status(410).json({ error: 'Deprecated. Use /api/billing/webhook.' });
});

/**
 * GET /api/credits/estimate/:taskType
 */
router.get('/estimate/:taskType', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { taskType } = req.params;
    const estimate = await CreditService.estimateTaskCredits(taskType, userId);
    res.json({ data: estimate, message: 'Credit estimate calculated' });
  } catch (error) {
    logger.error('Failed to estimate credits', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to estimate credits' });
  }
});

/**
 * GET /api/credits/transactions
 */
router.get('/transactions', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;
    const type = req.query.type as string | undefined;

    const result = await CreditService.getTransactionHistory(userId, { limit, offset, type: type as any });

    res.json({
      data: result.transactions,
      total: result.total,
      hasMore: (offset + limit) < result.total,
      message: 'Transaction history retrieved',
    });
  } catch (error) {
    logger.error('Failed to get transaction history', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to retrieve transactions' });
  }
});

/**
 * GET /api/credits/check-autopilot
 */
router.get('/check-autopilot', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const result = await CreditService.canAutopilotRun(userId);
    res.json({ data: result, message: 'Autopilot credit check complete' });
  } catch (error) {
    logger.error('Failed to check autopilot credits', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to check autopilot credits' });
  }
});

/**
 * POST /api/credits/auto-refill
 */
router.post('/auto-refill', authenticate, validateBody(autoRefillSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { enabled, threshold, packageId } = req.body;

    const credits = await CreditService.getOrCreateUserCredits(userId);
    const { UserCredits } = await import('../models/UserCredits');
    const creditsRepo = AppDataSource.getRepository(UserCredits);

    credits.autoRefillEnabled = enabled;
    credits.autoRefillThreshold = threshold;
    credits.autoRefillPackageId = packageId;

    await creditsRepo.save(credits);

    res.json({
      data: {
        autoRefillEnabled: credits.autoRefillEnabled,
        autoRefillThreshold: credits.autoRefillThreshold,
        autoRefillPackageId: credits.autoRefillPackageId,
      },
      message: 'Auto-refill settings updated',
    });
  } catch (error) {
    logger.error('Failed to update auto-refill settings', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to update auto-refill settings' });
  }
});

export default router;
