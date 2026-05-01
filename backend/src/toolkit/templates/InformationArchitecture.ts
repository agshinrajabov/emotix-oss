/**
 * Information Architecture SVG Template
 *
 * Renders a professional IA diagram with:
 * - Sticky note style nodes with soft shadows
 * - Dot grid background
 * - Organic curved connectors
 * - Playful pastel colors
 * - Hierarchical tree layout
 * - Best practice IA structure
 */

import { InformationArchitectureData, IANode } from '../types';

interface PositionedNode {
  node: IANode;
  x: number;
  y: number;
  width: number;
  height: number;
  level: number;
  colorSet: ColorSet;
  children: PositionedNode[];
}

interface ColorSet {
  bg: string;
  border: string;
  shadow: string;
  text: string;
}

// Pastel sticky note colors
const STICKY_COLORS: ColorSet[] = [
  { bg: '#FEF9C3', border: '#FDE047', shadow: '#FBBF24', text: '#92400E' }, // Yellow (Root)
  { bg: '#DBEAFE', border: '#93C5FD', shadow: '#3B82F6', text: '#1E40AF' }, // Blue
  { bg: '#D1FAE5', border: '#6EE7B7', shadow: '#10B981', text: '#065F46' }, // Green
  { bg: '#FCE7F3', border: '#F9A8D4', shadow: '#EC4899', text: '#9D174D' }, // Pink
  { bg: '#E9D5FF', border: '#C4B5FD', shadow: '#8B5CF6', text: '#5B21B6' }, // Purple
  { bg: '#FFEDD5', border: '#FDBA74', shadow: '#F97316', text: '#9A3412' }, // Orange
  { bg: '#CFFAFE', border: '#67E8F9', shadow: '#06B6D4', text: '#0E7490' }, // Cyan
  { bg: '#FEE2E2', border: '#FCA5A5', shadow: '#EF4444', text: '#991B1B' }, // Red
];

// Layout configuration
const CONFIG = {
  nodeWidth: 200,
  nodeHeight: 80,
  rootWidth: 280,
  rootHeight: 100,
  childWidth: 160,
  childHeight: 65,
  grandchildWidth: 140,
  grandchildHeight: 55,
  horizontalGap: 40,
  verticalGap: 120,
  padding: 80,
  dotSpacing: 24,
};

export function renderInformationArchitecture(data: InformationArchitectureData): string {
  // Build positioned tree
  const tree = buildPositionedTree(data);
  
  // Calculate canvas dimensions
  const bounds = calculateBounds(tree);
  const width = bounds.maxX + CONFIG.padding * 2;
  const height = bounds.maxY + CONFIG.padding * 2;

  // Offset all nodes to fit in canvas
  offsetTree(tree, CONFIG.padding - bounds.minX, CONFIG.padding);

  // Generate SVG
  return generateSVG(tree, data.title, width, height);
}

function buildPositionedTree(data: InformationArchitectureData): PositionedNode {
  const root: PositionedNode = {
    node: { label: data.rootNode.label, children: data.rootNode.children },
    x: 0,
    y: 0,
    width: CONFIG.rootWidth,
    height: CONFIG.rootHeight,
    level: 0,
    colorSet: STICKY_COLORS[0], // Yellow for root
    children: [],
  };

  // Build children recursively
  if (data.rootNode.children) {
    root.children = data.rootNode.children.map((child, index) =>
      buildNodeTree(child, 1, index)
    );
  }

  // Calculate layout
  layoutTree(root);

  return root;
}

function buildNodeTree(node: IANode, level: number, index: number): PositionedNode {
  const colorIndex = (index % (STICKY_COLORS.length - 1)) + 1; // Skip yellow (root color)
  
  const width = level === 1 ? CONFIG.nodeWidth : 
                level === 2 ? CONFIG.childWidth : CONFIG.grandchildWidth;
  const height = level === 1 ? CONFIG.nodeHeight : 
                 level === 2 ? CONFIG.childHeight : CONFIG.grandchildHeight;

  const positioned: PositionedNode = {
    node,
    x: 0,
    y: 0,
    width,
    height,
    level,
    colorSet: STICKY_COLORS[colorIndex],
    children: [],
  };

  if (node.children && node.children.length > 0) {
    positioned.children = node.children.map((child, i) =>
      buildNodeTree(child, level + 1, i)
    );
  }

  return positioned;
}

/**
 * Layout tree using modified Reingold-Tilford algorithm
 * - Centers parents above children
 * - Calculates proper spacing
 */
function layoutTree(root: PositionedNode): void {
  // First pass: calculate subtree widths and assign X positions
  calculateSubtreeWidth(root);
  assignXPositions(root, 0);
  
  // Assign Y positions based on level
  assignYPositions(root, 0);
}

function calculateSubtreeWidth(node: PositionedNode): number {
  if (node.children.length === 0) {
    return node.width;
  }

  let totalWidth = 0;
  node.children.forEach((child, i) => {
    totalWidth += calculateSubtreeWidth(child);
    if (i < node.children.length - 1) {
      totalWidth += CONFIG.horizontalGap;
    }
  });

  return Math.max(node.width, totalWidth);
}

function assignXPositions(node: PositionedNode, startX: number): number {
  if (node.children.length === 0) {
    node.x = startX;
    return node.width;
  }

  // Position children first
  let currentX = startX;
  const childPositions: number[] = [];
  
  node.children.forEach((child) => {
    const childWidth = assignXPositions(child, currentX);
    childPositions.push(child.x + child.width / 2);
    currentX += childWidth + CONFIG.horizontalGap;
  });

  // Center parent above children
  const leftmostChild = childPositions[0];
  const rightmostChild = childPositions[childPositions.length - 1];
  const childrenCenter = (leftmostChild + rightmostChild) / 2;
  node.x = childrenCenter - node.width / 2;

  return currentX - CONFIG.horizontalGap - startX;
}

function assignYPositions(node: PositionedNode, level: number): void {
  node.y = level * (CONFIG.nodeHeight + CONFIG.verticalGap);
  node.children.forEach(child => assignYPositions(child, level + 1));
}

function calculateBounds(node: PositionedNode): { minX: number; maxX: number; maxY: number } {
  let minX = node.x;
  let maxX = node.x + node.width;
  let maxY = node.y + node.height;

  node.children.forEach(child => {
    const childBounds = calculateBounds(child);
    minX = Math.min(minX, childBounds.minX);
    maxX = Math.max(maxX, childBounds.maxX);
    maxY = Math.max(maxY, childBounds.maxY);
  });

  return { minX, maxX, maxY };
}

function offsetTree(node: PositionedNode, offsetX: number, offsetY: number): void {
  node.x += offsetX;
  node.y += offsetY;
  node.children.forEach(child => offsetTree(child, offsetX, offsetY));
}

function generateSVG(tree: PositionedNode, title: string, width: number, height: number): string {
  // Generate dot grid
  const dots: string[] = [];
  for (let x = CONFIG.dotSpacing; x < width; x += CONFIG.dotSpacing) {
    for (let y = CONFIG.dotSpacing; y < height; y += CONFIG.dotSpacing) {
      dots.push(`<circle cx="${x}" cy="${y}" r="1.5" fill="#E5E7EB"/>`);
    }
  }

  // Header height for title + subtitle + spacing
  const headerHeight = 120;
  const totalHeight = height + headerHeight;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg viewBox="0 0 ${width} ${totalHeight}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <defs>
    <!-- Drop shadows -->
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="8" flood-color="#000000" flood-opacity="0.12"/>
    </filter>
    <filter id="shadowLight" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000000" flood-opacity="0.08"/>
    </filter>
    <filter id="shadowSubtle" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#000000" flood-opacity="0.06"/>
    </filter>
    
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;display=swap');
      .title { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; font-size: 28px; font-weight: 700; fill: #1F2937; }
      .subtitle { font-family: 'Inter', -apple-system, sans-serif; font-size: 14px; font-weight: 500; fill: #6B7280; }
      .root-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 18px; font-weight: 700; text-anchor: middle; dominant-baseline: middle; }
      .node-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 14px; font-weight: 600; text-anchor: middle; dominant-baseline: middle; }
      .child-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 12px; font-weight: 500; text-anchor: middle; dominant-baseline: middle; }
      .badge { font-family: 'Inter', -apple-system, sans-serif; font-size: 10px; font-weight: 600; text-anchor: middle; fill: white; }
    </style>
  </defs>

  <!-- Background with dot grid -->
  <rect width="${width}" height="${totalHeight}" fill="#FAFAFA"/>
  <g opacity="0.5">
    ${dots.join('\n    ')}
  </g>

  <!-- Title with icon -->
  <text x="${width / 2}" y="45" class="title" text-anchor="middle">🏗️ ${escapeXml(title)}</text>
  <text x="${width / 2}" y="75" class="subtitle" text-anchor="middle">Information Architecture</text>

  <!-- Offset content group to add spacing after header -->
  <g transform="translate(0, ${headerHeight - CONFIG.padding})">
    <!-- Connector lines -->
    ${renderConnections(tree)}

    <!-- Nodes (sticky notes) -->
    ${renderNodes(tree)}
  </g>

  <!-- Decorative elements -->
  <circle cx="60" cy="60" r="15" fill="#FDE047" opacity="0.4"/>
  <circle cx="${width - 60}" cy="60" r="12" fill="#93C5FD" opacity="0.4"/>
  <circle cx="80" cy="${totalHeight - 60}" r="18" fill="#6EE7B7" opacity="0.4"/>
  <circle cx="${width - 80}" cy="${totalHeight - 50}" r="14" fill="#F9A8D4" opacity="0.4"/>
  
  <!-- Corner flourishes -->
  <rect x="30" y="${totalHeight - 30}" width="40" height="6" rx="3" fill="#C4B5FD" opacity="0.5"/>
  <rect x="${width - 70}" y="${totalHeight - 30}" width="40" height="6" rx="3" fill="#FDBA74" opacity="0.5"/>

</svg>`;
}

function renderConnections(node: PositionedNode): string {
  if (node.children.length === 0) return '';

  const parentCenterX = node.x + node.width / 2;
  const parentBottomY = node.y + node.height;

  let connections = '';

  node.children.forEach(child => {
    const childCenterX = child.x + child.width / 2;
    const childTopY = child.y;

    // Organic curved connection (Bezier curve)
    const midY = (parentBottomY + childTopY) / 2;
    const controlOffset = Math.abs(childCenterX - parentCenterX) * 0.1;

    connections += `
    <!-- Connection: ${node.node.label} → ${child.node.label} -->
    <path d="M ${parentCenterX},${parentBottomY + 5}
             C ${parentCenterX},${midY - controlOffset}
               ${childCenterX},${midY + controlOffset}
               ${childCenterX},${childTopY - 5}"
          stroke="${child.colorSet.border}" 
          stroke-width="3" 
          fill="none" 
          stroke-linecap="round"
          opacity="0.7"/>
    
    <!-- Connection dot -->
    <circle cx="${(parentCenterX + childCenterX) / 2}" cy="${midY}" r="4" fill="${child.colorSet.shadow}" opacity="0.5"/>
    `;

    // Recursively render child connections
    connections += renderConnections(child);
  });

  return connections;
}

function renderNodes(node: PositionedNode): string {
  const filter = node.level === 0 ? 'shadow' : node.level === 1 ? 'shadowLight' : 'shadowSubtle';
  const textClass = node.level === 0 ? 'root-text' : node.level === 1 ? 'node-text' : 'child-text';
  const rx = node.level === 0 ? 16 : node.level === 1 ? 12 : 10;

  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;

  // Calculate wrapped text
  const maxChars = Math.floor((node.width - 24) / (node.level === 0 ? 10 : node.level === 1 ? 8 : 7));
  const lines = wrapText(node.node.label, maxChars);
  const lineHeight = node.level === 0 ? 22 : node.level === 1 ? 18 : 15;
  const startY = cy - ((lines.length - 1) * lineHeight) / 2;

  // Badge for children count
  const childCount = node.children.length;
  const showBadge = childCount > 0 && node.level < 2;

  let svg = `
  <!-- Node: ${node.node.label} (Level ${node.level}) -->
  <g filter="url(#${filter})">
    <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" 
          rx="${rx}" ry="${rx}"
          fill="${node.colorSet.bg}" 
          stroke="${node.colorSet.border}" 
          stroke-width="${node.level === 0 ? 3 : 2}"/>
  </g>
  
  <!-- Sticky note fold effect -->
  ${node.level <= 1 ? `
  <polygon points="${node.x + node.width - 15},${node.y} 
                   ${node.x + node.width},${node.y + 15} 
                   ${node.x + node.width - 15},${node.y + 15}"
           fill="${node.colorSet.border}" opacity="0.3"/>` : ''}
  
  <!-- Text -->
  ${lines.map((line, lineIndex) => 
    `<text x="${cx}" y="${startY + lineIndex * lineHeight}" class="${textClass}" fill="${node.colorSet.text}">${escapeXml(line)}</text>`
  ).join('\n  ')}
  
  ${showBadge ? `
  <!-- Children count badge -->
  <circle cx="${node.x + node.width - 12}" cy="${node.y + node.height - 12}" r="10" fill="${node.colorSet.shadow}"/>
  <text x="${node.x + node.width - 12}" y="${node.y + node.height - 8}" class="badge">${childCount}</text>
  ` : ''}
  `;

  // Render children
  node.children.forEach(child => {
    svg += renderNodes(child);
  });

  return svg;
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  words.forEach(word => {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length <= maxChars) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      if (word.length > maxChars) {
        currentLine = word.substring(0, maxChars - 1) + '…';
      } else {
        currentLine = word;
      }
    }
  });
  if (currentLine) lines.push(currentLine);

  // Max 3 lines
  const maxLines = 3;
  if (lines.length > maxLines) {
    const lastLine = lines[maxLines - 1];
    lines[maxLines - 1] = lastLine.substring(0, Math.min(lastLine.length, maxChars - 1)) + '…';
    return lines.slice(0, maxLines);
  }

  return lines;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

