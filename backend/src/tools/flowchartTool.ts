import { logger } from '../config/logger';
import dagre from 'dagre';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🎨 PRODUCTION-READY FLOWCHART TOOL (Dagre.js)
 * 
 * Uses Dagre.js for professional, FigJam-style flowcharts
 * - Automatic layout (Dagre handles positioning)
 * - Compact, responsive design
 * - Professional styling
 * - Production-ready library (works in Node.js!)
 * 
 * NOT for wireframes or static diagrams - this is for PROCESS FLOWS
 * 🚀 AI GENERATION MODE: Generates flowcharts from topic if nodes/edges missing.
 */

interface FlowchartNode {
  id: string;
  type: 'start' | 'end' | 'process' | 'decision' | 'input' | 'output';
  label: string;
  description?: string;
}

interface FlowchartEdge {
  from: string;
  to: string;
  label?: string; // For decision branches: "Yes", "No", "Error", etc.
  condition?: string;
}

interface FlowchartArgs {
  title: string;
  topic?: string;
  description?: string;
  nodes?: FlowchartNode[];
  edges?: FlowchartEdge[];
  orientation?: 'vertical' | 'horizontal'; // Default: horizontal (left-to-right)
  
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

// Improved sizing configuration for better readability
const NODE_CONFIG = {
  width: 200, // Increased from 160 for better text readability
  height: 70, // Increased from 60
  decisionWidth: 140, // Diamond width (increased from 120)
  decisionHeight: 140, // Diamond height (increased from 120)
  padding: 14, // Internal padding
  horizontalGap: 60, // Space between nodes (increased for clarity)
  verticalGap: 70, // Space between levels (increased for clarity)
};

// ... (Colors constant remains same, skipping for brevity in implementation but keeping in file)
const COLORS = {
  start: '#059669', // Emerald green
  startLight: '#10B981',
  end: '#DC2626', // Red
  endLight: '#EF4444',
  process: '#2563EB', // Blue
  processLight: '#3B82F6',
  decision: '#D97706', // Amber
  decisionLight: '#F59E0B',
  input: '#7C3AED', // Purple
  inputLight: '#8B5CF6',
  output: '#0891B2', // Cyan
  outputLight: '#06B6D4',
  arrow: '#475569', // Slate
  text: '#FFFFFF', // White text on nodes
  textDark: '#1E293B', // Dark text for labels
  background: '#FFFFFF',
  legendBg: '#F8FAFC',
};

/**
 * 🎯 Create Flowchart (Main Entry Point)
 */
export async function executeCreateFlowchart(args: FlowchartArgs): Promise<string | { svg: string; data: Record<string, any> }> {
  try {
    let { nodes = [], edges = [] } = args;
    
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for flowchart
    let chartContext: GenericToolContext | null = null;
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
          chartContext = ContextBuilder.forTool('create_flowchart', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for flowchart', {
            projectName: chartContext?.projectName,
            industry: chartContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for flowchart', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // Dynamic topic: args → taskTitle → default
    const topic = args.topic || ctx?.taskTitle || ctx?.projectName;
    const title = args.title || (ctx?.taskTitle ? `${ctx.taskTitle} Flow` : undefined);
    const orientation = args.orientation || 'horizontal';

    logger.info('📊 Creating Flowchart', {
      title,
      topic,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      orientation,
      hasWorkflowContext: !!ctx,
    });

    // 🤖 AI GENERATION MODE: If topic provided but no nodes, generate with AI
    if (topic && (nodes.length === 0 || edges.length === 0)) {
      logger.info('🤖 AI Generation Mode: Generating flowchart from topic', { topic, title });

      // 📊 Emit progress: Starting AI generation (40%)
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'generating_flowchart',
            message: 'AI is generating flowchart structure with nodes and decision points...',
            percentage: 40,
            toolName: 'create_flowchart',
          },
        });
      }

      const aiResult = await generateFlowchartWithAI(title || 'Flowchart', topic, chartContext, ctx);
      nodes = aiResult.nodes;
      edges = aiResult.edges;
    }

    // ✅ Input validation and normalization
    if (!nodes || nodes.length === 0) {
      if (topic) {
          throw new Error('❌ Failed to generate flowchart data. Please try again.');
      }
      throw new Error('Flowchart must have at least one node. Provide nodes or a topic for AI generation.');
    }

    if (!edges || edges.length === 0) {
      logger.warn('⚠️ Flowchart has no edges - creating single node flowchart');
    }

    // Normalize nodes (handle string arrays from agent)
    const normalizedNodes: FlowchartNode[] = nodes.map((node: any, index: number) => {
      if (typeof node === 'string') {
        return {
          id: `node_${index}`,
          type: 'process' as const,
          label: node,
        };
      }
      return node;
    });

    // Normalize edges
    const normalizedEdges: FlowchartEdge[] = (edges || []).map((edge: any) => {
      if (typeof edge === 'string') {
        const parts = edge.split('->').map((s: string) => s.trim());
        return {
          from: parts[0],
          to: parts[1] || parts[0],
        };
      }
      return edge;
    });

    // ✅ Generate SVG with Dagre layout
    const svg = generateFlowchartSVG({
      title: title || 'Flowchart',
      description: args.description,
      nodes: normalizedNodes,
      edges: normalizedEdges,
      orientation,
    });

    logger.info('✅ Flowchart created successfully with Dagre', {
      svgLength: svg.length,
      nodeCount: normalizedNodes.length,
    });

    // 📊 Emit progress: Flowchart complete (100%)
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'flowchart_complete',
          message: `Flowchart created with ${normalizedNodes.length} nodes and ${normalizedEdges.length} connections`,
          percentage: 100,
          toolName: 'create_flowchart',
        },
      });
    }

    // Return dual-format: SVG + structured data for chat pipeline
    return {
      svg,
      data: {
        title: title || 'Flowchart',
        description: args.description,
        nodeCount: normalizedNodes.length,
      },
    };
  } catch (error) {
    logger.error('Failed to create flowchart', {
      error: error instanceof Error ? error.message : 'Unknown error',
      title: args.title,
    });
    throw error;
  }
}

/**
 * 🤖 AL Algorithm to generate flowchart structure
 */
async function generateFlowchartWithAI(title: string, topic: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<{ nodes: FlowchartNode[], edges: FlowchartEdge[] }> {
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Flowchart: ${title}`,
    taskDescription: `Create a professional flowchart about: ${topic}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are an expert Process Engineer creating clear, logical flowcharts.

TASK: Generate a structured flowchart for "${title}".

REQUIREMENTS:
1. Start with a 'start' node and end with an 'end' node
2. Include at least one 'decision' node (diamond) with branching paths
3. Use 'process' nodes for actions
4. Ensure all nodes are connected via edges
5. Label edges coming from decisions (e.g., "Yes", "No")
6. Create 5-10 nodes total for clarity

FORMAT: Return ONLY valid JSON:
{
  "nodes": [
    { "id": "start", "type": "start", "label": "Start Process" },
    { "id": "check", "type": "decision", "label": "Valid ID?" },
    { "id": "end", "type": "end", "label": "Success" }
  ],
  "edges": [
    { "from": "start", "to": "check" },
    { "from": "check", "to": "end", "label": "Yes" }
  ]
}`,
    userPrompt: `Topic: ${topic}\nTitle: ${title}${projectContext?.projectName ? `\nProduct: ${projectContext.projectName}` : ''}${projectContext?.industry ? `\nIndustry: ${projectContext.industry}` : ''}${projectContext?.goals?.primary ? `\nGoal: ${projectContext.goals.primary}` : ''}\n\nGenerate nodes and edges JSON.`,
    priority: 'quality',
    temperature: 0.5, // Lower temperature for logic
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const parsed = result.data as { nodes: FlowchartNode[], edges: FlowchartEdge[] };
    
    if (!parsed.nodes || !parsed.edges) {
      throw new Error('Invalid AI response structure');
    }
    
    return parsed;
  } catch (error) {
    logger.error('❌ Failed to parse flowchart AI response', { error });
    // Throw error so SessionService can handle it via card fallback mechanism
    throw new Error('Flowchart generation failed — AI response could not be parsed. Please retry.');
  }
}


/**
 * 🎨 Generate SVG with Dagre Layout
 */
function generateFlowchartSVG(params: {
  title: string;
  description?: string;
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
  orientation: string;
}): string {
  const { title, description, nodes, edges } = params;
  const isHorizontal = params.orientation === 'horizontal';

  // ✅ Create Dagre graph using graphlib
  const graph = new dagre.graphlib.Graph({ multigraph: false, compound: false });

  // Set graph direction
  const rankDir = isHorizontal ? 'LR' : 'TB'; // Top-Bottom or Left-Right
  graph.setGraph({
    rankdir: rankDir,
    nodesep: (isHorizontal ? NODE_CONFIG.verticalGap : NODE_CONFIG.horizontalGap) + 20,
    ranksep: (isHorizontal ? NODE_CONFIG.horizontalGap : NODE_CONFIG.verticalGap) + 40,
    marginx: isHorizontal ? 90 : 60,
    marginy: isHorizontal ? 60 : 80,
    // ✅ FIX: Enable edge label positioning
    edgesep: 5,
    // ✅ FIX: Better node alignment
    align: 'UL', // Up-Left alignment for cleaner look
  });

  // ✅ Add nodes with proper dimensions
  nodes.forEach(node => {
    const isDecision = node.type === 'decision';
    const width = isDecision ? NODE_CONFIG.decisionWidth : NODE_CONFIG.width;
    const height = isDecision ? NODE_CONFIG.decisionHeight : NODE_CONFIG.height;

    graph.setNode(node.id, {
      width,
      height,
      label: node.label,
      type: node.type,
      description: node.description,
    });
  });

  // ✅ Add edges
  edges.forEach(edge => {
    graph.setEdge(edge.from, edge.to, {
      label: edge.label || edge.condition || '',
    });
  });

  // ✅ Run Dagre layout algorithm
  dagre.layout(graph);

  // ✅ Calculate canvas size
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  graph.nodes().forEach((nodeId: string) => {
    const node = graph.node(nodeId) as { x: number; y: number; width: number; height: number } | undefined;
    if (node) {
      minX = Math.min(minX, node.x - node.width / 2);
      minY = Math.min(minY, node.y - node.height / 2);
      maxX = Math.max(maxX, node.x + node.width / 2);
      maxY = Math.max(maxY, node.y + node.height / 2);
    }
  });

  const minWidth = isHorizontal ? 1000 : 700;
  const minHeight = isHorizontal ? 500 : 500;
  const canvasWidth = Math.max(minWidth, maxX - minX + 400); // Increased padding for legend separation
  const canvasHeight = Math.max(minHeight, maxY - minY + 200); // Extra space for legend

  // Legend configuration
  const legendItems = [
    { type: 'start', label: 'Start', shape: 'oval' },
    { type: 'end', label: 'End', shape: 'oval' },
    { type: 'process', label: 'Process/Step', shape: 'rect' },
    { type: 'decision', label: 'Decision', shape: 'diamond' },
    { type: 'input', label: 'Input', shape: 'parallelogram' },
    { type: 'output', label: 'Output', shape: 'parallelogram' },
  ];
  
  const legendWidth = 160;
  const legendItemHeight = 28;
  const legendHeight = legendItems.length * legendItemHeight + 40;
  const legendX = canvasWidth - legendWidth - 20;
  const legendY = 20;

  // ✅ Generate SVG with improved styling
  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}" xmlns="http://www.w3.org/2000/svg" style="max-width: 100%; height: auto; display: block;">
  <defs>
    <style>
      .flowchart-title { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 24px; font-weight: 700; fill: #0F1013; }
      .flowchart-desc { font-family: 'Inter', sans-serif; font-size: 14px; fill: #64748B; }
      .node-label { font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 600; fill: ${COLORS.text}; text-anchor: middle; dominant-baseline: middle; }
      .edge-label { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600; fill: ${COLORS.textDark}; text-anchor: middle; dominant-baseline: middle; pointer-events: none; }
      .legend-title { font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 700; fill: #334155; text-transform: uppercase; letter-spacing: 0.5px; }
      .legend-text { font-family: 'Inter', sans-serif; font-size: 11px; fill: #64748B; }
    </style>
    
    <!-- Gradients for each node type -->
    <linearGradient id="grad-start" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.startLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.start};stop-opacity:1" />
    </linearGradient>
    <linearGradient id="grad-end" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.endLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.end};stop-opacity:1" />
    </linearGradient>
    <linearGradient id="grad-process" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.processLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.process};stop-opacity:1" />
    </linearGradient>
    <linearGradient id="grad-decision" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.decisionLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.decision};stop-opacity:1" />
    </linearGradient>
    <linearGradient id="grad-input" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.inputLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.input};stop-opacity:1" />
    </linearGradient>
    <linearGradient id="grad-output" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:${COLORS.outputLight};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${COLORS.output};stop-opacity:1" />
    </linearGradient>
    
    <!-- Arrow marker with improved visibility -->
    <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3.5" orient="auto" markerUnits="strokeWidth">
      <polygon points="0 0, 10 3.5, 0 7" fill="${COLORS.arrow}" />
    </marker>
    
    <!-- Drop shadow filter -->
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.12"/>
    </filter>
  </defs>

  <!-- Background -->
  <rect width="${canvasWidth}" height="${canvasHeight}" fill="${COLORS.background}"/>

  <!-- Title & Description -->
  <text x="40" y="40" class="flowchart-title">${escapeXml(title)}</text>
  ${description ? `<text x="40" y="62" class="flowchart-desc">${escapeXml(description)}</text>` : ''}




  <!-- Edges (draw first, behind nodes) -->
  ${graph.edges().map((edge: { v: string; w: string; name?: string }) => {
    const edgeData = graph.edge(edge.v, edge.w) as { label?: string; points?: Array<{ x: number; y: number }> };
    const fromNode = graph.node(edge.v) as { x: number; y: number; width: number; height: number } | undefined;
    const toNode = graph.node(edge.w) as { x: number; y: number; width: number; height: number } | undefined;
    
    if (!fromNode || !toNode) return '';

    // ✅ FIX: Use Dagre's own edge routing points (prevents overlapping)
    const points = edgeData.points || [];
    
    let path = '';
    if (points.length > 0) {
      // Use Dagre's calculated points for professional routing
      path = `M ${points[0].x},${points[0].y}`;
      for (let i = 1; i < points.length; i++) {
        path += ` L ${points[i].x},${points[i].y}`;
      }
    } else {
      // Fallback: Simple orthogonal path
      const fromX = fromNode.x;
      const fromY = fromNode.y;
      const toX = toNode.x;
      const toY = toNode.y;
      const midY = (fromY + toY) / 2;
      path = `M ${fromX},${fromY} L ${fromX},${midY} L ${toX},${midY} L ${toX},${toY}`;
    }

    // ✅ FIX: Professional label positioning (above arrow, centered)
    const labelText = edgeData.label || '';
    let labelX = 0, labelY = 0;
    
    if (labelText) {
      if (points.length > 0) {
        // Use middle point of edge for label
        const midIdx = Math.floor(points.length / 2);
        labelX = points[midIdx].x;
        // ✅ FIX: Position label above path
        // With dominant-baseline: middle, text center is at labelY
        // Place text center 14px above path (6px text half-height + 8px padding)
        labelY = points[midIdx].y - 14;
      } else {
        // Fallback positioning
        const fromX = fromNode.x;
        const fromY = fromNode.y;
        const toX = toNode.x;
        const toY = toNode.y;
        labelX = (fromX + toX) / 2;
        labelY = (fromY + toY) / 2 - 14;
      }
    }

    // ✅ FIX: Better text width estimation (12px font = ~6.5px per character average for Inter font)
    const textWidth = labelText.length * 6.5;
    const padding = 10; // Increased padding for better readability
    const labelHeight = 20; // Height of label background
    // Background rect: centered on labelY (text center), so top = labelY - labelHeight/2
    const labelBgY = labelY - labelHeight / 2;
    
    const labelBg = labelText ? `
      <rect x="${labelX - textWidth / 2 - padding}" y="${labelBgY}" 
            width="${textWidth + padding * 2}" height="${labelHeight}" 
            rx="6" fill="#FFFFFF" opacity="0.98" stroke="${COLORS.arrow}" stroke-width="1.5"/>
    ` : '';

    return `
  <!-- Edge: ${edge.v} → ${edge.w} -->
  <g>
    <path d="${path}" stroke="${COLORS.arrow}" stroke-width="2" fill="none" marker-end="url(#arrowhead)"/>
    ${labelText ? `${labelBg}
      <text x="${labelX}" y="${labelY}" class="edge-label">${escapeXml(labelText)}</text>` : ''}
  </g>
    `;
  }).join('\n')}

  <!-- Nodes -->
  ${graph.nodes().map((nodeId: string) => {
    const node = graph.node(nodeId) as { x: number; y: number; width: number; height: number; type?: string; label?: string } | undefined;
    if (!node) return '';

    const x = node.x;
    const y = node.y;
    const width = node.width;
    const height = node.height;
    const nodeType = node.type || 'process';
    
    // Use gradient fill instead of solid color
    const gradientId = `url(#grad-${nodeType})`;

    // Wrap text with increased spacing
    const wrappedText = wrapText(node.label || '', width - 24);
    const lineHeight = 16;
    const textY = y - ((wrappedText.length - 1) * lineHeight) / 2;

    let shape = '';

    switch (nodeType) {
      case 'start':
      case 'end':
        // Oval (rounded rectangle) with gradient and shadow
        shape = `<rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" 
                      rx="${height / 2}" ry="${height / 2}" 
                      fill="${gradientId}" stroke="none" filter="url(#shadow)"/>`;
        break;

      case 'decision':
        // Diamond with gradient and shadow
        const points = `${x},${y - height / 2} ${x + width / 2},${y} ${x},${y + height / 2} ${x - width / 2},${y}`;
        shape = `<polygon points="${points}" fill="${gradientId}" stroke="none" filter="url(#shadow)"/>`;
        break;

      case 'input':
      case 'output':
        // Parallelogram with gradient and shadow
        const offset = 12;
        const paraPoints = nodeType === 'input'
          ? `${x - width / 2 + offset},${y - height / 2} ${x + width / 2},${y - height / 2} ${x + width / 2 - offset},${y + height / 2} ${x - width / 2},${y + height / 2}`
          : `${x - width / 2},${y - height / 2} ${x + width / 2 - offset},${y - height / 2} ${x + width / 2},${y + height / 2} ${x - width / 2 + offset},${y + height / 2}`;
        shape = `<polygon points="${paraPoints}" fill="${gradientId}" stroke="none" filter="url(#shadow)"/>`;
        break;

      case 'process':
      default:
        // Rectangle with gradient, rounded corners, and shadow
        shape = `<rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" 
                      rx="8" ry="8" 
                      fill="${gradientId}" stroke="none" filter="url(#shadow)"/>`;
        break;
    }

    return `
  <!-- Node: ${nodeId} (${nodeType}) -->
  <g>
    ${shape}
    ${wrappedText.map((line, i) => `<text x="${x}" y="${textY + i * lineHeight}" class="node-label">${escapeXml(line)}</text>`).join('\n    ')}
  </g>
    `;
  }).join('\n')}

  <!-- Legend Box (Moved to end to stay on top) -->
  <g transform="translate(${legendX}, ${legendY})">
    <rect width="${legendWidth}" height="${legendHeight}" rx="8" fill="${COLORS.legendBg}" stroke="#E2E8F0" stroke-width="1"/>
    <text x="12" y="22" class="legend-title">Legend</text>
    ${legendItems.map((item, i) => {
      const itemY = 36 + i * legendItemHeight;
      const iconSize = 16;
      const iconX = 12;
      const iconY = itemY + 4;
      let icon = '';
      
      const colorKey = item.type as keyof typeof COLORS;
      const color = COLORS[colorKey] || COLORS.process;
      
      switch (item.shape) {
        case 'oval':
          icon = `<rect x="${iconX}" y="${iconY}" width="${iconSize}" height="${iconSize * 0.6}" rx="${iconSize * 0.3}" fill="${color}"/>`;
          break;
        case 'diamond':
          const cx = iconX + iconSize / 2;
          const cy = iconY + iconSize / 2;
          icon = `<polygon points="${cx},${cy - iconSize/2} ${cx + iconSize/2},${cy} ${cx},${cy + iconSize/2} ${cx - iconSize/2},${cy}" fill="${color}"/>`;
          break;
        case 'parallelogram':
          const offset = 3;
          icon = `<polygon points="${iconX + offset},${iconY} ${iconX + iconSize},${iconY} ${iconX + iconSize - offset},${iconY + iconSize * 0.7} ${iconX},${iconY + iconSize * 0.7}" fill="${color}"/>`;
          break;
        default:
          icon = `<rect x="${iconX}" y="${iconY}" width="${iconSize}" height="${iconSize * 0.65}" rx="3" fill="${color}"/>`;
      }
      
      return `${icon}<text x="36" y="${itemY + 12}" class="legend-text">${item.label}</text>`;
    }).join('\n    ')}
  </g>

</svg>`;

  return svg;
}

/**
 * 📝 Text Utilities
 */
function wrapText(text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  words.forEach(word => {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    // Improved estimation: 8px per character for 14px Inter font
    if (testLine.length * 8 <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  });
  if (currentLine) lines.push(currentLine);

  return lines.slice(0, 3); // Allow up to 3 lines for better readability
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 🎯 Create User Flow (Convenience wrapper)
 */
export async function executeCreateUserFlow(args: {
  title: string;
  steps: string[];
  decisions?: Array<{ step: string; options: string[] }>;
  errorPaths?: Array<{ from: string; error: string; recovery: string }>;
}): Promise<string | { svg: string; data: Record<string, any> }> {
  logger.info('👤 Creating User Flow (via Flowchart)', {
    title: args.title,
    stepCount: args.steps.length,
  });

  // Convert simplified args to full flowchart format
  const nodes: FlowchartNode[] = [
    { id: 'start', type: 'start', label: 'Start' },
  ];

  const edges: FlowchartEdge[] = [];
  let prevId = 'start';

  // Add steps
  args.steps.forEach((step, idx) => {
    const nodeId = `step_${idx}`;
    nodes.push({
      id: nodeId,
      type: 'process',
      label: step,
    });
    edges.push({ from: prevId, to: nodeId });
    prevId = nodeId;
  });

  // Add decisions
  if (args.decisions && args.decisions.length > 0) {
    args.decisions.forEach((decision, idx) => {
      const decisionId = `decision_${idx}`;
      nodes.push({
        id: decisionId,
        type: 'decision',
        label: decision.step,
      });
      edges.push({ from: prevId, to: decisionId });

      decision.options.forEach((option, optIdx) => {
        const optionId = `option_${idx}_${optIdx}`;
        nodes.push({
          id: optionId,
          type: 'process',
          label: option,
        });
        edges.push({
          from: decisionId,
          to: optionId,
          label: option.substring(0, 15),
        });
      });
    });
  }

  // Add end
  nodes.push({ id: 'end', type: 'end', label: 'End' });
  edges.push({ from: prevId, to: 'end' });

  // Add error paths if provided
  if (args.errorPaths && args.errorPaths.length > 0) {
    args.errorPaths.forEach((errorPath, idx) => {
      const errorId = `error_${idx}`;
      nodes.push({
        id: errorId,
        type: 'process',
        label: errorPath.error,
      });
      edges.push({
        from: errorPath.from,
        to: errorId,
        label: 'Error',
      });

      if (errorPath.recovery) {
        const recoveryId = `recovery_${idx}`;
        nodes.push({
          id: recoveryId,
          type: 'process',
          label: errorPath.recovery,
        });
        edges.push({ from: errorId, to: recoveryId });
      }
    });
  }

  return executeCreateFlowchart({
    title: args.title,
    nodes,
    edges,
    orientation: 'vertical',
  });
}
