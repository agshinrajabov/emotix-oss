import Stripe from 'stripe';

let _stripe: Stripe | null = null;

/**
 * Shared Stripe client — lazy singleton.
 * Every module that needs Stripe should import { stripe } from this file.
 */
export function getStripe(): Stripe {
  if (!_stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error('STRIPE_SECRET_KEY not configured');
    }

    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-10-29.clover' as Stripe.LatestApiVersion,
      typescript: true,
    });
  }

  return _stripe;
}
