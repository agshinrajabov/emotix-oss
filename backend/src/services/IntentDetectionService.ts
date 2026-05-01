import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
import type { IntentDetectionResult } from '../types/chat.types';

const INTEGRATION_EXAMPLES = `
CRITICAL RULE: Only detect an integration if the user EXPLICITLY names the tool by its brand name (e.g., "Figma", "Slack", "Google Analytics"). Generic terms like "wireframe", "design", "analytics", "email campaign" do NOT imply a specific tool. The tool name must appear verbatim in the user's message.

Examples of natural language → integration detection:

"Give me summary based on my analytics data" → google_analytics
"Show me my Google Analytics stats" → google_analytics
"What's my website traffic?" → google_analytics
"Show me bounce rate and sessions" → google_analytics
"Analyze my GA data" → google_analytics
"I want to run Facebook ads for my product" → meta_ads
"Let's create a Meta campaign" → meta_ads
"Set up Instagram advertising" → meta_ads
"Run Google Ads for our launch" → google_ads
"I need to set up AdWords" → google_ads
"Create a PPC campaign on Google" → google_ads
"Can we design this in Figma?" → figma
"I need a Figma mockup" → figma
"Post this update to Slack" → slack
"Share with our team on Slack" → slack
"Send to the #general channel" → slack
"Save this to Notion" → notion
"Add this research to our Notion" → notion
"I want to update our Notion database" → notion
"Add leads to HubSpot" → hubspot
"Track this in our CRM" → hubspot
"Set up the sales pipeline in HubSpot" → hubspot
"Integrate Stripe payments" → stripe
"Set up payment processing" → stripe
"How do I add Stripe to my app?" → stripe
"Send an email newsletter via Mailchimp" → mailchimp
"Create an email campaign" → mailchimp
"Set up Mailchimp for our launch" → mailchimp
"I want to build a mobile app" → null (no integration)
"Help me with marketing strategy" → null (no integration)
"Analyze my competitors" → null (no integration)
"Create wireframes for my app" → null (no integration — wireframe ≠ Figma unless Figma is named)
"Design screens for my product" → null (no integration — generic design term)
`;

const INTEGRATION_MAP: Record<string, { name: string; description: string }> = {
  google_analytics: {
    name: 'Google Analytics',
    description: 'View traffic data, user behavior, and conversion metrics',
  },
  meta_ads: {
    name: 'Meta Ads Manager',
    description: 'Run and manage ads on Facebook and Instagram',
  },
  google_ads: {
    name: 'Google Ads',
    description: 'Run search, display, and video ad campaigns on Google',
  },
  figma: {
    name: 'Figma',
    description: 'Design and prototype your product visually',
  },
  slack: {
    name: 'Slack',
    description: 'Share updates and collaborate with your team',
  },
  notion: {
    name: 'Notion',
    description: 'Save research and insights to your knowledge base',
  },
  hubspot: {
    name: 'HubSpot',
    description: 'Manage your CRM and sales pipeline',
  },
  stripe: {
    name: 'Stripe',
    description: 'Accept payments and manage billing',
  },
  mailchimp: {
    name: 'Mailchimp',
    description: 'Send email campaigns and newsletters',
  },
};

export class IntentDetectionService {
  /**
   * Check if user already has a connected integration of a given type in this workspace.
   */
  private static async isIntegrationConnected(
    workspaceId: string,
    integrationType: string
  ): Promise<boolean> {
    try {
      const integrationRepo = AppDataSource.getRepository(Integration);
      const existing = await integrationRepo.findOne({
        where: { workspaceId, type: integrationType },
      });
      return !!existing;
    } catch {
      return false;
    }
  }

  /**
   * Detect if a message mentions a known integration with high confidence.
   * Returns null if no integration detected, confidence < 0.75, or already connected.
   */
  static async detectIntegration(
    message: string,
    sessionId: string,
    workspaceId: string
  ): Promise<IntentDetectionResult | null> {
    const prompt = `${INTEGRATION_EXAMPLES}

Now analyze this user message and detect if it references a specific tool integration:

USER MESSAGE: "${message}"

Respond with JSON only:
{
  "detected": boolean,
  "integrationId": "google_analytics | meta_ads | google_ads | figma | slack | notion | hubspot | stripe | mailchimp | null",
  "detectedIntent": "Human-readable description of what user wants to do, e.g. You mentioned running Meta ads for your launch",
  "confidence": number between 0 and 1
}

Only set detected=true if confidence >= 0.75. If no integration is clearly referenced, set detected=false, integrationId=null, confidence=0.
Ensure all string values in function call arguments are properly JSON-escaped.`;

    try {
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Intent detection',
        taskDescription: 'Detect integration mentions in user message',
        workspaceId,
        systemPrompt: 'You are an intent classifier. Respond with valid JSON only.',
        userPrompt: prompt,
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 200,
      });

      const raw = JSON.parse(aiResponse.content ?? '{}');

      if (!raw.detected || !raw.integrationId || raw.confidence < 0.75) {
        return null;
      }

      const integration = INTEGRATION_MAP[raw.integrationId];
      if (!integration) return null;

      // Skip if the user already has this integration connected
      const alreadyConnected = await this.isIntegrationConnected(workspaceId, raw.integrationId);
      if (alreadyConnected) {
        logger.info('🔗 Integration already connected, skipping suggestion card', {
          sessionId,
          integrationId: raw.integrationId,
        });
        return null;
      }

      const result: IntentDetectionResult = {
        detected: true,
        integrationId: raw.integrationId,
        integrationName: integration.name,
        integrationDescription: integration.description,
        detectedIntent: raw.detectedIntent ?? `You mentioned ${integration.name}`,
        confidence: raw.confidence,
        actions: [
          { label: `Connect ${integration.name}`, actionType: 'connect_integration' },
          { label: 'Generate copy instead', actionType: 'generate_copy' },
          { label: 'Dismiss', actionType: 'dismiss' },
        ],
      };

      logger.info('🎯 Integration intent detected', {
        sessionId,
        integrationId: raw.integrationId,
        confidence: raw.confidence,
      });

      return result;
    } catch (err) {
      logger.error('❌ Intent detection failed', {
        error: err instanceof Error ? err.message : String(err),
        sessionId,
      });
      return null;
    }
  }
}
