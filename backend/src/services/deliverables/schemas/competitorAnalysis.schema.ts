/**
 * Competitor Analysis Schema
 *
 * Defines the expected structure for competitor analysis deliverables.
 *
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const competitorAnalysisSchema: DeliverableSchema = {
  type: 'competitor_analysis',
  version: '1.0.0',

  fields: [
    {
      name: 'competitors',
      type: 'array',
      required: true,
      aliases: ['competitorProfiles', 'profiles', 'companies'],
      description: 'Array of analyzed competitor profiles',
    },
    {
      name: 'marketOverview',
      type: 'string',
      required: true,
      aliases: ['overview', 'marketSummary', 'summary', 'executiveSummary'],
      description: 'Market overview summary (2-3 paragraphs)',
    },
    {
      name: 'opportunities',
      type: 'array',
      required: true,
      aliases: ['strategicOpportunities', 'gaps'],
      description: 'Array of strategic opportunities identified',
    },
    {
      name: 'comparison',
      type: 'object',
      required: false,
      aliases: ['featureComparison', 'matrix'],
      description: 'Feature comparison matrix across competitors',
    },
    {
      name: 'threats',
      type: 'array',
      required: false,
      aliases: ['competitiveThreats', 'risks'],
      description: 'Competitive threats identified',
    },
    {
      name: 'recommendations',
      type: 'array',
      required: false,
      aliases: ['strategicRecommendations', 'actionItems'],
      description: 'Strategic recommendations based on analysis',
    },
  ],

  nestedSchemas: {
    'competitors[]': [
      {
        name: 'name',
        type: 'string',
        required: true,
        description: 'Competitor company name',
      },
      {
        name: 'url',
        type: 'string',
        required: false,
        aliases: ['website', 'link'],
        description: 'Competitor website URL',
      },
      {
        name: 'strengths',
        type: 'array',
        required: true,
        aliases: ['pros', 'advantages'],
        description: 'Key strengths of the competitor',
      },
      {
        name: 'weaknesses',
        type: 'array',
        required: true,
        aliases: ['cons', 'disadvantages'],
        description: 'Key weaknesses of the competitor',
      },
      {
        name: 'pricing',
        type: 'string',
        required: false,
        aliases: ['pricingModel', 'cost'],
        description: 'Pricing information',
      },
      {
        name: 'marketShare',
        type: 'string',
        required: false,
        aliases: ['market_share', 'share'],
        description: 'Estimated market share',
      },
      {
        name: 'keyFeatures',
        type: 'array',
        required: false,
        aliases: ['features', 'capabilities'],
        description: 'Key product features',
      },
    ],
  },

  minArrayLengths: {
    competitors: 2,
    opportunities: 2,
  },

  summaryFields: ['marketOverview'],
};
