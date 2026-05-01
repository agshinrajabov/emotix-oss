/**
 * Persona Schema
 * 
 * Defines the expected structure for persona deliverables.
 * 
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const personaSchema: DeliverableSchema = {
  type: 'persona',
  version: '1.0.0',
  
  fields: [
    {
      name: 'type',
      type: 'string',
      required: false,
      defaultValue: 'persona',
      description: 'Deliverable type identifier',
    },
    {
      name: 'persona',
      type: 'object',
      required: true,
      aliases: ['profile', 'user', 'character'],
      description: 'The persona object',
    },
    {
      name: 'statistics',
      type: 'object',
      required: false,
      aliases: ['stats', 'summary'],
      description: 'Summary statistics',
    },
  ],

  nestedSchemas: {
    // Main persona object
    'persona': [
      {
        name: 'name',
        type: 'string',
        required: true,
        aliases: ['fullName', 'personaName'],
        description: 'Persona name',
      },
      {
        name: 'age',
        type: 'number',
        required: true,
        aliases: ['years'],
        description: 'Persona age',
      },
      {
        name: 'occupation',
        type: 'string',
        required: true,
        aliases: ['job', 'role', 'profession', 'jobTitle'],
        description: 'Occupation/job title',
      },
      {
        name: 'location',
        type: 'string',
        required: false,
        aliases: ['city', 'place'],
        description: 'Location',
      },
      {
        name: 'bio',
        type: 'string',
        required: false,
        aliases: ['biography', 'description', 'about'],
        description: 'Short biography',
      },
      {
        name: 'avatar',
        type: 'string',
        required: false,
        aliases: ['image', 'photo', 'picture'],
        description: 'Avatar URL',
      },
      {
        name: 'demographics',
        type: 'object',
        required: false,
        description: 'Demographic information',
      },
      {
        name: 'goals',
        type: 'array',
        required: true,
        aliases: ['objectives', 'aims'],
        description: 'User goals',
      },
      {
        name: 'frustrations',
        type: 'array',
        required: true,
        aliases: ['painPoints', 'problems', 'challenges'],
        description: 'User frustrations/pain points',
      },
      {
        name: 'behaviors',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['habits', 'patterns'],
        description: 'User behaviors',
      },
      {
        name: 'quotes',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['sayings', 'expressions'],
        description: 'Representative quotes',
      },
      {
        name: 'brands',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['preferredBrands', 'favoriteBrands'],
        description: 'Brands they use/prefer',
      },
      {
        name: 'tools',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['apps', 'software', 'usedTools'],
        description: 'Tools/apps they use',
      },
      {
        name: 'personalityTraits',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['traits', 'personality', 'characteristics'],
        description: 'Personality traits',
      },
      {
        name: 'dayInLife',
        type: 'string',
        required: false,
        aliases: ['typicalDay', 'dailyRoutine'],
        description: 'A day in their life',
      },
      {
        name: 'scenario',
        type: 'string',
        required: false,
        aliases: ['useCase', 'context'],
        description: 'Usage scenario',
      },
    ],

    // Demographics sub-schema
    'persona.demographics': [
      {
        name: 'education',
        type: 'string',
        required: false,
        aliases: ['educationLevel', 'degree'],
        description: 'Education level',
      },
      {
        name: 'income',
        type: 'string',
        required: false,
        aliases: ['salary', 'incomeLevel'],
        description: 'Income level',
      },
      {
        name: 'familyStatus',
        type: 'string',
        required: false,
        aliases: ['maritalStatus', 'family'],
        description: 'Family/marital status',
      },
      {
        name: 'techSavviness',
        type: 'enum',
        required: false,
        enumValues: ['low', 'medium', 'high', 'expert'],
        defaultValue: 'medium',
        aliases: ['techLevel', 'technicalSkill'],
        description: 'Technical proficiency level',
      },
    ],

    // Goal sub-schema
    'persona.goals[]': [
      {
        name: 'goal',
        type: 'string',
        required: true,
        aliases: ['objective', 'target'],
        description: 'The goal',
      },
      {
        name: 'priority',
        type: 'enum',
        required: false,
        enumValues: ['low', 'medium', 'high'],
        defaultValue: 'medium',
        description: 'Goal priority',
      },
      {
        name: 'motivation',
        type: 'string',
        required: false,
        aliases: ['reason', 'why'],
        description: 'Why this goal matters',
      },
    ],

    // Frustration sub-schema
    'persona.frustrations[]': [
      {
        name: 'frustration',
        type: 'string',
        required: true,
        aliases: ['problem', 'issue', 'painPoint'],
        description: 'The frustration',
      },
      {
        name: 'severity',
        type: 'enum',
        required: false,
        enumValues: ['minor', 'major', 'critical'],
        defaultValue: 'major',
        description: 'Severity level',
      },
      {
        name: 'context',
        type: 'string',
        required: false,
        aliases: ['when', 'situation'],
        description: 'When/where this occurs',
      },
    ],

    // Behavior sub-schema
    'persona.behaviors[]': [
      {
        name: 'behavior',
        type: 'string',
        required: true,
        aliases: ['habit', 'action'],
        description: 'The behavior',
      },
      {
        name: 'frequency',
        type: 'enum',
        required: false,
        enumValues: ['occasionally', 'monthly', 'weekly', 'daily'],
        defaultValue: 'weekly',
        description: 'How often',
      },
      {
        name: 'context',
        type: 'string',
        required: false,
        aliases: ['when', 'situation'],
        description: 'When/where this happens',
      },
    ],
  },

  minArrayLengths: {
    'persona.goals': 2,
    'persona.frustrations': 2,
  },

  summaryFields: ['persona.name', 'persona.occupation'],
};
