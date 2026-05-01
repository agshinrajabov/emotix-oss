import { z } from 'zod';

// POST /api/billing/create-checkout-session
export const createCheckoutSessionSchema = z.object({
  workspaceId: z.string().uuid(),
  planTier: z.enum(['starter', 'pro']),
  billingPeriod: z.enum(['monthly', 'yearly']),
});

// POST /api/billing/create-portal-session
export const createPortalSessionSchema = z.object({
  workspaceId: z.string().uuid(),
});

// POST /api/credits/purchase
export const creditPurchaseSchema = z.object({
  packageId: z.string().min(1),
});

// POST /api/credits/top-up
export const creditTopUpSchema = z.object({
  quantity: z.number().refine((v) => [25, 50, 75, 100].includes(v), {
    message: 'Quantity must be 25, 50, 75, or 100',
  }),
});

// POST /api/credits/auto-refill
export const autoRefillSchema = z.object({
  enabled: z.boolean(),
  threshold: z.number().int().min(0).optional(),
  packageId: z.string().nullable().optional(),
});

// POST /api/billing/cancel/:subscriptionId
export const cancelSubscriptionSchema = z.object({
  immediately: z.boolean().optional().default(false),
});
