import { DeepSeekClient } from './DeepSeekClient';
import { logger } from '../config/logger';

export interface ProjectIntent {
  projectType: 'website' | 'web_app' | 'mobile_app' | 'research' | 'other';
  deliverableType: 'deployable_website' | 'report' | 'design' | 'other';
  needsDeployment: boolean;
  suggestedSubdomain?: string;
  reasoning?: string;
  targetPlatforms?: string[];
}

export class ProjectIntentAnalyzer {
  /**
   * Analyze the user prompt to determine technical intent
   */
  static async analyzeIntent(prompt: string, workspaceId?: string, userId?: string): Promise<ProjectIntent> {
    logger.info('🧠 Analyzing project intent', { prompt });

    const analysisPrompt = `
Analyze the following product prompt and determine the technical intent.

PROMPT: "${prompt}"

Respond with JSON only:
{
  "projectType": "website | web_app | mobile_app | research | other",
  "deliverableType": "deployable_website | report | design | other",
  "needsDeployment": boolean,
  "suggestedSubdomain": "string | null (suggest a slug if it's a website)",
  "reasoning": "string (brief explanation)",
  "targetPlatforms": ["web", "mobile", etc.]
}
`;

    try {
      const response = await DeepSeekClient.createChatCompletion({
        messages: [
          { role: 'system', content: 'You are a technical intent analyzer. Respond with JSON only.' },
          { role: 'user', content: analysisPrompt },
        ],
        temperature: 0.1,
        max_tokens: 300,
        response_format: { type: 'json_object' },
        workspaceId,
        userId,
      });

      return JSON.parse(response.content) as ProjectIntent;
    } catch (error: any) {
      logger.error('❌ Intent analysis failed, using defaults', { error: error.message });
      return {
        projectType: 'other',
        deliverableType: 'other',
        needsDeployment: false,
        targetPlatforms: ['web'],
      };
    }
  }
}
