import { z } from 'zod';

export const ListSessionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['active', 'completed', 'on_hold', 'cancelled']).optional(),
  userId: z.string().uuid().optional(),
  search: z.string().max(100).optional(),
});

export const UserSessionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['active', 'completed', 'on_hold', 'cancelled']).optional(),
});

export type ListSessionsQuery = z.infer<typeof ListSessionsQuerySchema>;
export type UserSessionsQuery = z.infer<typeof UserSessionsQuerySchema>;
