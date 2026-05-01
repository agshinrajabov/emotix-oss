/**
 * Web Research Schema
 *
 * Defines the expected structure for web research deliverables.
 *
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const webResearchSchema: DeliverableSchema = {
  type: 'web_research',
  version: '1.0.0',

  fields: [
    {
      name: 'sources',
      type: 'array',
      required: true,
      aliases: ['results', 'searchResults', 'references'],
      description: 'Array of researched sources with key findings',
    },
    {
      name: 'synthesis',
      type: 'string',
      required: true,
      aliases: ['summary', 'overview', 'executiveSummary'],
      description: 'Synthesized analysis across all sources',
    },
    {
      name: 'keyFindings',
      type: 'array',
      required: true,
      aliases: ['findings', 'insights', 'keyInsights', 'takeaways'],
      description: 'Key findings extracted from research',
    },
    {
      name: 'topic',
      type: 'string',
      required: false,
      aliases: ['query', 'researchTopic', 'subject'],
      description: 'Research topic or query',
    },
    {
      name: 'methodology',
      type: 'string',
      required: false,
      aliases: ['approach', 'researchApproach'],
      description: 'Research methodology description',
    },
  ],

  nestedSchemas: {
    'sources[]': [
      {
        name: 'url',
        type: 'string',
        required: true,
        aliases: ['link', 'source'],
        description: 'Source URL',
      },
      {
        name: 'title',
        type: 'string',
        required: true,
        aliases: ['name', 'heading'],
        description: 'Source title',
      },
      {
        name: 'relevance',
        type: 'string',
        required: false,
        aliases: ['relevanceScore', 'importance'],
        description: 'Relevance assessment of this source',
      },
      {
        name: 'keyPoints',
        type: 'array',
        required: false,
        aliases: ['points', 'highlights', 'findings'],
        description: 'Key points extracted from this source',
      },
    ],
  },

  minArrayLengths: {
    sources: 3,
    keyFindings: 3,
  },

  summaryFields: ['topic', 'synthesis'],
};
