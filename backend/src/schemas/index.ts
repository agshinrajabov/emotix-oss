import { z } from 'zod';

/**
 * Validation Schemas using Zod
 */

// Auth Schemas
export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

// Workspace Schemas
export const createWorkspaceSchema = z.object({
  name: z.string().min(1, 'Workspace name is required').max(255),
  description: z.string().max(1000).optional(),
  backgroundTheme: z.string().default('default-office'),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional().nullable(),
  backgroundTheme: z.string().optional(),
});

// Agent Schemas
export const avatarConfigSchema = z.object({
  baseType: z.string(),
  skinTone: z.string(),
  hairStyle: z.string(),
  hairColor: z.string(),
  outfit: z.string(),
  accessories: z.array(z.string()),
});

export const positionSchema = z.object({
  x: z.number(),
  y: z.number(),
  rotation: z.number().min(0).max(360),
});

export const personalityTraitsSchema = z.object({
  communicationStyle: z.enum(['formal', 'casual', 'friendly']),
  decisionMaking: z.enum(['data-driven', 'intuitive', 'collaborative']),
  workStyle: z.enum(['fast', 'thorough', 'creative']),
});

export const createAgentSchema = z.object({
  name: z.string().min(1, 'Agent name is required').max(100),
  role: z.string().min(1, 'Role is required'),
  seniorityLevel: z.enum(['junior', 'mid', 'senior', 'lead']),
  avatarConfig: avatarConfigSchema,
  position: positionSchema,
  personalityTraits: personalityTraitsSchema,
  reportsTo: z.string().uuid().optional().nullable(),
  llmModel: z.string().default('gpt-4o-mini'),
  temperature: z.number().min(0).max(2).default(0.7),
  skills: z.array(z.string()).default([]),
});

export const updateAgentSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  avatarConfig: avatarConfigSchema.optional(),
  personalityTraits: personalityTraitsSchema.optional(),
  status: z.string().optional(),
});

export const updateAgentPositionSchema = z.object({
  x: z.number(),
  y: z.number(),
  rotation: z.number().min(0).max(360),
});

// Project Schemas
export const createProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1, 'Project name is required').max(255),
  description: z.string().max(50000).optional(),
  deadline: z.preprocess(
    (val) => {
      // Handle empty values
      if (val === '' || val === null || val === undefined) return undefined;
      
      // If it's already a valid ISO string, return it
      if (typeof val === 'string' && val.includes('T')) {
        // Check if it's datetime-local format (YYYY-MM-DDTHH:mm) without seconds
        if (val.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) {
          // Add seconds to make it valid ISO
          return val + ':00.000Z';
        }
        // If it already has timezone or seconds, return as is
        return val;
      }
      return val;
    },
    z.string().datetime().optional()
  ),
});

export const updateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(50000).optional().nullable(),
  status: z.enum(['active', 'completed', 'on_hold', 'cancelled']).optional(),
  deadline: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return undefined;
      if (typeof val === 'string' && val.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) {
        return val + ':00.000Z';
      }
      return val;
    },
    z.string().datetime().optional().nullable()
  ),
});

// Task Schemas
export const createTaskSchema = z.object({
  title: z.string().min(1, 'Task title is required').max(255),
  description: z.string().max(50000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assignedToId: z.string().uuid().optional().nullable(),
  deadline: z.preprocess(
    (val) => {
      // Handle empty values
      if (val === '' || val === null || val === undefined) return undefined;
      
      // If it's datetime-local format (YYYY-MM-DDTHH:mm)
      if (typeof val === 'string' && val.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) {
        // Add seconds to make it valid ISO
        return val + ':00.000Z';
      }
      return val;
    },
    z.string().datetime().optional()
  ),
});

export const updateTaskSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(50000).optional().nullable(),
  status: z.enum(['pending', 'in_progress', 'completed', 'blocked']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assignedToId: z.string().uuid().optional().nullable(),
  deadline: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return undefined;
      if (typeof val === 'string' && val.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) {
        return val + ':00.000Z';
      }
      return val;
    },
    z.string().datetime().optional().nullable()
  ),
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed', 'blocked']),
});

// Message Schemas
export const sendMessageSchema = z.object({
  receiverId: z.string().uuid(),
  content: z.string().min(1, 'Message content is required'),
  type: z.string().default('message'),
});

// UUID validation helper
export const uuidSchema = z.object({
  id: z.string().uuid(),
});

// Export types
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type CreateAgentInput = z.infer<typeof createAgentSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

