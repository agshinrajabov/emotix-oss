import { logger } from '../config/logger';

/**
 * Ad Creative Creation Tool
 * Allows agents to generate ad copy and visual descriptions for marketing
 */
export const createAdCreativeTool = () => {
  return {
    type: 'function' as const,
    function: {
      name: 'create_ad_creative',
      description: `Generate ad copy, headlines, and visual descriptions for marketing assets.
      
USE THIS TOOL WHEN:
- Writing ad copy for Meta, Google, or LinkedIn
- Designing headlines and CTAs for marketing campaigns
- Providing visual descriptions for graphic designers to create ads
- Developing multiple ad variations (A/B testing)

NOT FOR:
- Website layout (use create_landing_page)
- Logo design (out of scope)
- General research (use web_search)`,
      parameters: {
        type: 'object' as const,
        properties: {
          adTitle: {
            type: 'string' as const,
            description: 'Internal title for this ad creative',
          },
          platform: {
            type: 'string' as const,
            enum: ['META', 'GOOGLE', 'LINKEDIN', 'TWITTER', 'TIKTOK'],
          },
          headlines: {
            type: 'array' as const,
            items: { type: 'string' },
            description: 'List of headline variations',
          },
          primaryText: {
            type: 'string' as const,
            description: 'The main ad copy/body text',
          },
          visualDescription: {
            type: 'string' as const,
            description: 'Description of the image or video to be used',
          },
          callToAction: {
            type: 'string' as const,
            description: 'e.g., "Sign Up", "Learn More", "Get Offer"',
          },
        },
        required: ['adTitle', 'platform', 'headlines', 'primaryText', 'visualDescription', 'callToAction'],
        additionalProperties: false,
      },
    },
  };
};

interface AdCreativeArgs {
  adTitle: string;
  platform: string;
  headlines: string[];
  primaryText: string;
  visualDescription: string;
  callToAction: string;
  agent?: any;
}

/**
 * Execute the create_ad_creative tool
 */
export const executeCreateAdCreativeTool = async (args: AdCreativeArgs): Promise<any> => {
  const { adTitle, platform, headlines, primaryText, visualDescription, callToAction, agent } = args;

  logger.info('🎨 Agent creating Ad Creative', {
    agentId: agent?.id,
    adTitle,
    platform,
  });

  if (!adTitle || !platform || !headlines) {
    throw new Error('Missing critical Ad Creative fields');
  }

  return {
    status: 'success',
    data: {
      adTitle,
      platform,
      headlines,
      primaryText,
      visualDescription,
      callToAction,
      generatedAt: new Date().toISOString()
    },
    message: `✅ Ad Creative "${adTitle}" generated successfully for ${platform}.`
  };
};
