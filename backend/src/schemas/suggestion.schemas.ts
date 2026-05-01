import { z } from 'zod';

export const SuggestionItemSchema = z.object({
  text: z.string().min(3).max(200),
  rationale: z.string().min(3).max(500),
  category: z.enum(['strategic', 'tactical', 'analytical', 'creative']).optional(),
});

export const SuggestionResponseSchema = z.object({
  suggestions: z.array(SuggestionItemSchema).min(1).max(5),
});

export type SuggestionResponse = z.infer<typeof SuggestionResponseSchema>;
export type SuggestionItem = z.infer<typeof SuggestionItemSchema>;
