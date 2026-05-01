/**
 * Wireframe Schema
 *
 * Defines the expected structure for wireframe deliverables.
 *
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const wireframeSchema: DeliverableSchema = {
  type: 'wireframe',
  version: '1.0.0',

  fields: [
    {
      name: 'pageName',
      type: 'string',
      required: true,
      aliases: ['screenName', 'name', 'title', 'page'],
      description: 'Name of the page or screen',
    },
    {
      name: 'deviceType',
      type: 'enum',
      required: true,
      enumValues: ['desktop', 'tablet', 'mobile'],
      defaultValue: 'desktop',
      aliases: ['device', 'platform', 'viewport'],
      description: 'Target device type',
    },
    {
      name: 'components',
      type: 'array',
      required: true,
      aliases: ['elements', 'sections', 'blocks', 'widgets'],
      description: 'UI components in the wireframe',
    },
    {
      name: 'layoutDescription',
      type: 'string',
      required: true,
      aliases: ['layout', 'description', 'layoutSummary'],
      description: 'Overall layout description and rationale',
    },
    {
      name: 'interactions',
      type: 'array',
      required: false,
      aliases: ['interactionPatterns', 'behaviors'],
      description: 'Interaction patterns and behaviors',
    },
    {
      name: 'annotations',
      type: 'array',
      required: false,
      aliases: ['notes', 'designNotes'],
      description: 'Design annotations and notes',
    },
    {
      name: 'responsiveNotes',
      type: 'string',
      required: false,
      aliases: ['responsive', 'mobileNotes', 'adaptiveNotes'],
      description: 'Responsive design considerations',
    },
  ],

  nestedSchemas: {
    'components[]': [
      {
        name: 'name',
        type: 'string',
        required: true,
        aliases: ['componentName', 'label', 'id'],
        description: 'Component name',
      },
      {
        name: 'type',
        type: 'string',
        required: false,
        aliases: ['componentType', 'kind'],
        description: 'Component type (e.g., navigation, content, form, data-display)',
      },
      {
        name: 'description',
        type: 'string',
        required: true,
        aliases: ['content', 'details', 'spec'],
        description: 'Component description and visual specification',
      },
      {
        name: 'position',
        type: 'string',
        required: false,
        aliases: ['location', 'placement', 'area'],
        description: 'Position in the layout',
      },
    ],
  },

  minArrayLengths: {
    components: 2,
  },

  summaryFields: ['pageName', 'deviceType'],
};
