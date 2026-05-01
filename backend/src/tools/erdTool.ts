import { logger } from '../config/logger';
import dagre from 'dagre';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🗄️ PRODUCTION-READY ERD TOOL (Dagre.js)
 * 
 * Creates professional Entity-Relationship Diagrams similar to dbdiagram.io
 * 🚀 AI GENERATION MODE: Generates schema from topic if tables missing.
 */

// ==========================================
// TYPES
// ==========================================

interface ERDColumn {
  name: string;
  type: string; // varchar, int, boolean, timestamp, etc.
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  references?: string; // e.g., "users.id"
  nullable?: boolean;
}

interface ERDTable {
  name: string;
  columns: ERDColumn[];
}

interface ERDRelationship {
  from: string; // table.column
  to: string;   // table.column  
  type: '1:1' | '1:N' | 'N:1' | 'N:N';
  label?: string;
}

interface ERDArgs {
  title: string;
  topic?: string;
  description?: string;
  tables?: ERDTable[];
  relationships?: ERDRelationship[];
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
}

// ... (Config constants remaining same, skipping for brevity but preserving in file)
const TABLE_CONFIG = {
  minWidth: 220,
  headerHeight: 36,
  rowHeight: 28,
  padding: 12,
  horizontalGap: 100,
  verticalGap: 60,
};

const COLORS = {
  header: '#2563EB',      // Blue-600
  headerText: '#FFFFFF',
  background: '#FFFFFF',
  border: '#E5E7EB',      // Gray-200
  rowBg: '#FFFFFF',
  rowAltBg: '#F9FAFB',    // Gray-50
  text: '#374151',        // Gray-700
  typeText: '#9CA3AF',    // Gray-400
  pkIcon: '#F59E0B',      // Amber-500
  fkIcon: '#8B5CF6',      // Violet-500
  relationship: '#64748B', // Slate-500
  canvasBg: '#F8FAFC',    // Slate-50
};

// ==========================================
// MAIN ENTRY POINT
// ==========================================

export async function executeCreateERD(args: ERDArgs): Promise<string | { svg: string; data: Record<string, any> }> {
  try {
    let { tables = [], relationships = [] } = args;
    
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    
    // Dynamic topic: args → taskTitle → projectName → undefined
    const topic = args.topic || ctx?.taskTitle || ctx?.projectName;
    const title = args.title || (ctx?.projectName ? `${ctx.projectName} Database Schema` : undefined);

    logger.info('🗄️ Creating ERD with Dagre.js', {
      title,
      topic,
      tableCount: tables.length,
      relationshipCount: relationships.length,
      hasWorkflowContext: !!ctx,
    });

    // 🔧 CONTEXT ENRICHMENT: Load project context for domain-aware ERDs
    let erdContext: GenericToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          erdContext = ContextBuilder.forTool('create_erd', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for ERD', {
            projectName: erdContext?.projectName,
            industry: erdContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for ERD', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🤖 AI GENERATION MODE: If topic provided but no tables, generate with AI
    if (topic && (tables.length === 0)) {
      logger.info('🤖 AI Generation Mode: Generating ERD schema from topic', { topic, title });
      const aiResult = await generateERDWithAI(title || 'Entity Relationship Diagram', topic, erdContext, ctx);
      tables = aiResult.tables;
      relationships = aiResult.relationships;
    }

    // Input validation
    if (!tables || tables.length === 0) {
      if (topic) {
          throw new Error('❌ Failed to generate ERD data. Please try again.');
      }
      throw new Error('ERD must have at least one table. Provide tables or a topic for AI generation.');
    }

    // Normalize tables (guard against missing columns from incomplete AI output)
    const normalizedTables = tables
      .filter(table => table && table.columns && Array.isArray(table.columns))
      .map(table => ({
        ...table,
        name: table.name || 'unnamed_table',
        columns: table.columns.map(col => ({
          ...col,
          name: col.name || 'unnamed_column',
          type: col.type || 'varchar',
        })),
      }));

    // Generate SVG
    const svg = generateERDSVG({
      title: title || 'Entity Relationship Diagram',
      description: args.description,
      tables: normalizedTables,
      relationships: relationships || [],
    });

    logger.info('✅ ERD created successfully', {
      svgLength: svg.length,
      tableCount: normalizedTables.length,
    });

    // Return dual-format: SVG + structured data for chat pipeline
    return {
      svg,
      data: {
        title: title || 'Entity Relationship Diagram',
        tableCount: normalizedTables.length,
        description: args.description,
      },
    };
  } catch (error) {
    logger.error('❌ Failed to create ERD', {
      error: error instanceof Error ? error.message : 'Unknown error',
      title: args.title,
    });
    throw error;
  }
}

/**
 * 🤖 Generate ERD structure using AI
 */
async function generateERDWithAI(title: string, topic: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<{ tables: ERDTable[], relationships: ERDRelationship[] }> {
  // 🔧 Build context-aware guidance for the prompt
  let contextGuidance = '';
  if (projectContext) {
    const parts: string[] = [];
    if (projectContext.projectName) parts.push(`Product: ${projectContext.projectName}`);
    if (projectContext.industry) parts.push(`Industry: ${projectContext.industry}`);
    if (projectContext.goals?.primary) parts.push(`Purpose: ${projectContext.goals.primary}`);
    if (projectContext.targetAudience?.demographics) parts.push(`Users: ${projectContext.targetAudience.demographics}`);
    if (parts.length > 0) {
      contextGuidance = `\n\nPRODUCT CONTEXT — Design the schema for this specific product:\n${parts.join('\n')}`;
    }
  }

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate ERD: ${title}`,
    taskDescription: `Design a database schema for: ${topic}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are an expert Database Architect.

TASK: Design a professional relational database schema (ERD) for "${title}".

REQUIREMENTS:
1. Create 5-8 related tables that cover the full domain model (not just 3 basic tables)
2. Define columns with SPECIFIC types: uuid for PKs, varchar(255) for strings, decimal(10,2) for money, jsonb for nested data, timestamp for dates, boolean for flags
3. Identify Primary Keys (isPrimaryKey: true) and Foreign Keys (isForeignKey: true, references: "table.column")
4. Define 5+ relationships between tables (1:1, 1:N, N:N) — use junction tables for N:N
5. Use snake_case for all names
6. Include created_at AND updated_at timestamps on ALL tables
7. Include proper nullable annotations where appropriate
8. Design a normalized schema — no redundant columns across tables

RELATIONSHIP DESCRIPTION RULES:
- Every relationship MUST have a descriptive label explaining the relationship.
- Use clear verbs: "creates", "belongs_to", "has_many", "contains", "references".
- NEVER use "?" or empty strings as relationship descriptions.
- NEVER leave the description field blank or undefined.
- Add a "label" field to each relationship with the descriptive verb.
- Example: { "from": "users.id", "to": "invoices.user_id", "type": "1:N", "label": "creates" }

FORMAT: Return ONLY valid JSON:
{
  "tables": [
    {
      "name": "users",
      "columns": [
        { "name": "id", "type": "uuid", "isPrimaryKey": true },
        { "name": "email", "type": "varchar(255)" }
      ]
    }
  ],
  "relationships": [
    { "from": "users.id", "to": "profiles.user_id", "type": "1:1", "label": "has" }
  ]
}`,
    userPrompt: `Topic: ${topic}\nTitle: ${title}${contextGuidance}\n\nGenerate tables and relationships JSON.`,
    priority: 'quality',
    temperature: 0.5,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const parsed = result.data as { tables: ERDTable[], relationships: ERDRelationship[] };

    // Post-generation relationship description fix (T023)
    if (parsed.relationships) {
      const RELATIONSHIP_INFERENCE_MAP: Record<string, string> = {
        'users_invoices': 'creates',
        'users_projects': 'owns',
        'users_payments': 'makes',
        'invoices_items': 'contains',
        'invoices_payments': 'receives',
        'projects_tasks': 'contains',
        'projects_members': 'has',
        'orders_items': 'includes',
        'customers_orders': 'places',
      };

      for (const rel of parsed.relationships) {
        if (!rel.label || rel.label === '?' || rel.label.trim() === '') {
          const fromTable = rel.from.split('.')[0];
          const toTable = rel.to.split('.')[0];
          const key = `${fromTable.toLowerCase()}_${toTable.toLowerCase()}`;

          if (RELATIONSHIP_INFERENCE_MAP[key]) {
            rel.label = RELATIONSHIP_INFERENCE_MAP[key];
          } else if (toTable.endsWith('s') && fromTable.length < toTable.length) {
            rel.label = 'has_many';
          } else if (fromTable.includes('user') || fromTable.includes('account')) {
            rel.label = 'owns';
          } else {
            rel.label = 'relates_to';
          }
        }
      }
    }

    if (!parsed.tables) {
      throw new Error('Invalid AI response structure');
    }

    return {
      tables: parsed.tables,
      relationships: parsed.relationships || []
    };
  } catch (error) {
    logger.error('❌ Failed to parse ERD AI response', { error });
    // 🔧 CONTEXTUAL FALLBACK: Domain-aware schema with relationships
    const projectName = projectContext?.projectName?.toLowerCase().replace(/\s+/g, '_') || 'app';
    return {
      tables: [
        {
          name: 'users',
          columns: [
            { name: 'id', type: 'uuid', isPrimaryKey: true },
            { name: 'email', type: 'varchar(255)' },
            { name: 'name', type: 'varchar(100)' },
            { name: 'created_at', type: 'timestamp' },
          ]
        },
        {
          name: 'projects',
          columns: [
            { name: 'id', type: 'uuid', isPrimaryKey: true },
            { name: 'user_id', type: 'uuid', isForeignKey: true, references: 'users.id' },
            { name: 'title', type: 'varchar(200)' },
            { name: 'description', type: 'text' },
            { name: 'status', type: 'varchar(20)' },
            { name: 'created_at', type: 'timestamp' },
          ]
        },
        {
          name: `${projectName}_items`,
          columns: [
            { name: 'id', type: 'uuid', isPrimaryKey: true },
            { name: 'project_id', type: 'uuid', isForeignKey: true, references: 'projects.id' },
            { name: 'type', type: 'varchar(50)' },
            { name: 'content', type: 'jsonb' },
            { name: 'created_at', type: 'timestamp' },
          ]
        },
      ],
      relationships: [
        { from: 'users.id', to: 'projects.user_id', type: '1:N' },
        { from: 'projects.id', to: `${projectName}_items.project_id`, type: '1:N' },
      ]
    };
  }
}

// ==========================================
// SVG GENERATION
// ==========================================

function generateERDSVG(params: {
  title: string;
  description?: string;
  tables: ERDTable[];
  relationships: ERDRelationship[];
}): string {
  const { title, description, tables, relationships } = params;


  // Calculate table dimensions
  const tableDimensions = tables.map(table => {
    const maxColumnWidth = Math.max(
      ...table.columns.map(col => 
        (col.name.length + col.type.length + 3) * 7 + 40
      ),
      table.name.length * 9 + 24
    );
    const width = Math.max(TABLE_CONFIG.minWidth, maxColumnWidth);
    const height = TABLE_CONFIG.headerHeight + (table.columns.length * TABLE_CONFIG.rowHeight) + 8;
    return { name: table.name, width, height };
  });

  // Create Dagre graph
  const graph = new dagre.graphlib.Graph({ multigraph: false, compound: false });
  
  graph.setGraph({
    rankdir: 'LR', // Left to Right
    nodesep: TABLE_CONFIG.horizontalGap,
    ranksep: TABLE_CONFIG.verticalGap + 40,
    marginx: 80,
    marginy: 100,
  });

  // Add tables as nodes
  tableDimensions.forEach((dim, idx) => {
    graph.setNode(dim.name, {
      width: dim.width,
      height: dim.height,
      table: tables[idx],
    });
  });

  // Add relationships as edges
  relationships.forEach(rel => {
    const fromTable = rel.from.split('.')[0];
    const toTable = rel.to.split('.')[0];
    if (fromTable && toTable && fromTable !== toTable) {
      graph.setEdge(fromTable, toTable, { 
        relationship: rel,
        label: rel.label || '',
      });
    }
  });

  // Run Dagre layout
  dagre.layout(graph);

  // Calculate canvas size
  let maxX = 0, maxY = 0;
  graph.nodes().forEach((nodeId: string) => {
    const node = graph.node(nodeId) as { x: number; y: number; width: number; height: number } | undefined;
    if (node) {
      maxX = Math.max(maxX, node.x + node.width / 2);
      maxY = Math.max(maxY, node.y + node.height / 2);
    }
  });

  const canvasWidth = Math.max(900, maxX + 120);
  const canvasHeight = Math.max(600, maxY + 120);

  // Generate SVG
  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}" 
     xmlns="http://www.w3.org/2000/svg" style="max-width: 100%; height: auto;">
  <defs>
    <style>
      .erd-title { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; font-size: 22px; font-weight: 700; fill: #0F172A; }
      .erd-desc { font-family: 'Inter', sans-serif; font-size: 14px; fill: #64748B; }
      .table-name { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 700; fill: ${COLORS.headerText}; }
      .column-name { font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 500; fill: ${COLORS.text}; }
      .column-type { font-family: 'JetBrains Mono', 'SF Mono', monospace; font-size: 11px; fill: ${COLORS.typeText}; }
      .key-indicator { font-family: 'Inter', sans-serif; font-size: 10px; font-weight: 600; }
      .relationship-line { stroke: ${COLORS.relationship}; stroke-width: 2; fill: none; }
    </style>
    
    <!-- Arrow markers for relationships -->
    <marker id="arrow-one" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
      <path d="M 0 5 L 6 5 M 6 3 L 6 7" stroke="${COLORS.relationship}" stroke-width="2" fill="none"/>
    </marker>
    <marker id="arrow-many" markerWidth="14" markerHeight="10" refX="12" refY="5" orient="auto">
      <path d="M 0 5 L 8 5 M 8 2 L 12 5 L 8 8" stroke="${COLORS.relationship}" stroke-width="1.5" fill="none"/>
    </marker>
    
    <!-- Shadow filter -->
    <filter id="table-shadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-opacity="0.1"/>
    </filter>
  </defs>

  <!-- Background -->
  <rect width="${canvasWidth}" height="${canvasHeight}" fill="${COLORS.canvasBg}"/>

  <!-- Title -->
  <text x="${canvasWidth / 2}" y="40" class="erd-title" text-anchor="middle">${escapeXml(title)}</text>
  ${description ? `<text x="${canvasWidth / 2}" y="62" class="erd-desc" text-anchor="middle">${escapeXml(description)}</text>` : ''}

  <!-- Relationships (draw under tables) -->
  ${generateRelationshipsSVG(graph, relationships)}

  <!-- Tables -->
  ${graph.nodes().map((nodeId: string) => {
    const node = graph.node(nodeId) as any;
    if (!node || !node.table) return '';
    return generateTableSVG(node.table, node.x - node.width / 2, node.y - node.height / 2, node.width);
  }).join('\n')}

</svg>`;

  return svg;
}

// ==========================================
// TABLE SVG GENERATION
// ==========================================

function generateTableSVG(table: ERDTable, x: number, y: number, width: number): string {
  const { headerHeight, rowHeight } = TABLE_CONFIG;
  const totalHeight = headerHeight + (table.columns.length * rowHeight) + 8;

  let svg = `
  <!-- Table: ${table.name} -->
  <g transform="translate(${x}, ${y})">
    <!-- Shadow & Background -->
    <rect width="${width}" height="${totalHeight}" rx="8" ry="8" 
          fill="${COLORS.background}" stroke="${COLORS.border}" stroke-width="1" 
          filter="url(#table-shadow)"/>
    
    <!-- Header -->
    <rect width="${width}" height="${headerHeight}" rx="8" ry="8" fill="${COLORS.header}"/>
    <rect y="${headerHeight - 8}" width="${width}" height="8" fill="${COLORS.header}"/>
    <text x="${width / 2}" y="${headerHeight / 2 + 5}" class="table-name" text-anchor="middle">${escapeXml(table.name)}</text>
    
    <!-- Columns -->
    ${table.columns.map((col, idx) => {
      const rowY = headerHeight + (idx * rowHeight);
      const bgColor = idx % 2 === 0 ? COLORS.rowBg : COLORS.rowAltBg;
      const isLast = idx === table.columns.length - 1;
      
      let keyIndicator = '';
      if (col.isPrimaryKey) {
        keyIndicator = `<text x="12" y="${rowY + rowHeight / 2 + 4}" class="key-indicator" fill="${COLORS.pkIcon}">🔑</text>`;
      } else if (col.isForeignKey) {
        keyIndicator = `<text x="12" y="${rowY + rowHeight / 2 + 4}" class="key-indicator" fill="${COLORS.fkIcon}">🔗</text>`;
      }
      
      return `
      <rect x="0" y="${rowY}" width="${width}" height="${rowHeight}" 
            fill="${bgColor}" 
            ${isLast ? 'rx="0 0 8 8"' : ''}/>
      ${keyIndicator}
      <text x="${col.isPrimaryKey || col.isForeignKey ? 32 : 12}" y="${rowY + rowHeight / 2 + 4}" class="column-name">${escapeXml(col.name)}</text>
      <text x="${width - 12}" y="${rowY + rowHeight / 2 + 4}" class="column-type" text-anchor="end">${escapeXml(col.type)}</text>
      `;
    }).join('')}
  </g>`;

  return svg;
}

// ==========================================
// RELATIONSHIPS SVG GENERATION
// ==========================================

function generateRelationshipsSVG(graph: any, relationships: ERDRelationship[]): string {
  return graph.edges().map((edge: { v: string; w: string }) => {
    const fromNode = graph.node(edge.v) as { x: number; y: number; width: number; height: number } | undefined;
    const toNode = graph.node(edge.w) as { x: number; y: number; width: number; height: number } | undefined;
    
    if (!fromNode || !toNode) return '';

    // Find the relationship for this edge
    const rel = relationships.find(r => {
      const fromTable = r.from.split('.')[0];
      const toTable = r.to.split('.')[0];
      return fromTable === edge.v && toTable === edge.w;
    });

    // Calculate connection points (right side of from, left side of to)
    const fromX = fromNode.x + fromNode.width / 2;
    const fromY = fromNode.y;
    const toX = toNode.x - toNode.width / 2;
    const toY = toNode.y;

    // Create smooth bezier curve
    const midX = (fromX + toX) / 2;
    const path = `M ${fromX},${fromY} C ${midX},${fromY} ${midX},${toY} ${toX},${toY}`;

    // Select marker based on relationship type
    let markerEnd = 'url(#arrow-one)';
    if (rel?.type === '1:N' || rel?.type === 'N:N') {
      markerEnd = 'url(#arrow-many)';
    }

    return `
    <path d="${path}" class="relationship-line" marker-end="${markerEnd}"/>
    `;
  }).join('\n');
}

// ==========================================
// UTILITIES
// ==========================================

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
