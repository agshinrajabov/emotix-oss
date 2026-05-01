/**
 * User Flow Schema
 * 
 * Defines the expected structure for user flow deliverables.
 * 
 * @author Emotix Engineering
 */

import { DeliverableSchema } from '../types';

export const userFlowSchema: DeliverableSchema = {
  type: 'user_flow',
  version: '1.0.0',
  
  fields: [
    {
      name: 'title',
      type: 'string',
      required: true,
      defaultValue: 'User Flow',
      aliases: ['flowName', 'name', 'flowTitle'],
      description: 'Title of the user flow',
    },
    {
      name: 'description',
      type: 'string',
      required: false,
      aliases: ['summary', 'overview'],
      description: 'Description of what this flow represents',
    },
    {
      name: 'nodes',
      type: 'array',
      required: true,
      aliases: ['steps', 'screens', 'elements'],
      description: 'Nodes/steps in the flow',
    },
    {
      name: 'edges',
      type: 'array',
      required: true,
      aliases: ['connections', 'links', 'transitions'],
      description: 'Connections between nodes',
    },
    {
      name: 'startNode',
      type: 'string',
      required: false,
      aliases: ['entry', 'startPoint'],
      description: 'ID of the starting node',
    },
    {
      name: 'endNodes',
      type: 'array',
      required: false,
      defaultValue: [],
      aliases: ['exits', 'endPoints'],
      description: 'IDs of end nodes',
    },
  ],

  nestedSchemas: {
    // Node schema
    'nodes[]': [
      {
        name: 'id',
        type: 'string',
        required: true,
        aliases: ['nodeId', 'key'],
        description: 'Unique node identifier',
      },
      {
        name: 'type',
        type: 'enum',
        required: true,
        enumValues: ['start', 'end', 'action', 'decision', 'screen', 'system', 'process'],
        defaultValue: 'action',
        aliases: ['nodeType', 'kind'],
        description: 'Type of node',
      },
      {
        name: 'label',
        type: 'string',
        required: true,
        aliases: ['name', 'title', 'text'],
        description: 'Display label',
      },
      {
        name: 'description',
        type: 'string',
        required: false,
        aliases: ['details', 'info'],
        description: 'Additional details',
      },
      {
        name: 'position',
        type: 'object',
        required: false,
        description: 'X/Y position for layout',
      },
    ],

    // Edge schema
    'edges[]': [
      {
        name: 'from',
        type: 'string',
        required: true,
        aliases: ['source', 'start', 'fromNode'],
        description: 'Source node ID',
      },
      {
        name: 'to',
        type: 'string',
        required: true,
        aliases: ['target', 'end', 'toNode'],
        description: 'Target node ID',
      },
      {
        name: 'label',
        type: 'string',
        required: false,
        aliases: ['text', 'description'],
        description: 'Edge label',
      },
      {
        name: 'condition',
        type: 'string',
        required: false,
        aliases: ['when', 'if'],
        description: 'Condition for this path (for decision nodes)',
      },
    ],

    // Position sub-schema
    'nodes[].position': [
      {
        name: 'x',
        type: 'number',
        required: false,
        defaultValue: 0,
        description: 'X coordinate',
      },
      {
        name: 'y',
        type: 'number',
        required: false,
        defaultValue: 0,
        description: 'Y coordinate',
      },
    ],
  },

  minArrayLengths: {
    nodes: 2,
    edges: 1,
  },

  summaryFields: ['title'],
};
