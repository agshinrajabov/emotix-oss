import { z } from 'zod';

export const ExportCardSchema = z.object({
  format: z.enum(['pdf', 'markdown', 'csv']),
});

export const ExportSessionSchema = z.object({
  format: z.enum(['pdf', 'markdown']),
});

export const ShareToggleSchema = z.object({
  enable: z.boolean().default(true),
});

// Response types
export type ExportCardInput = z.infer<typeof ExportCardSchema>;
export type ExportSessionInput = z.infer<typeof ExportSessionSchema>;
export type ShareToggleInput = z.infer<typeof ShareToggleSchema>;
