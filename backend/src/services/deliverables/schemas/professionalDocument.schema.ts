/**
 * Professional Document Schema
 *
 * Defines the expected structure for professional document deliverables
 * (strategies, plans, recommendations, documentation).
 *
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const professionalDocumentSchema: DeliverableSchema = {
  type: 'professional_document',
  version: '1.0.0',

  fields: [
    {
      name: 'title',
      type: 'string',
      required: true,
      aliases: ['documentTitle', 'name', 'heading'],
      description: 'Document title',
    },
    {
      name: 'sections',
      type: 'array',
      required: true,
      aliases: ['content_sections', 'parts', 'chapters'],
      description: 'Document sections with heading and content',
    },
    {
      name: 'summary',
      type: 'string',
      required: true,
      aliases: ['executiveSummary', 'overview', 'abstract'],
      description: 'Executive summary (2-3 paragraphs)',
    },
    {
      name: 'actionItems',
      type: 'array',
      required: false,
      aliases: ['actions', 'nextSteps', 'tasks'],
      description: 'Actionable next steps',
    },
    {
      name: 'recommendations',
      type: 'array',
      required: false,
      aliases: ['suggestions', 'proposedActions'],
      description: 'Prioritized recommendations with rationale',
    },
    {
      name: 'targetAudience',
      type: 'string',
      required: false,
      aliases: ['audience', 'intendedFor'],
      description: 'Target audience for this document',
    },
    {
      name: 'keyTakeaways',
      type: 'array',
      required: false,
      aliases: ['takeaways', 'highlights', 'keyPoints'],
      description: 'Key takeaways for readers',
    },
  ],

  nestedSchemas: {
    'sections[]': [
      {
        name: 'heading',
        type: 'string',
        required: true,
        aliases: ['title', 'sectionTitle', 'name'],
        description: 'Section heading',
      },
      {
        name: 'content',
        type: 'string',
        required: true,
        aliases: ['body', 'text', 'description'],
        description: 'Section content',
      },
    ],
  },

  minArrayLengths: {
    sections: 3,
  },

  summaryFields: ['title', 'summary'],
};
