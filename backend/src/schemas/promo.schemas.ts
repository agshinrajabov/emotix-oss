import { z } from 'zod';

// POST /api/superadmin/promos — Create promo code
export const createPromoCodeSchema = z.object({
  code: z
    .string()
    .min(3, 'Code must be at least 3 characters')
    .max(50, 'Code must be at most 50 characters')
    .regex(/^[A-Za-z0-9_]+$/, 'Code must be alphanumeric (underscores allowed)')
    .transform((v) => v.toUpperCase()),
  discountType: z.enum(['percentage', 'fixed_amount', 'trial_extension']),
  discountValue: z.number().positive('Discount value must be positive'),
  discountDuration: z.enum(['once', 'repeating', 'forever']),
  durationInMonths: z
    .number()
    .int()
    .min(1)
    .max(36)
    .nullable()
    .optional()
    .default(null),
  expiresAt: z.string().datetime().nullable().optional().default(null),
  maxRedemptions: z.number().int().min(1).nullable().optional().default(null),
  maxPerUser: z.number().int().min(1).optional().default(1),
  channel: z.string().min(1).max(100),
  applicablePlans: z
    .array(z.enum(['starter', 'pro']))
    .nonempty('At least one plan must be selected')
    .optional()
    .default(['starter', 'pro']),
  notes: z.string().max(500).nullable().optional().default(null),
}).refine(
  (data) => {
    if (data.discountType === 'percentage' && data.discountValue > 100) {
      return false;
    }
    return true;
  },
  { message: 'Percentage discount cannot exceed 100', path: ['discountValue'] }
).refine(
  (data) => {
    if (data.discountDuration === 'repeating' && !data.durationInMonths) {
      return false;
    }
    return true;
  },
  { message: 'Duration in months is required for repeating discounts', path: ['durationInMonths'] }
);

// PATCH /api/superadmin/promos/:id — Update promo code (code field cannot be changed)
export const updatePromoCodeSchema = z.object({
  discountType: z.enum(['percentage', 'fixed_amount', 'trial_extension']).optional(),
  discountValue: z.number().positive().optional(),
  discountDuration: z.enum(['once', 'repeating', 'forever']).optional(),
  durationInMonths: z.number().int().min(1).max(36).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxRedemptions: z.number().int().min(1).nullable().optional(),
  maxPerUser: z.number().int().min(1).optional(),
  channel: z.string().min(1).max(100).optional(),
  applicablePlans: z.array(z.enum(['starter', 'pro'])).nonempty().optional(),
  notes: z.string().max(500).nullable().optional(),
});

// PATCH /api/superadmin/promos/:id/toggle — Toggle status
export const togglePromoStatusSchema = z.object({
  status: z.enum(['active', 'disabled']),
});

// POST /api/billing/validate-promo — User validates a promo code
export const validatePromoSchema = z.object({
  code: z
    .string()
    .min(1, 'Promo code is required')
    .max(50)
    .transform((v) => v.toUpperCase().trim()),
  planTier: z.enum(['starter', 'pro']),
  billingPeriod: z.enum(['monthly', 'yearly']),
});

// Extended checkout session schema (adds optional promoCode)
export const checkoutWithPromoSchema = z.object({
  workspaceId: z.string().uuid(),
  planTier: z.enum(['starter', 'pro']),
  billingPeriod: z.enum(['monthly', 'yearly']),
  promoCode: z
    .string()
    .max(50)
    .transform((v) => v.toUpperCase().trim())
    .optional(),
});

// GET /api/superadmin/promos/analytics — Analytics query params
export const promoAnalyticsQuerySchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  codeId: z.string().uuid().optional(),
});
