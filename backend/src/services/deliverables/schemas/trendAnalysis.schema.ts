/**
 * Trend Analysis Schema
 *
 * Defines the expected structure for trend analysis deliverables.
 *
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const trendAnalysisSchema: DeliverableSchema = {
  type: 'trend_analysis',
  version: '1.0.0',

  fields: [
    {
      name: 'trends',
      type: 'array',
      required: true,
      aliases: ['trendList', 'identifiedTrends', 'findings'],
      description: 'Array of identified trends with analysis',
    },
    {
      name: 'timeframe',
      type: 'string',
      required: true,
      aliases: ['period', 'horizon', 'timeline', 'scope'],
      description: 'Analysis timeframe (e.g., "2024-2027", "Next 3 years")',
    },
    {
      name: 'implications',
      type: 'array',
      required: true,
      aliases: ['impacts', 'consequences', 'strategicImplications'],
      description: 'Strategic implications of identified trends',
    },
    {
      name: 'summary',
      type: 'string',
      required: false,
      aliases: ['overview', 'executiveSummary', 'synthesis'],
      description: 'Executive summary of the trend analysis',
    },
    {
      name: 'methodology',
      type: 'string',
      required: false,
      aliases: ['approach', 'researchMethod'],
      description: 'Methodology used for trend identification',
    },
    {
      name: 'recommendations',
      type: 'array',
      required: false,
      aliases: ['actionItems', 'strategicActions'],
      description: 'Recommended actions based on trend analysis',
    },
  ],

  nestedSchemas: {
    'trends[]': [
      {
        name: 'name',
        type: 'string',
        required: true,
        aliases: ['title', 'trendName', 'label'],
        description: 'Trend name or title',
      },
      {
        name: 'description',
        type: 'string',
        required: true,
        aliases: ['detail', 'summary', 'overview'],
        description: 'Detailed description of the trend',
      },
      {
        name: 'evidence',
        type: 'array',
        required: false,
        aliases: ['dataPoints', 'sources', 'supporting'],
        description: 'Evidence supporting this trend',
      },
      {
        name: 'impact',
        type: 'string',
        required: true,
        aliases: ['businessImpact', 'effect', 'significance'],
        description: 'Expected impact on business or industry',
      },
      {
        name: 'confidence',
        type: 'string',
        required: false,
        aliases: ['confidenceLevel', 'certainty', 'likelihood'],
        description: 'Confidence level (e.g., High, Medium, Low)',
      },
    ],
  },

  minArrayLengths: {
    trends: 3,
    implications: 2,
  },

  summaryFields: ['timeframe', 'summary'],
};
