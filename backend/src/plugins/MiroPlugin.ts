import { BaseIntegrationPlugin } from './IntegrationPlugin';
import { z } from 'zod';
import axios from 'axios';
import { logger } from '../config/logger';

// 🔥 LOCAL TOOL HELPER: Replaces SDK tool()
function tool<T extends z.ZodType>(config: {
  name: string;
  description: string;
  parameters: T;
  execute: (args: z.infer<T>) => Promise<any>;
}) {
  return {
    type: 'function' as const,
    function: {
      name: config.name,
      description: config.description,
      parameters: zodToJsonSchema(config.parameters),
    },
    execute: config.execute,
  };
}

function zodToJsonSchema(schema: z.ZodType): any {
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape();
    const properties: Record<string, any> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      properties[key] = zodTypeToJsonSchema(value as z.ZodType);
      if (!(value instanceof z.ZodOptional)) required.push(key);
    }
    return { type: 'object', properties, required: required.length > 0 ? required : undefined };
  }
  return { type: 'object', properties: {} };
}

function zodTypeToJsonSchema(zodType: z.ZodType): any {
  if (zodType instanceof z.ZodString) return { type: 'string', description: (zodType._def as any).description };
  if (zodType instanceof z.ZodNumber) return { type: 'number' };
  if (zodType instanceof z.ZodArray) return { type: 'array', items: zodTypeToJsonSchema(zodType._def.type) };
  if (zodType instanceof z.ZodEnum) return { type: 'string', enum: zodType._def.values };
  if (zodType instanceof z.ZodOptional) return zodTypeToJsonSchema(zodType._def.innerType);
  if (zodType instanceof z.ZodDefault) { const inner = zodTypeToJsonSchema(zodType._def.innerType); inner.default = zodType._def.defaultValue(); return inner; }
  return { type: 'string' };
}

/**
 * Miro Integration Plugin
 * Provides tools for agents to collaborate on Miro boards (user journey maps, wireframes, etc.)
 */
export class MiroPlugin extends BaseIntegrationPlugin {
  readonly type = 'miro';
  readonly name = 'Miro';
  readonly version = '1.0.0';

  private accessToken?: string;
  private boardId?: string;

  async initialize(integration: any): Promise<void> {
    await super.initialize(integration);
    this.accessToken = this.getConfig('accessToken');
    this.boardId = this.getConfig('boardId');
  }

  validateConfig(config: Record<string, any>): boolean {
    return !!(config.accessToken && typeof config.accessToken === 'string');
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await axios.get('https://api.miro.com/v2/boards', {
        headers: { Authorization: `Bearer ${this.accessToken}` },
        params: { limit: 1 },
      });
      return response.status === 200;
    } catch (error) {
      logger.error('Miro connection test failed', { error });
      return false;
    }
  }

  getTools() {
    const accessToken = this.accessToken;
    const boardId = this.boardId;

    return [
      // Create sticky note
      tool({
        name: 'create_miro_sticky',
        description: 'Create a sticky note on a Miro board (useful for brainstorming, insights, user feedback)',
        parameters: z.object({
          content: z.string().describe('Text content of the sticky note'),
          color: z.enum(['yellow', 'blue', 'green', 'pink', 'violet']).default('yellow'),
          position: z.object({
            x: z.number().describe('X coordinate'),
            y: z.number().describe('Y coordinate'),
          }).optional(),
        }),
        execute: async ({ content, color, position }) => {
          try {
            logger.info('Creating Miro sticky note', { boardId, content, color });

            const response = await axios.post(
              `https://api.miro.com/v2/boards/${boardId}/sticky_notes`,
              {
                data: {
                  content,
                  shape: 'square',
                },
                style: {
                  fillColor: color,
                },
                position: position || { x: 0, y: 0 },
              },
              {
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
              }
            );

            return {
              success: true,
              stickyNote: response.data,
              message: 'Sticky note created successfully',
            };
          } catch (error: any) {
            logger.error('Failed to create Miro sticky note', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Get board items
      tool({
        name: 'get_miro_board_items',
        description: 'Get all items from a Miro board',
        parameters: z.object({
          type: z.enum(['sticky_note', 'shape', 'text', 'image', 'frame']).optional(),
        }),
        execute: async ({ type }) => {
          try {
            logger.info('Fetching Miro board items', { boardId, type });

            const params: any = { limit: 50 };
            if (type) params.type = type;

            const response = await axios.get(
              `https://api.miro.com/v2/boards/${boardId}/items`,
              {
                headers: { Authorization: `Bearer ${accessToken}` },
                params,
              }
            );

            return {
              success: true,
              items: response.data.data,
              total: response.data.total,
              message: `Retrieved ${response.data.data.length} items`,
            };
          } catch (error: any) {
            logger.error('Failed to fetch Miro board items', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Create frame (user journey, wireframe section)
      tool({
        name: 'create_miro_frame',
        description: 'Create a frame on the Miro board to organize content (e.g., User Journey Map, Wireframe section)',
        parameters: z.object({
          title: z.string().describe('Frame title'),
          width: z.number().default(800),
          height: z.number().default(600),
          position: z.object({
            x: z.number(),
            y: z.number(),
          }).optional(),
        }),
        execute: async ({ title, width, height, position }) => {
          try {
            logger.info('Creating Miro frame', { boardId, title });

            const response = await axios.post(
              `https://api.miro.com/v2/boards/${boardId}/frames`,
              {
                data: {
                  title,
                  type: 'freeform',
                },
                geometry: {
                  width,
                  height,
                },
                position: position || { x: 0, y: 0 },
              },
              {
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
              }
            );

            return {
              success: true,
              frame: response.data,
              message: `Frame "${title}" created successfully`,
            };
          } catch (error: any) {
            logger.error('Failed to create Miro frame', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Add image/screenshot
      tool({
        name: 'add_miro_image',
        description: 'Add an image to the Miro board (wireframes, mockups, user research photos)',
        parameters: z.object({
          imageUrl: z.string().describe('URL of the image to add'),
          title: z.string().optional(),
          position: z.object({
            x: z.number(),
            y: z.number(),
          }).optional(),
        }),
        execute: async ({ imageUrl, title, position }) => {
          try {
            logger.info('Adding image to Miro board', { boardId, imageUrl });

            const response = await axios.post(
              `https://api.miro.com/v2/boards/${boardId}/images`,
              {
                data: {
                  url: imageUrl,
                  title,
                },
                position: position || { x: 0, y: 0 },
              },
              {
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
              }
            );

            return {
              success: true,
              image: response.data,
              message: 'Image added successfully',
            };
          } catch (error: any) {
            logger.error('Failed to add image to Miro', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),
    ];
  }
}

