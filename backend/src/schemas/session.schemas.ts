import { z } from 'zod';

export const CreateSessionSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  idea: z.string().min(1).max(5000).optional(),
});

export const SendMessageSchema = z.object({
  content: z.string().min(1).max(10000),
  mentions: z
    .object({
      agents: z.array(
        z.object({
          agentId: z.string().uuid(),
          agentName: z.string(),
        })
      ),
      projects: z.array(
        z.object({
          projectId: z.string().uuid(),
          projectName: z.string(),
        })
      ),
    })
    .optional(),
  targetAgentIds: z.array(z.string().uuid()).optional(),
  referencedProjectIds: z.array(z.string().uuid()).optional(),
  skipClarification: z.boolean().optional(),
  gaContext: z.boolean().optional(),
  jiraContext: z.boolean().optional(),
  metaAdsContext: z.boolean().optional(),
  narrowScope: z.boolean().optional(),
  targetCardType: z.string().optional(),
  displayContent: z.string().max(500).optional(),
});

export const UpdateCardSchema = z.object({
  cardData: z.record(z.unknown()),
});

export const renameSessionSchema = z.object({
  name: z.string().min(1, 'Session name is required').max(100, 'Name must be 100 characters or less').trim(),
});

export type CreateSessionDto = z.infer<typeof CreateSessionSchema>;
export type SendMessageDto = z.infer<typeof SendMessageSchema>;
export type UpdateCardDto = z.infer<typeof UpdateCardSchema>;
export type RenameSessionDto = z.infer<typeof renameSessionSchema>;
