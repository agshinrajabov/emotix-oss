import { z } from 'zod';

// PATCH /api/superadmin/users/:userId/plan
export const updateUserPlanSchema = z.object({
  plan: z.enum(['free', 'starter', 'pro']),
});

// PATCH /api/superadmin/users/:userId/quota
export const updateUserQuotaSchema = z.object({
  dailyTokenLimit: z.number().int().min(0).optional(),
  monthlyTokenLimit: z.number().int().min(0).optional(),
  maxWorkspaces: z.number().int().min(1).optional(),
  maxProjectsPerWorkspace: z.number().int().min(1).optional(),
  maxAgentsPerWorkspace: z.number().int().min(1).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one quota field must be provided',
});

// PATCH /api/superadmin/users/:userId/status
export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

// PATCH /api/superadmin/users/:userId
export const updateUserSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
  role: z.enum(['user', 'admin', 'superadmin']).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
});

// POST /api/superadmin/announcements
export const createAnnouncementSchema = z.object({
  version: z.string().min(1).max(50),
  title: z.string().min(1).max(255),
  description: z.string().min(1),
  type: z.enum(['feature', 'improvement', 'bugfix', 'announcement']).optional(),
  imageUrl: z.string().url().optional().nullable(),
  isHighlight: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
});

// PUT /api/superadmin/announcements/:id
export const updateAnnouncementSchema = z.object({
  version: z.string().min(1).max(50).optional(),
  title: z.string().min(1).max(255).optional(),
  description: z.string().min(1).optional(),
  type: z.enum(['feature', 'improvement', 'bugfix', 'announcement']).optional(),
  imageUrl: z.string().url().optional().nullable(),
  isHighlight: z.boolean().optional(),
  isActive: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
});

// PUT /api/superadmin/settings/global
export const updateGlobalSettingsSchema = z.object({
  aiModelStrategy: z.enum(['gemini_primary', 'openai_primary', 'hybrid', 'cost_optimized']).optional(),
  qualityThreshold: z.union([z.number(), z.string()]).optional(),
  hybridConfig: z.object({
    geminiWeight: z.number().min(0).max(1).optional(),
    openaiWeight: z.number().min(0).max(1).optional(),
  }).optional(),
  featureToggles: z.record(z.boolean()).optional().nullable(),
  creditPricing: z.record(z.unknown()).optional().nullable(),
  maxAgentsPerMessage: z.number().int().min(1).max(10).optional(),
});

// PUT /api/superadmin/settings/credits
export const updateCreditSettingsSchema = z.object({
  baseCostPerCredit: z.number().positive().optional(),
  marginMultiplier: z.number().positive().optional(),
  freeMonthlyCredits: z.number().int().min(0).optional(),
  starterMonthlyCredits: z.number().int().min(0).optional(),
  proMonthlyCredits: z.number().int().min(0).optional(),
  freeDailyBonus: z.number().int().min(0).optional(),
  starterDailyBonus: z.number().int().min(0).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one credit setting must be provided',
});

// POST /api/superadmin/credits/adjust
export const adjustCreditsSchema = z.object({
  userId: z.string().uuid(),
  amount: z.union([z.number(), z.string()]).transform(Number),
  reason: z.string().min(1).max(500),
});

// WebSocket: update_agent_position
export const agentPositionSchema = z.object({
  agentId: z.string().uuid(),
  position: z.object({
    x: z.number(),
    y: z.number(),
    rotation: z.number().optional(),
  }),
});
