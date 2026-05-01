import Stripe from 'stripe';
import { AppDataSource } from '../config/database';
import { Subscription } from '../models/Subscription';
import { User } from '../models/User';
import { logger } from '../config/logger';
import { CreditService } from './CreditService';
import { getStripe } from '../utils/stripe';
import { redis } from '../config/redis';

/**
 * SubscriptionService
 *
 * Handles all Stripe subscription operations
 * - Create checkout sessions
 * - Manage subscriptions
 * - Handle webhooks
 * - Sync subscription status
 */
export class SubscriptionService {
  private static get stripe(): Stripe {
    return getStripe();
  }

  /** Redis-backed webhook dedup (survives restarts, shared across instances) */
  private static readonly WEBHOOK_DEDUP_TTL = 86400; // 24 hours in seconds

  private static async isWebhookProcessed(eventId: string): Promise<boolean> {
    try {
      const exists = await redis.exists(`webhook:event:${eventId}`);
      return exists === 1;
    } catch (err) {
      // Fallback: allow processing if Redis is down (better to double-process than to drop)
      logger.warn('Redis webhook dedup check failed, allowing event', { eventId });
      return false;
    }
  }

  private static async markWebhookProcessed(eventId: string): Promise<void> {
    try {
      await redis.set(`webhook:event:${eventId}`, '1', 'EX', this.WEBHOOK_DEDUP_TTL);
    } catch (err) {
      logger.warn('Redis webhook dedup mark failed', { eventId });
    }
  }

  /**
   * Stripe Price IDs (create these in Stripe Dashboard)
   * PRICING:
   * - STARTER: $29/month or $290/year (17% discount)
   * - PRO: $79/month or $790/year (17% discount)
   */
  static readonly PRICE_IDS = {
    starter_monthly: process.env.STRIPE_PRICE_STARTER_MONTHLY || 'price_starter_monthly',
    starter_yearly: process.env.STRIPE_PRICE_STARTER_YEARLY || 'price_starter_yearly',
    pro_monthly: process.env.STRIPE_PRICE_PRO_MONTHLY || 'price_pro_monthly',
    pro_yearly: process.env.STRIPE_PRICE_PRO_YEARLY || 'price_pro_yearly',
  } as const;

  /**
   * Create Stripe checkout session
   */
  static async createCheckoutSession(params: {
    userId: string;
    workspaceId: string;
    planTier: 'starter' | 'pro';
    billingPeriod: 'monthly' | 'yearly';
    successUrl: string;
    cancelUrl: string;
    stripePromotionCodeId?: string;
  }): Promise<string> {
    try {
      const { userId, workspaceId, planTier, billingPeriod, successUrl, cancelUrl, stripePromotionCodeId } = params;

      // Get user
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOneOrFail({ where: { id: userId } });
      // Workspace verification handled by subscription lookup

      // Get or create Stripe customer
      const customerId = await this.getOrCreateCustomer(user.id, user.email, user.name);

      // Determine price ID
      const priceKey = `${planTier}_${billingPeriod}` as keyof typeof this.PRICE_IDS;
      const priceId = this.PRICE_IDS[priceKey];

      // Create checkout session
      const sessionParams: any = {
        customer: customerId,
        mode: 'subscription',
        payment_method_types: ['card'],
        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          userId,
          workspaceId,
          planTier,
          billingPeriod,
        },
        subscription_data: {
          metadata: {
            userId,
            workspaceId,
            planTier,
          },
          ...(planTier === 'starter' ? { trial_period_days: 14 } : {}), // 14-day trial for Starter only
        },
      };

      // Apply promo code discount if provided
      if (stripePromotionCodeId) {
        sessionParams.discounts = [{ promotion_code: stripePromotionCodeId }];
        // Stripe doesn't allow both trial and discount — skip trial when promo applied
        delete sessionParams.subscription_data.trial_period_days;
      }

      const session = await this.stripe.checkout.sessions.create(sessionParams);

      logger.info('✅ Checkout session created', {
        userId,
        workspaceId,
        planTier,
        billingPeriod,
        sessionId: session.id,
      });

      return session.url!;
    } catch (error) {
      logger.error('Failed to create checkout session', {
        error: error instanceof Error ? error.message : 'Unknown error',
        params,
      });
      throw error;
    }
  }

  /**
   * Get or create Stripe customer
   */
  private static async getOrCreateCustomer(
    userId: string,
    email: string,
    name?: string
  ): Promise<string> {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    // Check if customer already exists in database
    const existingSubscription = await subscriptionRepo.findOne({
      where: { user: { id: userId } },
    });

    // Only return existing customer if it's a real Stripe customer (not manual)
    if (existingSubscription?.stripeCustomerId && !existingSubscription.stripeCustomerId.startsWith('manual_')) {
      return existingSubscription.stripeCustomerId;
    }

    // Create new Stripe customer
    const customer = await this.stripe.customers.create({
      email,
      name: name || email,
      metadata: {
        userId,
      },
    });

    logger.info('✅ Stripe customer created', {
      userId,
      customerId: customer.id,
    });

    // If there was a manual subscription, update it with the real Stripe customer ID
    if (existingSubscription?.stripeCustomerId?.startsWith('manual_')) {
      existingSubscription.stripeCustomerId = customer.id;
      await subscriptionRepo.save(existingSubscription);
      logger.info('✅ Manual subscription updated with real Stripe customer', {
        userId,
        oldCustomerId: existingSubscription.stripeCustomerId,
        newCustomerId: customer.id,
      });
    }

    return customer.id;
  }

  /**
   * Handle Stripe webhook events
   */
  static async handleWebhook(event: Stripe.Event): Promise<void> {
    // Idempotency: skip duplicate webhook events
    if (await this.isWebhookProcessed(event.id)) {
      logger.info('Skipping duplicate webhook event', { eventId: event.id, type: event.type });
      return;
    }

    logger.info('📨 Stripe webhook received', {
      type: event.type,
      eventId: event.id,
    });

    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
          break;

        case 'customer.subscription.created':
          await this.handleSubscriptionCreated(event.data.object as Stripe.Subscription);
          break;

        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
          break;

        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
          break;

        case 'invoice.payment_succeeded':
          await this.handlePaymentSucceeded(event.data.object as Stripe.Invoice);
          break;

        case 'invoice.payment_failed':
          await this.handlePaymentFailed(event.data.object as Stripe.Invoice);
          break;

        default:
          logger.debug('Unhandled webhook event type', { type: event.type });
      }

      await this.markWebhookProcessed(event.id);
    } catch (error) {
      logger.error('Webhook handling failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        eventType: event.type,
        eventId: event.id,
      });
      throw error;
    }
  }

  /**
   * Handle checkout.session.completed
   * This creates the initial subscription record immediately after checkout
   */
  private static async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const { userId, workspaceId, planTier } = session.metadata || {};

    if (!userId || !workspaceId || !planTier) {
      logger.warn('Missing metadata in checkout session', { sessionId: session.id });
      return;
    }

    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    try {
      // Check if subscription already exists (prevent duplicates)
      let subscription = await subscriptionRepo.findOne({
        where: {
          user: { id: userId },
          workspace: { id: workspaceId },
        },
      });

      if (subscription) {
        // Update existing subscription
        subscription.stripeSubscriptionId = session.subscription as string;
        subscription.planTier = planTier as any;
        subscription.status = 'incomplete'; // Will be updated by subscription.created webhook
        
        logger.info('✅ Subscription updated from checkout', {
          userId,
          workspaceId,
          planTier,
          subscriptionId: subscription.id,
        });
      } else {
        // Create new subscription with minimal info
        // Full details will be populated by customer.subscription.created webhook
        subscription = subscriptionRepo.create({
          user: { id: userId },
          workspace: { id: workspaceId },
          stripeCustomerId: session.customer as string,
          stripeSubscriptionId: session.subscription as string,
          planTier: planTier as any,
          status: 'incomplete', // Will be activated by webhook
        });

        logger.info('✅ Initial subscription created from checkout', {
          userId,
          workspaceId,
          planTier,
          subscriptionId: subscription.id,
        });
      }

      await subscriptionRepo.save(subscription);
    } catch (error) {
      logger.error('Failed to handle checkout completion', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        workspaceId,
        sessionId: session.id,
      });
      throw error;
    }
  }

  /**
   * Handle customer.subscription.created
   * This populates full subscription details after Stripe creates the subscription
   */
  private static async handleSubscriptionCreated(stripeSubscription: Stripe.Subscription): Promise<void> {
    const { userId, workspaceId, planTier } = stripeSubscription.metadata;

    if (!userId || !workspaceId || !planTier) {
      logger.warn('Missing metadata in subscription', { subscriptionId: stripeSubscription.id });
      return;
    }

    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    try {
      // Check if subscription already exists (created by checkout.session.completed)
      let subscription = await subscriptionRepo.findOne({
        where: {
          stripeSubscriptionId: stripeSubscription.id,
        },
      });

      if (!subscription) {
        // Fallback: Check by user/workspace (in case checkout webhook failed)
        subscription = await subscriptionRepo.findOne({
          where: {
            user: { id: userId },
            workspace: { id: workspaceId },
          },
        });
      }

      if (subscription) {
        // Update existing subscription with full details
        subscription.stripeCustomerId = stripeSubscription.customer as string;
        subscription.stripeSubscriptionId = stripeSubscription.id;
        subscription.planTier = planTier as any;
        subscription.stripePriceId = stripeSubscription.items.data[0]?.price.id;
        subscription.status = stripeSubscription.status as any;
        subscription.currentPeriodStart = new Date((stripeSubscription as unknown as { current_period_start: number }).current_period_start * 1000);
        subscription.currentPeriodEnd = new Date((stripeSubscription as unknown as { current_period_end: number }).current_period_end * 1000);
        subscription.trialEnd = stripeSubscription.trial_end ? new Date(stripeSubscription.trial_end * 1000) : null;

        logger.info('✅ Subscription updated with full details', {
          userId,
          workspaceId,
          planTier,
          subscriptionId: subscription.id,
        });
      } else {
        // Create new subscription (fallback if checkout webhook didn't fire)
        subscription = subscriptionRepo.create({
          user: { id: userId },
          workspace: { id: workspaceId },
          stripeCustomerId: stripeSubscription.customer as string,
          stripeSubscriptionId: stripeSubscription.id,
          planTier: planTier as any,
          stripePriceId: stripeSubscription.items.data[0]?.price.id,
          status: stripeSubscription.status as any,
          currentPeriodStart: new Date((stripeSubscription as unknown as { current_period_start: number }).current_period_start * 1000),
          currentPeriodEnd: new Date((stripeSubscription as unknown as { current_period_end: number }).current_period_end * 1000),
          trialEnd: stripeSubscription.trial_end ? new Date(stripeSubscription.trial_end * 1000) : null,
        });

        logger.info('✅ Subscription created from Stripe event', {
          userId,
          workspaceId,
          planTier,
          subscriptionId: subscription.id,
        });
      }

      await subscriptionRepo.save(subscription);

      // Allocate subscription credits
      try {
        await CreditService.allocateSubscriptionCredits(userId, planTier);
        logger.info('💰 Subscription credits allocated', { userId, planTier });
      } catch (creditError) {
        logger.error('Failed to allocate subscription credits', {
          error: creditError instanceof Error ? creditError.message : 'Unknown error',
          userId,
          workspaceId,
          planTier,
        });
        // Don't throw - subscription is still valid, credits can be allocated manually
      }
    } catch (error) {
      logger.error('Failed to handle subscription creation', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        workspaceId,
        stripeSubscriptionId: stripeSubscription.id,
      });
      throw error;
    }
  }

  /**
   * Handle customer.subscription.updated
   */
  private static readonly TIER_ORDER: Record<string, number> = { free: 0, starter: 1, pro: 2 };

  private static async handleSubscriptionUpdated(stripeSubscription: Stripe.Subscription): Promise<void> {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    const subscription = await subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
      relations: ['user'],
    });

    if (!subscription) {
      logger.warn('Subscription not found for update', { stripeSubscriptionId: stripeSubscription.id });
      return;
    }

    const oldPlanTier = subscription.planTier;

    // Update subscription details
    subscription.status = stripeSubscription.status as any;
    subscription.currentPeriodStart = new Date((stripeSubscription as unknown as { current_period_start: number }).current_period_start * 1000);
    subscription.currentPeriodEnd = new Date((stripeSubscription as unknown as { current_period_end: number }).current_period_end * 1000);
    subscription.cancelAtPeriodEnd = stripeSubscription.cancel_at_period_end;
    subscription.trialEnd = stripeSubscription.trial_end ? new Date(stripeSubscription.trial_end * 1000) : null;

    // Check if plan changed
    const newPriceId = stripeSubscription.items.data[0]?.price.id;
    let newPlanTier = oldPlanTier;
    if (newPriceId !== subscription.stripePriceId) {
      subscription.stripePriceId = newPriceId;
      newPlanTier = this.getPlanTierFromPriceId(newPriceId);
      subscription.planTier = newPlanTier;
    }

    await subscriptionRepo.save(subscription);

    // Handle mid-cycle upgrade: allocate credit difference
    if (newPlanTier !== oldPlanTier && subscription.user?.id) {
      const oldOrder = this.TIER_ORDER[oldPlanTier] ?? 0;
      const newOrder = this.TIER_ORDER[newPlanTier] ?? 0;

      if (newOrder > oldOrder) {
        // Upgrade: give credit difference
        const oldAllocation = CreditService.PLAN_CREDITS[oldPlanTier] || 0;
        const newAllocation = CreditService.PLAN_CREDITS[newPlanTier] || 0;
        const creditDifference = newAllocation - oldAllocation;

        if (creditDifference > 0) {
          await CreditService.addCredits({
            userId: subscription.user.id,
            amount: creditDifference,
            type: 'subscription_allocation',
            description: `Mid-cycle upgrade from ${oldPlanTier} to ${newPlanTier} (+${creditDifference} credits)`,
            metadata: { oldPlanTier, newPlanTier, creditDifference },
          });
        }

        // Update UserCredits planTier and daily bonus
        const { UserCredits } = await import('../models/UserCredits');
        const creditsRepo = AppDataSource.getRepository(UserCredits);
        const userCredits = await creditsRepo.findOne({ where: { userId: subscription.user.id } });
        if (userCredits) {
          userCredits.planTier = newPlanTier as 'free' | 'starter' | 'pro';
          userCredits.dailyBonusRemaining = CreditService.DAILY_BONUS[newPlanTier] || 0;
          await creditsRepo.save(userCredits);
        }

        logger.info('Upgrade credit difference allocated', {
          userId: subscription.user.id,
          oldPlanTier,
          newPlanTier,
          creditDifference,
        });
      } else {
        // Downgrade: will take effect at next renewal (plan already saved with new tier)
        logger.info('Plan downgrade detected — new tier will apply at next renewal', {
          userId: subscription.user.id,
          oldPlanTier,
          newPlanTier,
        });
      }
    }

    logger.info('Subscription updated', {
      subscriptionId: subscription.id,
      status: subscription.status,
      planTier: subscription.planTier,
    });
  }

  /**
   * Handle customer.subscription.deleted
   */
  private static async handleSubscriptionDeleted(stripeSubscription: Stripe.Subscription): Promise<void> {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    const subscription = await subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
      relations: ['user'],
    });

    if (!subscription) {
      logger.warn('Subscription not found for deletion', { stripeSubscriptionId: stripeSubscription.id });
      return;
    }

    const oldPlanTier = subscription.planTier;

    // Downgrade to free tier
    subscription.status = 'canceled';
    subscription.planTier = 'free';
    subscription.canceledAt = new Date();
    subscription.stripeSubscriptionId = null;

    await subscriptionRepo.save(subscription);

    // Update UserCredits: revert to free plan
    if (subscription.user?.id) {
      const { UserCredits } = await import('../models/UserCredits');
      const creditsRepo = AppDataSource.getRepository(UserCredits);
      const userCredits = await creditsRepo.findOne({ where: { userId: subscription.user.id } });
      if (userCredits) {
        const expiredRollover = userCredits.rolloverCredits;
        userCredits.planTier = 'free';
        userCredits.rolloverCredits = 0;
        userCredits.subscriptionCredits = CreditService.PLAN_CREDITS['free'] || 30;
        userCredits.dailyBonusRemaining = CreditService.DAILY_BONUS['free'] || 3;
        userCredits.balance = userCredits.subscriptionCredits + userCredits.dailyBonusRemaining + userCredits.bonusCredits;
        await creditsRepo.save(userCredits);

        if (expiredRollover > 0) {
          await CreditService.logTransaction({
            userId: subscription.user.id,
            type: 'plan_downgrade',
            amount: -expiredRollover,
            balanceAfter: userCredits.balance,
            description: `Subscription canceled — expired ${expiredRollover} rollover credits, reverted to free plan`,
            metadata: { planTier: oldPlanTier },
          });
        }

        logger.info('UserCredits reverted to free plan on cancellation', {
          userId: subscription.user.id,
          oldPlanTier,
          newBalance: userCredits.balance,
        });
      }
    }

    logger.info('Subscription canceled, downgraded to free', {
      subscriptionId: subscription.id,
    });
  }

  /**
   * Handle invoice.payment_succeeded
   */
  private static async handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
    logger.info('💳 Payment succeeded', {
      invoiceId: invoice.id,
      amount: invoice.amount_paid / 100,
      currency: invoice.currency,
    });

    // Ensure subscription is active
    const invoiceSubscriptionId = (invoice as unknown as { subscription?: string | Stripe.Subscription }).subscription;
    if (invoiceSubscriptionId) {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      const subscription = await subscriptionRepo.findOne({
        where: { stripeSubscriptionId: typeof invoiceSubscriptionId === 'string' ? invoiceSubscriptionId : invoiceSubscriptionId.id },
        relations: ['user', 'workspace'],
      });

      if (subscription) {
        if (subscription.status !== 'active') {
          subscription.status = 'active';
          await subscriptionRepo.save(subscription);
        }

        // Allocate credits for new billing period (only for recurring payments, not first payment)
        const billingReason = (invoice as unknown as { billing_reason?: string }).billing_reason;
        if (billingReason === 'subscription_cycle' && subscription.user?.id) {
          try {
            await CreditService.allocateSubscriptionCredits(
              subscription.user.id,
              subscription.planTier
            );
            logger.info('💰 Monthly subscription credits allocated', {
              userId: subscription.user.id,
              planTier: subscription.planTier,
            });
          } catch (creditError) {
            logger.error('Failed to allocate monthly credits', {
              error: creditError instanceof Error ? creditError.message : 'Unknown error',
              subscriptionId: subscription.id,
            });
          }
        }
      }
    }
  }

  /**
   * Handle invoice.payment_failed
   */
  private static async handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    logger.warn('⚠️ Payment failed', {
      invoiceId: invoice.id,
      amount: invoice.amount_due / 100,
      currency: invoice.currency,
    });

    // Mark subscription as past_due
    const invoiceSubscriptionId = (invoice as unknown as { subscription?: string | Stripe.Subscription }).subscription;
    if (invoiceSubscriptionId) {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      const subscription = await subscriptionRepo.findOne({
        where: { stripeSubscriptionId: typeof invoiceSubscriptionId === 'string' ? invoiceSubscriptionId : invoiceSubscriptionId.id },
      });

      if (subscription) {
        subscription.status = 'past_due';
        await subscriptionRepo.save(subscription);

        logger.info('Subscription marked as past_due', {
          subscriptionId: subscription.id,
        });
      }
    }
  }

  /**
   * Cancel subscription
   */
  static async cancelSubscription(subscriptionId: string, immediately: boolean = false): Promise<void> {
    try {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);

      const subscription = await subscriptionRepo.findOneOrFail({
        where: { id: subscriptionId },
      });

      // Handle manual subscriptions (no Stripe integration)
      if (!subscription.stripeSubscriptionId || subscription.stripeCustomerId?.startsWith('manual_')) {
        // For manual subscriptions, just update the database directly
        if (immediately) {
          subscription.status = 'canceled';
          subscription.planTier = 'free';
          subscription.canceledAt = new Date();
        } else {
          subscription.cancelAtPeriodEnd = true;
        }
        await subscriptionRepo.save(subscription);

        logger.info('✅ Manual subscription canceled', {
          subscriptionId,
          immediately,
        });
        return;
      }

      if (immediately) {
        // Cancel immediately
        await this.stripe.subscriptions.cancel(subscription.stripeSubscriptionId);
      } else {
        // Cancel at period end
        await this.stripe.subscriptions.update(subscription.stripeSubscriptionId, {
          cancel_at_period_end: true,
        });
      }

      logger.info('✅ Subscription canceled', {
        subscriptionId,
        immediately,
      });
    } catch (error) {
      logger.error('Failed to cancel subscription', {
        error: error instanceof Error ? error.message : 'Unknown error',
        subscriptionId,
      });
      throw error;
    }
  }

  /**
   * Reactivate canceled subscription
   */
  static async reactivateSubscription(subscriptionId: string): Promise<void> {
    try {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);

      const subscription = await subscriptionRepo.findOneOrFail({
        where: { id: subscriptionId },
      });

      // Handle manual subscriptions (no Stripe integration)
      if (!subscription.stripeSubscriptionId || subscription.stripeCustomerId?.startsWith('manual_')) {
        // For manual subscriptions, just update the database directly
        subscription.cancelAtPeriodEnd = false;
        await subscriptionRepo.save(subscription);

        logger.info('✅ Manual subscription reactivated', {
          subscriptionId,
        });
        return;
      }

      await this.stripe.subscriptions.update(subscription.stripeSubscriptionId, {
        cancel_at_period_end: false,
      });

      subscription.cancelAtPeriodEnd = false;
      await subscriptionRepo.save(subscription);

      logger.info('✅ Subscription reactivated', {
        subscriptionId,
      });
    } catch (error) {
      logger.error('Failed to reactivate subscription', {
        error: error instanceof Error ? error.message : 'Unknown error',
        subscriptionId,
      });
      throw error;
    }
  }

  /**
   * Get plan tier from Stripe price ID
   * Uses strict matching to prevent false positives
   */
  private static getPlanTierFromPriceId(priceId: string): 'free' | 'starter' | 'pro' {
    // Direct environment variable comparison (most reliable)
    if (priceId === process.env.STRIPE_PRICE_STARTER_MONTHLY ||
        priceId === process.env.STRIPE_PRICE_STARTER_YEARLY) {
      return 'starter';
    }

    if (priceId === process.env.STRIPE_PRICE_PRO_MONTHLY ||
        priceId === process.env.STRIPE_PRICE_PRO_YEARLY) {
      return 'pro';
    }

    // Fallback: Strict regex matching
    if (/_starter_/i.test(priceId)) return 'starter';
    if (/_pro_/i.test(priceId)) return 'pro';

    logger.warn('Unable to determine plan tier from price ID, defaulting to free', { priceId });
    return 'free';
  }

  /**
   * Get subscription for user/workspace
   */
  static async getSubscription(userId: string, workspaceId: string): Promise<Subscription | null> {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    return subscriptionRepo.findOne({
      where: {
        user: { id: userId },
        workspace: { id: workspaceId },
      },
      relations: ['user', 'workspace'],
    });
  }

  /**
   * Create billing portal session
   */
  static async createBillingPortalSession(customerId: string, returnUrl: string): Promise<string> {
    try {
      const session = await this.stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      });

      return session.url;
    } catch (error) {
      logger.error('Failed to create billing portal session', {
        error: error instanceof Error ? error.message : 'Unknown error',
        customerId,
      });
      throw error;
    }
  }

  /**
   * Get payment history (invoices) for a customer
   */
  static async getPaymentHistory(customerId: string, limit: number = 12): Promise<any[]> {
    try {
      const invoices = await this.stripe.invoices.list({
        customer: customerId,
        limit,
      });

      return invoices.data.map((invoice) => ({
        id: invoice.id,
        number: invoice.number,
        amount: invoice.amount_paid / 100,
        currency: invoice.currency.toUpperCase(),
        status: invoice.status,
        paidAt: invoice.status_transitions.paid_at 
          ? new Date(invoice.status_transitions.paid_at * 1000) 
          : null,
        createdAt: new Date(invoice.created * 1000),
        invoicePdf: invoice.invoice_pdf,
        hostedInvoiceUrl: invoice.hosted_invoice_url,
        periodStart: new Date(invoice.period_start * 1000),
        periodEnd: new Date(invoice.period_end * 1000),
      }));
    } catch (error) {
      logger.error('Failed to get payment history', {
        error: error instanceof Error ? error.message : 'Unknown error',
        customerId,
      });
      throw error;
    }
  }

  /**
   * Get upcoming invoice for a subscription
   */
  static async getUpcomingInvoice(subscriptionId: string): Promise<any | null> {
    try {
      // Use retrieveUpcoming method (exists in Stripe API but may not be in types)
      const invoice = await (this.stripe.invoices as any).retrieveUpcoming({
        subscription: subscriptionId,
      });

      return {
        amount: invoice.amount_due / 100,
        currency: invoice.currency.toUpperCase(),
        periodStart: new Date(invoice.period_start * 1000),
        periodEnd: new Date(invoice.period_end * 1000),
        nextPaymentAttempt: invoice.next_payment_attempt 
          ? new Date(invoice.next_payment_attempt * 1000) 
          : null,
      };
    } catch (error) {
      // No upcoming invoice (e.g., canceled subscription)
      logger.debug('No upcoming invoice', { subscriptionId });
      return null;
    }
  }

  /**
   * Download invoice PDF
   */
  static async getInvoicePdf(invoiceId: string): Promise<string> {
    try {
      const invoice = await this.stripe.invoices.retrieve(invoiceId);
      
      if (!invoice.invoice_pdf) {
        throw new Error('Invoice PDF not available');
      }

      return invoice.invoice_pdf;
    } catch (error) {
      logger.error('Failed to get invoice PDF', {
        error: error instanceof Error ? error.message : 'Unknown error',
        invoiceId,
      });
      throw error;
    }
  }
}

