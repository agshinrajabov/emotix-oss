import { BaseIntegrationPlugin } from './IntegrationPlugin';
import { z } from 'zod';
import axios from 'axios';
import { logger } from '../config/logger';

// 🔥 LOCAL TOOL HELPER: Replaces @openai/agents tool()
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
 * Figma Integration Plugin
 * Provides tools for agents to interact with Figma API
 */
export class FigmaPlugin extends BaseIntegrationPlugin {
  readonly type = 'figma';
  readonly name = 'Figma';
  readonly version = '1.0.0';

  private apiToken?: string;
  private teamId?: string;

  async initialize(integration: any): Promise<void> {
    await super.initialize(integration);
    this.apiToken = this.getConfig('apiToken');
    this.teamId = this.getConfig('teamId');
  }

  validateConfig(config: Record<string, any>): boolean {
    return !!(config.apiToken && typeof config.apiToken === 'string');
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await axios.get('https://api.figma.com/v1/me', {
        headers: { 'X-Figma-Token': this.apiToken },
      });
      return response.status === 200;
    } catch (error) {
      logger.error('Figma connection test failed', { error });
      return false;
    }
  }

  getTools() {
    const apiToken = this.apiToken;

    return [
      // Get Figma file
      tool({
        name: 'get_figma_file',
        description: 'Get information about a Figma file, including all frames, components, and design tokens',
        parameters: z.object({
          fileKey: z.string().describe('The Figma file key (found in file URL)'),
        }),
        execute: async ({ fileKey }) => {
          try {
            logger.info('Fetching Figma file', { fileKey });
            
            const response = await axios.get(
              `https://api.figma.com/v1/files/${fileKey}`,
              {
                headers: { 'X-Figma-Token': apiToken },
              }
            );

            return {
              success: true,
              data: response.data,
              message: `Retrieved Figma file: ${response.data.name}`,
            };
          } catch (error: any) {
            logger.error('Failed to fetch Figma file', { fileKey, error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Get Figma file comments
      tool({
        name: 'get_figma_comments',
        description: 'Get all comments from a Figma file to understand design feedback and discussions',
        parameters: z.object({
          fileKey: z.string().describe('The Figma file key'),
        }),
        execute: async ({ fileKey }) => {
          try {
            logger.info('Fetching Figma comments', { fileKey });
            
            const response = await axios.get(
              `https://api.figma.com/v1/files/${fileKey}/comments`,
              {
                headers: { 'X-Figma-Token': apiToken },
              }
            );

            return {
              success: true,
              comments: response.data.comments,
              message: `Retrieved ${response.data.comments.length} comments`,
            };
          } catch (error: any) {
            logger.error('Failed to fetch Figma comments', { fileKey, error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Export Figma assets
      tool({
        name: 'export_figma_images',
        description: 'Export images/assets from a Figma file',
        parameters: z.object({
          fileKey: z.string().describe('The Figma file key'),
          nodeIds: z.array(z.string()).describe('Array of node IDs to export'),
          format: z.enum(['png', 'jpg', 'svg', 'pdf']).default('png'),
          scale: z.number().default(2).describe('Export scale (1x, 2x, etc.)'),
        }),
        execute: async ({ fileKey, nodeIds, format, scale }) => {
          try {
            logger.info('Exporting Figma images', { fileKey, nodeIds, format, scale });
            
            const response = await axios.get(
              `https://api.figma.com/v1/images/${fileKey}`,
              {
                headers: { 'X-Figma-Token': apiToken },
                params: {
                  ids: nodeIds.join(','),
                  format,
                  scale,
                },
              }
            );

            return {
              success: true,
              images: response.data.images,
              message: `Exported ${Object.keys(response.data.images).length} images`,
            };
          } catch (error: any) {
            logger.error('Failed to export Figma images', { fileKey, error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Get team projects
      tool({
        name: 'get_figma_team_projects',
        description: 'List all projects in the Figma team',
        parameters: z.object({}),
        execute: async () => {
          try {
            if (!this.teamId) {
              return {
                success: false,
                error: 'Team ID not configured',
              };
            }

            logger.info('Fetching Figma team projects', { teamId: this.teamId });
            
            const response = await axios.get(
              `https://api.figma.com/v1/teams/${this.teamId}/projects`,
              {
                headers: { 'X-Figma-Token': apiToken },
              }
            );

            return {
              success: true,
              projects: response.data.projects,
              message: `Found ${response.data.projects.length} projects`,
            };
          } catch (error: any) {
            logger.error('Failed to fetch Figma projects', { error: error.message });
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

