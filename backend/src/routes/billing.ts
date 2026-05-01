import { Router } from 'express';
import Stripe from 'stripe';
import { authenticate, AuthRequest } from '../middleware/auth';
import { SubscriptionService } from '../services/SubscriptionService';
import { CreditService } from '../services/CreditService';
import { CreditTopUp } from '../models/CreditTopUp';
import { AppDataSource } from '../config/database';
import { getStripe } from '../utils/stripe';
import { PlanLimitsService } from '../services/PlanLimitsService';
import { emitToUser } from '../websocket/WebSocketService';
import { logger } from '../config/logger';
import { validateBody } from '../middleware/validation';
import { createPortalSessionSchema, cancelSubscriptionSchema } from '../schemas/billing.schemas';
import { checkoutWithPromoSchema, validatePromoSchema } from '../schemas/promo.schemas';
import { PromoCodeService } from '../services/PromoCodeService';
import { validateUUID } from '../middleware/validateUUID';

const router = Router();

/**
 * POST /api/billing/validate-promo
 * Validate a promo code before checkout (T009)
 */
router.post('/validate-promo', authenticate, validateBody(validatePromoSchema), async (req: AuthRequest, res): Promise<void> => {
  try {
    const { code, planTier, billingPeriod } = req.body;

    const result = await PromoCodeService.validateCode(code, req.userId!, planTier);

    if (!result.valid || !result.promoCode) {
      res.json({ valid: false, code, error: result.error });
      return;
    }

    const promo = result.promoCode;

    // Calculate discount preview
    const prices: Record<string, Record<string, number>> = {
      starter: { monthly: 29, yearly: 290 },
      pro: { monthly: 79, yearly: 790 },
    };
    const originalPrice = prices[planTier]?.[billingPeriod] || 0;
    let discountAmount = 0;

    if (promo.discountType === 'percentage') {
      discountAmount = Math.round((originalPrice * promo.discountValue) / 100 * 100) / 100;
    } else if (promo.discountType === 'fixed_amount') {
      discountAmount = Math.min(promo.discountValue, originalPrice);
    }

    const finalPrice = Math.max(0, originalPrice - discountAmount);

    // Build human-readable message
    let message = '';
    if (promo.discountType === 'percentage') {
      message = `${promo.discountValue}% off`;
    } else if (promo.discountType === 'fixed_amount') {
      message = `$${promo.discountValue} off`;
    } else {
      message = `${promo.discountValue} day free trial extension`;
    }
    if (promo.discountDuration === 'repeating' && promo.durationInMonths) {
      message += ` for ${promo.durationInMonths} month${promo.durationInMonths > 1 ? 's' : ''}`;
    } else if (promo.discountDuration === 'forever') {
      message += ' forever';
    }

    res.json({
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountDuration: promo.discountDuration,
      durationInMonths: promo.durationInMonths,
      originalPrice,
      discountAmount,
      finalPrice,
      message,
    });
  } catch (error: any) {
    logger.error('Validate promo error', { error: error.message });
    res.status(500).json({ error: 'Validation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/billing/create-checkout-session
 * Create Stripe checkout session (extended with optional promo code - T010)
 */
router.post('/create-checkout-session', authenticate, validateBody(checkoutWithPromoSchema), async (req: AuthRequest, res): Promise<void> => {
  try {
    const { workspaceId, planTier, billingPeriod, promoCode } = req.body;

    // Validate and resolve promo code if provided
    let stripePromotionCodeId: string | undefined;
    if (promoCode) {
      const validation = await PromoCodeService.validateCode(promoCode, req.userId!, planTier);
      if (!validation.valid || !validation.promoCode) {
        res.status(400).json({ error: 'Invalid promo code', details: validation.error });
        return;
      }
      if (!validation.promoCode.stripePromotionCodeId) {
        res.status(400).json({ error: 'Promo code is not synced with payment provider yet' });
        return;
      }
      stripePromotionCodeId = validation.promoCode.stripePromotionCodeId;
    }

    const checkoutUrl = await SubscriptionService.createCheckoutSession({
      userId: req.userId!,
      workspaceId,
      planTier: planTier as 'starter' | 'pro',
      billingPeriod: billingPeriod as 'monthly' | 'yearly',
      successUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pricing`,
      stripePromotionCodeId,
    });

    res.json({ url: checkoutUrl });
  } catch (error: any) {
    logger.error('Checkout session error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/billing/create-portal-session
 * Create Stripe billing portal session
 */
router.post('/create-portal-session', authenticate, validateBody(createPortalSessionSchema), async (req: AuthRequest, res): Promise<void> => {
  try {
    const { workspaceId } = req.body;

    const subscription = await SubscriptionService.getSubscription(req.userId!, workspaceId);

    if (!subscription) {
      res.status(404).json({ error: 'No active subscription found', code: 'NO_SUBSCRIPTION' });
      return;
    }

    // Check if this is a manual subscription (no Stripe customer ID)
    if (!subscription.stripeCustomerId || subscription.stripeCustomerId.startsWith('manual_')) {
      res.status(400).json({
        error: 'Manual subscriptions cannot access billing portal. Please contact support.',
        code: 'MANUAL_SUBSCRIPTION',
        isManualSubscription: true,
      });
      return;
    }

    const portalUrl = await SubscriptionService.createBillingPortalSession(
      subscription.stripeCustomerId,
      `${process.env.FRONTEND_URL || 'http://localhost:3000'}/billing`
    );

    res.json({ url: portalUrl });
  } catch (error: any) {
    logger.error('Portal session error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/billing/webhook
 * Stripe webhook endpoint
 * 
 * IMPORTANT: This route must use raw body parser!
 * See app.ts for raw body middleware configuration
 */
router.post('/webhook', async (req, res): Promise<void> => {
  const sig = req.headers['stripe-signature'];

  if (!sig) {
    logger.warn('Webhook received without signature');
    res.status(400).send('Missing signature');
    return;
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    logger.error('STRIPE_WEBHOOK_SECRET not configured');
    res.status(500).send('Webhook secret not configured');
    return;
  }

  try {
    // Verify webhook signature
    const event = getStripe().webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );

    logger.info('Stripe webhook received', {
      type: event.type,
      id: event.id
    });

    // Route credit-purchase checkout events to CreditService,
    // everything else to SubscriptionService.
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.metadata?.type === 'credit_purchase') {
        const { userId, packageId } = session.metadata;
        const result = await CreditService.purchaseCredits({
          userId,
          packageId,
          stripePaymentIntentId: session.payment_intent as string,
        });

        if (result.success) {
          logger.info('Credit purchase processed via unified webhook', {
            userId, packageId, credits: result.credits,
          });
        } else {
          logger.error('Credit purchase failed', {
            userId, packageId, error: result.error,
          });
        }

        res.json({ received: true });
        return;
      }

      // Handle top-up purchases
      if (session.metadata?.type === 'top_up') {
        const { userId, quantity, priceUsd } = session.metadata;
        const creditQuantity = parseInt(quantity, 10);

        const purchaseDate = new Date();
        const expiryDate = new Date(purchaseDate);
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);

        // Use transaction with pessimistic locking to prevent race conditions from duplicate webhooks
        const { UserCredits } = await import('../models/UserCredits');
        await AppDataSource.transaction(async (manager) => {
          const topUpRepo = manager.getRepository(CreditTopUp);
          const topUp = topUpRepo.create({
            userId,
            purchasedAmount: creditQuantity,
            remainingAmount: creditQuantity,
            priceUsd: parseFloat(priceUsd),
            stripePaymentIntentId: session.payment_intent as string,
            purchaseDate,
            expiryDate,
          });
          await topUpRepo.save(topUp);

          // Update user balance with row lock
          const creditsRepo = manager.getRepository(UserCredits);
          let credits = await creditsRepo.findOne({
            where: { userId },
            lock: { mode: 'pessimistic_write' },
          });

          if (!credits) {
            // Ensure credits row exists
            await CreditService.getOrCreateUserCredits(userId);
            credits = await creditsRepo.findOne({
              where: { userId },
              lock: { mode: 'pessimistic_write' },
            });
          }

          if (credits) {
            credits.balance += creditQuantity;
            await creditsRepo.save(credits);
          }
        });

        // Emit WebSocket update (outside transaction)
        try {
          const balance = await CreditService.getBalance(userId);
          emitToUser(userId, 'credit_balance_updated', {
            userId,
            balance: balance.total,
            daily: balance.daily,
            type: 'top_up_purchase',
            change: creditQuantity,
          });
        } catch (err) {
          logger.warn('Failed to emit top-up balance update', { userId });
        }

        logger.info('Top-up purchase processed', {
          userId,
          quantity: creditQuantity,
          priceUsd,
          expiryDate: expiryDate.toISOString(),
        });

        res.json({ received: true });
        return;
      }
    }

    // Record promo code redemption for subscription checkouts (T011)
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      // Only process subscription checkouts (not credit purchases or top-ups which are handled above)
      if (session.mode === 'subscription' && session.subscription) {
        try {
          // Retrieve the subscription to check for promotion code
          const stripe = getStripe();
          const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
          const discount = (subscription as any).discount || (subscription.discounts && subscription.discounts[0]);

          if (discount?.promotion_code) {
            const promoCodeStripeId = typeof discount.promotion_code === 'string'
              ? discount.promotion_code
              : discount.promotion_code.id;

            // Find our PromoCode by stripePromotionCodeId
            const { PromoCode } = await import('../models/PromoCode');
            const promoCodeRepo = AppDataSource.getRepository(PromoCode);
            const promoCode = await promoCodeRepo.findOne({
              where: { stripePromotionCodeId: promoCodeStripeId },
            });

            if (promoCode && session.metadata?.userId) {
              const prices: Record<string, Record<string, number>> = {
                starter: { monthly: 29, yearly: 290 },
                pro: { monthly: 79, yearly: 790 },
              };
              const planTier = session.metadata.planTier || 'starter';
              const billingPeriod = session.metadata.billingPeriod || 'monthly';
              const originalPrice = prices[planTier]?.[billingPeriod] || 0;
              let discountAmount = 0;

              if (promoCode.discountType === 'percentage') {
                discountAmount = Math.round((originalPrice * promoCode.discountValue) / 100 * 100) / 100;
              } else if (promoCode.discountType === 'fixed_amount') {
                discountAmount = Math.min(promoCode.discountValue, originalPrice);
              }

              await PromoCodeService.recordRedemption({
                promoCodeId: promoCode.id,
                userId: session.metadata.userId,
                planTier,
                billingPeriod,
                originalPrice,
                discountAmount,
                finalPrice: Math.max(0, originalPrice - discountAmount),
                stripeSubscriptionId: session.subscription as string,
                stripeCheckoutSessionId: session.id,
              });

              logger.info('Promo redemption recorded', {
                promoCode: promoCode.code,
                userId: session.metadata.userId,
                discountAmount,
              });
            }
          }
        } catch (promoErr: any) {
          // Don't fail the webhook if promo recording fails
          logger.warn('Failed to record promo redemption', { error: promoErr.message });
        }
      }
    }

    // All other events (subscriptions, invoices, etc.)
    await SubscriptionService.handleWebhook(event);

    res.json({ received: true });
  } catch (error: any) {
    logger.error('Webhook error', { error: error.message });
    res.status(400).send(`Webhook Error: ${error.message}`);
  }
});

/**
 * GET /api/billing/subscription/:workspaceId
 * Get subscription details
 */
router.get('/subscription/:workspaceId', validateUUID('workspaceId'), authenticate, async (req: AuthRequest, res): Promise<void> => {
  try {
    const { workspaceId } = req.params;

    const subscription = await SubscriptionService.getSubscription(req.userId!, workspaceId);

    if (!subscription) {
      // Return default free tier
      res.json({
        planTier: 'free',
        status: 'active',
        isManualSubscription: false,
      });
      return;
    }

    const isManual = !subscription.stripeCustomerId || subscription.stripeCustomerId.startsWith('manual_');

    res.json({
      ...subscription,
      isManualSubscription: isManual,
    });
  } catch (error: any) {
    logger.error('Get subscription error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/billing/cancel/:subscriptionId
 * Cancel subscription
 */
router.post('/cancel/:subscriptionId', validateUUID('subscriptionId'), authenticate, validateBody(cancelSubscriptionSchema), async (req: AuthRequest, res) => {
  try {
    const { subscriptionId } = req.params;
    const { immediately } = req.body;

    // Verify ownership: ensure the subscription belongs to the authenticated user
    const { AppDataSource } = await import('../config/database');
    const { Subscription } = await import('../models/Subscription');
    const sub = await AppDataSource.getRepository(Subscription).findOne({
      where: { id: subscriptionId },
      relations: ['user'],
    });

    if (!sub || sub.user.id !== req.userId) {
      res.status(403).json({ error: 'Access denied: subscription does not belong to you', code: 'FORBIDDEN' });
      return;
    }

    await SubscriptionService.cancelSubscription(subscriptionId, immediately || false);

    // Refresh subscription state after cancellation
    await AppDataSource.getRepository(Subscription).findOne({ where: { id: subscriptionId } });

    const accessEndsAt = immediately
      ? new Date()
      : sub?.currentPeriodEnd || null;

    res.json({
      success: true,
      message: immediately
        ? 'Subscription canceled. Access ends now.'
        : `Subscription will end on ${accessEndsAt ? accessEndsAt.toISOString().split('T')[0] : 'period end'}. You can reactivate anytime before then.`,
      subscription: {
        status: immediately ? 'canceled' : 'active',
        cancelAtPeriodEnd: !immediately,
        accessEndsAt,
        canReactivate: !immediately,
      },
    });
  } catch (error: any) {
    logger.error('Cancel subscription error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/billing/reactivate/:subscriptionId
 * Reactivate canceled subscription
 */
router.post('/reactivate/:subscriptionId', validateUUID('subscriptionId'), authenticate, async (req: AuthRequest, res) => {
  try {
    const { subscriptionId } = req.params;

    // Verify ownership: ensure the subscription belongs to the authenticated user
    const { AppDataSource } = await import('../config/database');
    const { Subscription } = await import('../models/Subscription');
    const sub = await AppDataSource.getRepository(Subscription).findOne({
      where: { id: subscriptionId },
      relations: ['user'],
    });

    if (!sub || sub.user.id !== req.userId) {
      res.status(403).json({ error: 'Access denied: subscription does not belong to you', code: 'FORBIDDEN' });
      return;
    }

    await SubscriptionService.reactivateSubscription(subscriptionId);

    res.json({
      success: true,
      message: 'Subscription reactivated successfully. Your plan will continue as normal.',
      subscription: {
        status: 'active',
        planTier: sub?.planTier || 'pro',
        cancelAtPeriodEnd: false,
        currentPeriodEnd: sub?.currentPeriodEnd || null,
      },
    });
  } catch (error: any) {
    logger.error('Reactivate subscription error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * GET /api/billing/payment-history/:workspaceId
 * Get payment history for workspace
 */
router.get('/payment-history/:workspaceId', validateUUID('workspaceId'), authenticate, async (req: AuthRequest, res): Promise<void> => {
  try {
    const { workspaceId } = req.params;

    const subscription = await SubscriptionService.getSubscription(req.userId!, workspaceId);

    if (!subscription || !subscription.stripeCustomerId) {
      res.json({ payments: [] });
      return;
    }

    // Handle manual subscriptions (no Stripe customer)
    if (subscription.stripeCustomerId.startsWith('manual_')) {
      res.json({ 
        payments: [],
        isManualSubscription: true,
        message: 'Payment history not available for manual subscriptions',
      });
      return;
    }

    const payments = await SubscriptionService.getPaymentHistory(subscription.stripeCustomerId);

    res.json({ payments });
  } catch (error: any) {
    logger.error('Get payment history error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * GET /api/billing/upcoming-invoice/:workspaceId
 * Get upcoming invoice for workspace
 */
router.get('/upcoming-invoice/:workspaceId', validateUUID('workspaceId'), authenticate, async (req: AuthRequest, res): Promise<void> => {
  try {
    const { workspaceId } = req.params;

    const subscription = await SubscriptionService.getSubscription(req.userId!, workspaceId);

    if (!subscription || !subscription.stripeSubscriptionId) {
      res.json({ upcomingInvoice: null });
      return;
    }

    // Handle manual subscriptions (no Stripe integration)
    if (subscription.stripeCustomerId?.startsWith('manual_')) {
      res.json({ 
        upcomingInvoice: null,
        isManualSubscription: true,
        message: 'Upcoming invoice not available for manual subscriptions',
      });
      return;
    }

    const upcomingInvoice = await SubscriptionService.getUpcomingInvoice(subscription.stripeSubscriptionId);

    res.json({ upcomingInvoice });
  } catch (error: any) {
    logger.error('Get upcoming invoice error', { error: error.message });
    res.status(500).json({ error: 'Billing operation failed', code: 'INTERNAL_ERROR' });
  }
});

/**
 * GET /api/billing/invoice-pdf/:invoiceId
 * Get invoice PDF URL
 */
router.get('/invoice-pdf/:invoiceId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { invoiceId } = req.params;

    // Verify the invoice belongs to the authenticated user via their Stripe customer ID
    const { Subscription } = await import('../models/Subscription');
    const userSub = await AppDataSource.getRepository(Subscription).findOne({
      where: { user: { id: req.userId! } },
    });

    if (!userSub) {
      res.status(403).json({ error: 'No subscription found for your account', code: 'FORBIDDEN' });
      return;
    }

    // Verify the invoice belongs to this customer via Stripe
    const stripe = getStripe();
    const invoice = await stripe.invoices.retrieve(invoiceId);
    if (invoice.customer !== userSub.stripeCustomerId) {
      res.status(403).json({ error: 'Access denied: invoice does not belong to you', code: 'FORBIDDEN' });
      return;
    }

    const pdfUrl = await SubscriptionService.getInvoicePdf(invoiceId);

    res.json({ pdfUrl });
  } catch (error: any) {
    logger.error('Get invoice PDF error', { error: error.message });
    res.status(500).json({ error: 'Failed to retrieve invoice PDF', code: 'INTERNAL_ERROR' });
  }
});

/**
 * GET /api/billing/usage/:workspaceId
 * @deprecated Use GET /api/usage/:workspaceId instead (canonical endpoint).
 * This stub proxies to the canonical route for backwards-compatibility.
 */
router.get('/usage/:workspaceId', validateUUID('workspaceId'), authenticate, async (req: AuthRequest, res) => {
  logger.warn('Deprecated /api/billing/usage called — migrate to /api/usage/:workspaceId');
  // Proxy: redirect clients to canonical endpoint
  res.redirect(307, `/api/usage/${req.params.workspaceId}`);
});

export default router;

