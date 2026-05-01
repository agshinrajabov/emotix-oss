/**
 * Interview Schema
 * 
 * Defines the expected structure for user interview deliverables.
 * 
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const interviewSchema: DeliverableSchema = {
  type: 'user_interview',
  version: '1.0.0',
  
  fields: [
    {
      name: 'interviews',
      type: 'array',
      required: true,
      aliases: ['results', 'sessions', 'interviewResults'],
      description: 'Array of individual interview results',
    },
    {
      name: 'totalParticipants',
      type: 'number',
      required: false,
      aliases: ['participantCount', 'count'],
      description: 'Total number of participants interviewed',
    },
    {
      name: 'aggregatedInsights',
      type: 'array',
      required: false,
      defaultValue: [],
      aliases: ['insights', 'keyInsights', 'findings'],
      description: 'Insights aggregated across all interviews',
    },
    {
      name: 'topic',
      type: 'string',
      required: false,
      aliases: ['subject', 'researchTopic'],
      description: 'Topic of the interviews',
    },
  ],

  nestedSchemas: {
    // Schema for each interview in the interviews array
    'interviews[]': [
      {
        name: 'participant',
        type: 'object',
        required: true,
        aliases: ['user', 'interviewee', 'person'],
        description: 'Participant profile',
      },
      {
        name: 'transcript',
        type: 'array',
        required: true,
        aliases: ['conversation', 'dialogue', 'qa'],
        description: 'Interview Q&A transcript',
      },
      {
        name: 'keyInsights',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['insights', 'findings', 'takeaways'],
        description: 'Key insights from this interview',
      },
      {
        name: 'quotes',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['notableQuotes', 'highlights'],
        description: 'Notable quotes from participant',
      },
      {
        name: 'sentimentAnalysis',
        type: 'object',
        required: false,
        aliases: ['sentiment', 'analysis'],
        description: 'Sentiment analysis of the interview',
      },
      {
        name: 'recommendations',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['suggestions', 'actionItems'],
        description: 'Recommendations based on interview',
      },
    ],

    // Participant sub-schema
    'interviews[].participant': [
      {
        name: 'name',
        type: 'string',
        required: true,
        defaultValue: 'Participant',
        description: 'Participant name',
      },
      {
        name: 'age',
        type: 'number',
        required: false,
        description: 'Participant age',
      },
      {
        name: 'occupation',
        type: 'string',
        required: false,
        aliases: ['job', 'role', 'profession'],
        description: 'Participant occupation',
      },
      {
        name: 'background',
        type: 'string',
        required: false,
        description: 'Participant background',
      },
      {
        name: 'painPoints',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['frustrations', 'problems'],
        description: 'Participant pain points',
      },
      {
        name: 'motivations',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['goals', 'needs'],
        description: 'Participant motivations',
      },
    ],

    // Transcript entry sub-schema
    'interviews[].transcript[]': [
      {
        name: 'speaker',
        type: 'string',
        required: true,
        aliases: ['role', 'from'],
        description: 'Who is speaking (Interviewer or participant name)',
      },
      {
        name: 'message',
        type: 'string',
        required: true,
        aliases: ['text', 'content', 'response'],
        description: 'What was said',
      },
      {
        name: 'timestamp',
        type: 'string',
        required: false,
        aliases: ['time'],
        description: 'When this was said',
      },
    ],

    // Sentiment analysis sub-schema
    'interviews[].sentimentAnalysis': [
      {
        name: 'overall',
        type: 'enum',
        required: true,
        enumValues: ['positive', 'negative', 'neutral', 'mixed'],
        defaultValue: 'neutral',
        description: 'Overall sentiment',
      },
      {
        name: 'painPoints',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['frustrations', 'negatives'],
        description: 'Pain points identified',
      },
      {
        name: 'satisfactions',
        type: 'array',
        required: false,
        defaultValue: [],
        aliases: ['positives', 'likes'],
        description: 'Things participant was satisfied with',
      },
    ],
  },

  minArrayLengths: {
    interviews: 1,
  },

  summaryFields: ['topic', 'totalParticipants'],
};
