/**
 * User Flow Diagram - Professional SVG Template
 *
 * Renders a flowchart-style user flow with:
 * - Start/End nodes (rounded rectangles)
 * - Action nodes (rectangles)
 * - Decision nodes (diamonds)
 * - Screen nodes (device frames)
 * - System process nodes (cylinders)
 * - Connecting arrows with labels
 */

import { UserFlowData } from '../types';

export function renderUserFlow(data: UserFlowData): string {
  // Auto-layout algorithm - simple hierarchical layout
  const layout = calculateLayout(data);

  const width = Math.max(1200, layout.width + 100);
  const height = Math.max(800, layout.height + 100);
  // padding calculated but not used (layout handles spacing)

  const colors = {
    start: '#10B981',
    end: '#EF4444',
    action: '#6172F3',
    decision: '#F59E0B',
    screen: '#8B5CF6',
    system: '#06B6D4',
    arrow: '#636466',
    text: '#0F1013',
    textLight: '#636466',
    border: '#E7E7E9',
  };

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .node-text { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 500; fill: white; text-anchor: middle; }
      .node-desc { font-family: 'Inter', sans-serif; font-size: 11px; fill: white; text-anchor: middle; }
      .edge-label { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${colors.textLight}; text-anchor: middle; }
      .title { font-family: 'Inter', sans-serif; font-size: 24px; font-weight: 700; fill: ${colors.text}; }
      .subtitle { font-family: 'Inter', sans-serif; font-size: 14px; fill: ${colors.textLight}; }
    </style>

    <!-- Arrow marker -->
    <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
      <polygon points="0 0, 10 3, 0 6" fill="${colors.arrow}" />
    </marker>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="white"/>

  <!-- Header -->
  <text x="${width / 2}" y="35" class="title" text-anchor="middle">${escapeXml(data.title)}</text>
  ${data.description ? `<text x="${width / 2}" y="55" class="subtitle" text-anchor="middle">${escapeXml(data.description)}</text>` : ''}

  <!-- Edges (draw first so they're behind nodes) -->
  ${data.edges.map(edge => {
    const fromNode = layout.nodes.find(n => n.id === edge.from);
    const toNode = layout.nodes.find(n => n.id === edge.to);
    if (!fromNode || !toNode) return '';

    // Calculate connection points
    const fromPoint = getNodeConnectionPoint(fromNode, toNode);
    const toPoint = getNodeConnectionPoint(toNode, fromNode);

    // ✅ IMPROVED: Orthogonal path routing (NO curves that overlap!)
    const path = calculateOrthogonalPathSegments(fromPoint, toPoint, fromNode, toNode);
    const midX = (fromPoint.x + toPoint.x) / 2;
    const midY = (fromPoint.y + toPoint.y) / 2;

    return `
    <!-- Edge: ${edge.from} -> ${edge.to} -->
    <path d="${path}"
          stroke="${colors.arrow}" stroke-width="2" fill="none" marker-end="url(#arrowhead)"/>
    ${edge.label ? `
    <text x="${midX}" y="${midY - 10}" class="edge-label">${escapeXml(edge.label)}</text>
    ` : ''}
    ${edge.condition ? `
    <text x="${midX}" y="${midY + 5}" class="edge-label" font-style="italic">[${escapeXml(edge.condition)}]</text>
    ` : ''}
    `;
  }).join('\n  ')}

  <!-- Nodes -->
  ${layout.nodes.map(node => {
    const nodeData = data.nodes.find(n => n.id === node.id)!;
    return renderNode(node, nodeData, colors);
  }).join('\n  ')}

</svg>`;

  return svg;
}

interface LayoutNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: string;
}

interface Layout {
  nodes: LayoutNode[];
  width: number;
  height: number;
}

function calculateLayout(data: UserFlowData): Layout {
  // Simple hierarchical layout
  const nodeWidth = 180;
  const nodeHeight = 60;
  const horizontalGap = 100;
  const verticalGap = 100;
  const startY = 100;

  // Build adjacency list
  const adjacency = new Map<string, string[]>();
  data.edges.forEach(edge => {
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from)!.push(edge.to);
  });

  // Find root nodes (no incoming edges)
  const hasIncoming = new Set(data.edges.map(e => e.to));
  const roots = data.nodes.filter(n => !hasIncoming.has(n.id));

  // BFS layout
  const positioned = new Map<string, LayoutNode>();
  const queue: Array<{ id: string; level: number; column: number }> = [];

  roots.forEach((root, i) => {
    queue.push({ id: root.id, level: 0, column: i });
  });

  const levelCounts = new Map<number, number>();

  while (queue.length > 0) {
    const { id, level } = queue.shift()!;

    if (positioned.has(id)) continue;

    const node = data.nodes.find(n => n.id === id)!;
    const levelCount = levelCounts.get(level) || 0;

    const x = 50 + (nodeWidth + horizontalGap) * levelCount;
    const y = startY + level * (nodeHeight + verticalGap);

    positioned.set(id, {
      id,
      x,
      y,
      width: nodeWidth,
      height: nodeHeight,
      type: node.type,
    });

    levelCounts.set(level, levelCount + 1);

    // Add children to queue
    const children = adjacency.get(id) || [];
    children.forEach((childId, i) => {
      if (!positioned.has(childId)) {
        queue.push({ id: childId, level: level + 1, column: i });
      }
    });
  }

  const nodes = Array.from(positioned.values());
  const maxX = Math.max(...nodes.map(n => n.x + n.width));
  const maxY = Math.max(...nodes.map(n => n.y + n.height));

  return { nodes, width: maxX, height: maxY };
}

function renderNode(layout: LayoutNode, node: any, colors: any): string {
  const { x, y, width, height } = layout;
  const cx = x + width / 2;
  const cy = y + height / 2;

  switch (node.type) {
    case 'start':
      return `
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="30"
            fill="${colors.start}" stroke="none"/>
      <text x="${cx}" y="${cy + 5}" class="node-text">${escapeXml(node.label)}</text>
      `;

    case 'end':
      return `
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="30"
            fill="${colors.end}" stroke="none"/>
      <text x="${cx}" y="${cy + 5}" class="node-text">${escapeXml(node.label)}</text>
      `;

    case 'decision':
      const diamond = `${cx},${y} ${x + width},${cy} ${cx},${y + height} ${x},${cy}`;
      return `
      <polygon points="${diamond}" fill="${colors.decision}" stroke="none"/>
      <text x="${cx}" y="${cy}" class="node-text">${escapeXml(truncate(node.label, 35))}</text>
      ${node.description ? `<text x="${cx}" y="${cy + 15}" class="node-desc">${escapeXml(truncate(node.description, 40))}</text>` : ''}
      `;

    case 'screen':
      return `
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8"
            fill="${colors.screen}" stroke="white" stroke-width="3"/>
      <text x="${cx}" y="${cy}" class="node-text">${escapeXml(truncate(node.label, 32))}</text>
      ${node.description ? `<text x="${cx}" y="${cy + 15}" class="node-desc">${escapeXml(truncate(node.description, 38))}</text>` : ''}
      `;

    case 'system':
      // Cylinder shape
      const ellipseRy = 10;
      return `
      <ellipse cx="${cx}" cy="${y + ellipseRy}" rx="${width / 2}" ry="${ellipseRy}"
               fill="${colors.system}" stroke="none"/>
      <rect x="${x}" y="${y + ellipseRy}" width="${width}" height="${height - ellipseRy * 2}"
            fill="${colors.system}" stroke="none"/>
      <ellipse cx="${cx}" cy="${y + height - ellipseRy}" rx="${width / 2}" ry="${ellipseRy}"
               fill="${colors.system}" stroke="none"/>
      <text x="${cx}" y="${cy}" class="node-text">${escapeXml(truncate(node.label, 32))}</text>
      `;

    case 'action':
    default:
      return `
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="4"
            fill="${colors.action}" stroke="none"/>
      <text x="${cx}" y="${cy}" class="node-text">${escapeXml(truncate(node.label, 35))}</text>
      ${node.description ? `<text x="${cx}" y="${cy + 15}" class="node-desc">${escapeXml(truncate(node.description, 40))}</text>` : ''}
      `;
  }
}

function getNodeConnectionPoint(from: LayoutNode, to: LayoutNode) {
  const fromCx = from.x + from.width / 2;
  const fromCy = from.y + from.height / 2;
  const toCx = to.x + to.width / 2;
  const toCy = to.y + to.height / 2;

  // Determine which side to connect from
  if (toCx > fromCx + from.width / 2) {
    // Connect from right
    return { x: from.x + from.width, y: fromCy };
  } else if (toCx < fromCx - from.width / 2) {
    // Connect from left
    return { x: from.x, y: fromCy };
  } else if (toCy > fromCy) {
    // Connect from bottom
    return { x: fromCx, y: from.y + from.height };
  } else {
    // Connect from top
    return { x: fromCx, y: from.y };
  }
}

/**
 * ✅ Calculate Orthogonal Path with Multiple Segments
 * Manhattan-style routing: Only horizontal and vertical lines, no curves!
 */
function calculateOrthogonalPathSegments(
  from: { x: number; y: number },
  to: { x: number; y: number },
  _fromNode: LayoutNode,
  _toNode: LayoutNode
): string {
  // Node centers calculated but not used (points array handles routing)

  // Simple 3-segment orthogonal path
  // Vertical → Horizontal → Vertical (or Horizontal → Vertical → Horizontal)
  
  const dx = to.x - from.x;
  const dy = to.y - from.y;

  // If primarily vertical flow
  if (Math.abs(dy) > Math.abs(dx)) {
    const midY = (from.y + to.y) / 2;
    return `M ${from.x},${from.y} L ${from.x},${midY} L ${to.x},${midY} L ${to.x},${to.y}`;
  } else {
    // Primarily horizontal flow
    const midX = (from.x + to.x) / 2;
    return `M ${from.x},${from.y} L ${midX},${from.y} L ${midX},${to.y} L ${to.x},${to.y}`;
  }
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
 * ✅ SMART TRUNCATE: Truncates at word boundaries for better readability
 * Increased limits to show more text without ugly mid-word cuts
 */
function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  
  // Try to truncate at word boundary
  const truncated = text.substring(0, maxLength - 3);
  const lastSpace = truncated.lastIndexOf(' ');
  
  // If there's a space in the last 30% of the string, use it
  if (lastSpace > maxLength * 0.7) {
    return text.substring(0, lastSpace) + '...';
  }
  
  return truncated + '...';
}
