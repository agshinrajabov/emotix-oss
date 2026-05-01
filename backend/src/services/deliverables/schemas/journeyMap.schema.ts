/**
 * Journey Map Schema
 * 
 * Defines the expected structure for journey map deliverables.
 * Handles AI output normalization with field aliases.
 * 
 * @author Emotix Engineering
 */

import { DeliverableSchema, mapNumberToEmotion } from '../types';

export const journeyMapSchema: DeliverableSchema = {
  type: 'journey_map',
  version: '1.0.0',
  
  fields: [
    {
      name: 'title',
      type: 'string',
      required: true,
      defaultValue: 'Customer Journey Map',
      aliases: ['journeyName', 'name', 'mapTitle'],
      description: 'Title of the journey map',
    },
    {
      name: 'persona',
      type: 'object',
      required: false,
      aliases: ['user', 'profile', 'customer'],
      description: 'Persona/user being mapped',
    },
    {
      name: 'stages',
      type: 'array',
      required: true,
      aliases: ['journey', 'steps', 'phases'],
      description: 'Journey stages array',
    },
    {
      name: 'description',
      type: 'string',
      required: false,
      aliases: ['summary', 'overview'],
      description: 'Overview of the journey',
    },
  ],

  nestedSchemas: {
    // Schema for persona object
    'persona': [
      { name: 'name', type: 'string', required: true, defaultValue: 'User' },
      { name: 'age', type: 'number', required: false },
      { name: 'occupation', type: 'string', required: false },
      { name: 'goals', type: 'array', required: false, defaultValue: [] },
    ],
    
    // Schema for each stage in the stages array
    'stages[]': [
      {
        name: 'name',
        type: 'string',
        required: true,
        aliases: ['stageName', 'title', 'label'],
        description: 'Stage name (e.g., Awareness, Consideration)',
      },
      {
        name: 'description',
        type: 'string',
        required: false,
        aliases: ['desc', 'summary'],
        description: 'What happens in this stage',
      },
      {
        name: 'touchpoints',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['channels', 'interactions', 'contactPoints'],
        description: 'Customer touchpoints in this stage',
      },
      {
        name: 'actions',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['activities', 'steps', 'customerActions'],
        description: 'Actions the customer takes',
      },
      {
        name: 'thoughts',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['thinking', 'mindset'],
        description: 'What the customer is thinking',
      },
      {
        name: 'painPoints',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['frustrations', 'problems', 'issues', 'pains'],
        description: 'Pain points experienced',
      },
      {
        name: 'opportunities',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['improvements', 'ideas'],
        description: 'Opportunities for improvement',
      },
      {
        name: 'quote',
        type: 'string',
        required: false,
        aliases: ['customerQuote', 'voiceOfCustomer'],
        description: 'Representative quote from customer',
      },
      {
        name: 'emotions',
        type: 'enum',
        required: false,
        enumValues: ['very_negative', 'negative', 'neutral', 'positive', 'very_positive'],
        aliases: ['emotion', 'sentiment', 'feeling', 'mood'],
        transform: (value: any) => {
          // Handle numeric values
          if (typeof value === 'number') {
            return mapNumberToEmotion(value);
          }
          // Handle string values
          if (typeof value === 'string') {
            const normalized = value.toLowerCase().replace(/[_-]/g, '_');
            const validValues = ['very_negative', 'negative', 'neutral', 'positive', 'very_positive'];
            if (validValues.includes(normalized)) {
              return normalized;
            }
            // Map common alternatives
            const mapping: Record<string, string> = {
              'happy': 'positive',
              'sad': 'negative',
              'frustrated': 'very_negative',
              'excited': 'very_positive',
              'anxious': 'negative',
              'satisfied': 'positive',
              'delighted': 'very_positive',
            };
            return mapping[normalized] || 'neutral';
          }
          return 'neutral';
        },
        description: 'Emotional state at this stage',
      },
      {
        name: 'emotionScore',
        type: 'number',
        required: false,
        defaultValue: 0,
        aliases: ['emotion', 'emotionValue', 'sentimentScore', 'score'],
        transform: (value: any) => {
          if (typeof value === 'number') {
            // Clamp to -2 to +2 range
            return Math.max(-2, Math.min(2, value));
          }
          if (typeof value === 'string') {
            const parsed = parseFloat(value);
            if (!isNaN(parsed)) {
              return Math.max(-2, Math.min(2, parsed));
            }
          }
          return 0;
        },
        description: 'Numeric emotion score (-2 to +2)',
      },
    ],
  },

  minArrayLengths: {
    stages: 3, // Minimum 3 stages for a meaningful journey map
  },

  summaryFields: ['title', 'persona.name'],
};
