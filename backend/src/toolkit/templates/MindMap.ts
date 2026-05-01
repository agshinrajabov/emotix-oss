/**
 * Mind Map - FigJam Style SVG Template
 *
 * Renders a FigJam-inspired mind map with:
 * - Sticky note style nodes with soft shadows
 * - Dot grid background
 * - Organic curved connectors
 * - Playful pastel colors
 * - Rounded corners and soft aesthetic
 */

import { MindMapData } from '../types';

export function renderMindMap(data: MindMapData): string {
  const width = 1800; // ✅ Reduced from 2800 for better viewing
  const height = 1400; // ✅ Reduced from 2200
  const centerX = width / 2;
  const centerY = height / 2;
  
  // Dynamic spacing based on branch count
  const branchCount = data.branches.length;
  const branchDistance = Math.max(300, 260 + branchCount * 20); // ✅ Reduced distances
  const childDistance = 260; // ✅ Reduced for better fit

  // FigJam-style pastel sticky note colors
  const stickyColors = [
    { bg: '#FEF9C3', border: '#FDE047', shadow: '#FBBF24' }, // Yellow
    { bg: '#DBEAFE', border: '#93C5FD', shadow: '#3B82F6' }, // Blue  
    { bg: '#D1FAE5', border: '#6EE7B7', shadow: '#10B981' }, // Green
    { bg: '#FCE7F3', border: '#F9A8D4', shadow: '#EC4899' }, // Pink
    { bg: '#E9D5FF', border: '#C4B5FD', shadow: '#8B5CF6' }, // Purple
    { bg: '#FFEDD5', border: '#FDBA74', shadow: '#F97316' }, // Orange
    { bg: '#CFFAFE', border: '#67E8F9', shadow: '#06B6D4' }, // Cyan
    { bg: '#FEE2E2', border: '#FCA5A5', shadow: '#EF4444' }, // Red
  ];

  // Calculate branch positions
  const angleStep = (2 * Math.PI) / branchCount;
  const branches = data.branches.map((branch, i) => {
    const angle = i * angleStep - Math.PI / 2;
    const x = centerX + Math.cos(angle) * branchDistance;
    const y = centerY + Math.sin(angle) * branchDistance;
    const colorSet = stickyColors[i % stickyColors.length];

    const childCount = (branch.children || []).length;
    const children = (branch.children || []).map((child, ci) => {
      const spreadAngle = Math.min(1.4, Math.max(0.5, childCount * 0.28));
      const childAngle = angle + ((ci - (childCount - 1) / 2) * spreadAngle);
      const edgeFactor = Math.abs(ci - (childCount - 1) / 2) / (childCount / 2 || 1);
      const adjustedDistance = childDistance * (1 + edgeFactor * 0.4);
      
      const childX = x + Math.cos(childAngle) * adjustedDistance;
      const childY = y + Math.sin(childAngle) * adjustedDistance;
      return { ...child, x: childX, y: childY };
    });

    return { ...branch, x, y, angle, colorSet, children };
  });

  // ✅ OPTIMIZED: Removed individual dot generation (was 10k+ elements)
  // Now using CSS pattern instead

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <defs>
    <!-- FigJam-style drop shadow -->
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="8" flood-color="#000000" flood-opacity="0.1"/>
    </filter>
    <filter id="shadowLight" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000000" flood-opacity="0.08"/>
    </filter>
    
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');
      .central-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 20px; font-weight: 700; text-anchor: middle; }
      .branch-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 16px; font-weight: 600; text-anchor: middle; }
      .child-text { font-family: 'Inter', -apple-system, sans-serif; font-size: 14px; font-weight: 500; text-anchor: middle; }
      .child-notes { font-family: 'Inter', -apple-system, sans-serif; font-size: 12px; font-weight: 400; text-anchor: middle; }
      .title { font-family: 'Inter', -apple-system, sans-serif; font-size: 32px; font-weight: 700; fill: #1F2937; }
    </style>
  </defs>

  <!-- Background with subtle dot pattern -->
  <rect width="${width}" height="${height}" fill="#FAFAFA"/>
  <!-- ✅ OPTIMIZED: CSS-based pattern instead of 10k individual dots -->
  <defs>
    <pattern id="dotGrid" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
      <circle cx="16" cy="16" r="1" fill="#E5E7EB" opacity="0.5"/>
    </pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#dotGrid)" opacity="0.6"/>

  <!-- Title -->
  <text x="${width / 2}" y="50" class="title" text-anchor="middle">${escapeXml(data.title)}</text>

  <!-- Connector lines (organic, hand-drawn style) -->
  ${branches.map(branch => {
    const midX = centerX + (branch.x - centerX) * 0.5;
    const midY = centerY + (branch.y - centerY) * 0.4;
    const wobble = 15; // slight curve variation

    return `
    <!-- Connector to: ${branch.label} -->
    <path d="M ${centerX},${centerY} 
             Q ${midX + wobble},${midY - wobble} ${branch.x},${branch.y}"
          stroke="${branch.colorSet.shadow}" stroke-width="4" fill="none" 
          stroke-linecap="round" opacity="0.5"/>

    <!-- Dots on connector -->
    <circle cx="${midX}" cy="${midY}" r="5" fill="${branch.colorSet.border}"/>

    ${(branch.children || []).map((child: any) => {
      const childMidX = branch.x + (child.x - branch.x) * 0.5;
      const childMidY = branch.y + (child.y - branch.y) * 0.5;
      return `
      <path d="M ${branch.x},${branch.y} 
               Q ${childMidX},${childMidY} ${child.x},${child.y}"
            stroke="${branch.colorSet.border}" stroke-width="2.5" fill="none" 
            stroke-linecap="round" opacity="0.6" stroke-dasharray="8 4"/>
      `;
    }).join('')}
    `;
  }).join('')}

  <!-- Central idea (large sticky note) -->
  <g filter="url(#shadow)">
    <rect x="${centerX - 140}" y="${centerY - 80}" width="280" height="160" rx="16" 
          fill="#FEF9C3" stroke="#FDE047" stroke-width="3"/>
  </g>
  ${wrapText(data.centralIdea, centerX, centerY, 240, 'central-text', '#92400E')}

  <!-- Branch sticky notes -->
  ${branches.map((branch, bi) => {
    const noteWidth = 200;
    const noteHeight = 100;
    
    return `
    <!-- Branch ${bi + 1}: ${branch.label} -->
    <g filter="url(#shadow)">
      <rect x="${branch.x - noteWidth/2}" y="${branch.y - noteHeight/2}" 
            width="${noteWidth}" height="${noteHeight}" rx="12"
            fill="${branch.colorSet.bg}" stroke="${branch.colorSet.border}" stroke-width="2"/>
    </g>
    ${wrapText(branch.label, branch.x, branch.y, noteWidth - 30, 'branch-text', branch.colorSet.shadow)}

    <!-- Child sticky notes -->
    ${(branch.children || []).map((child: any, ci: number) => {
      const childWidth = 220;
      
      // ✅ DYNAMIC HEIGHT: Calculate based on content
      const titleLines = calculateLines(child.label, childWidth - 28, 7.5);
      const notesLines = child.notes ? calculateLines(child.notes, childWidth - 28, 6) : 0;
      const titleHeight = titleLines * 18; // 18px line height for title
      const notesHeight = Math.min(notesLines, 2) * 14; // 14px line height for notes, max 2 lines
      const padding = 24; // Top + bottom padding
      const gap = child.notes ? 12 : 0; // Gap between title and notes
      const childHeight = Math.max(70, titleHeight + notesHeight + padding + gap);
      
      // Calculate vertical positions
      const titleY = child.y - (childHeight/2) + padding/2 + (titleLines * 18) / 2;
      const notesY = titleY + (titleLines * 18) / 2 + gap + 8;
      
      return `
      <!-- Child ${ci + 1}: ${child.label} -->
      <g filter="url(#shadowLight)">
        <rect x="${child.x - childWidth/2}" y="${child.y - childHeight/2}" 
              width="${childWidth}" height="${childHeight}" rx="10"
              fill="white" stroke="${branch.colorSet.border}" stroke-width="2"/>
      </g>
      ${wrapText(child.label, child.x, titleY, childWidth - 28, 'child-text', '#374151')}
      ${child.notes ? wrapNotes(child.notes, child.x, notesY, childWidth - 28) : ''}
      `;
    }).join('')}
    `;
  }).join('')}

  <!-- Decorative elements (FigJam-style) -->
  <circle cx="80" cy="80" r="20" fill="#FDE047" opacity="0.3"/>
  <circle cx="${width - 80}" cy="80" r="15" fill="#93C5FD" opacity="0.3"/>
  <circle cx="100" cy="${height - 100}" r="25" fill="#6EE7B7" opacity="0.3"/>
  <circle cx="${width - 100}" cy="${height - 80}" r="18" fill="#F9A8D4" opacity="0.3"/>

</svg>`;

  return svg;
}

function wrapText(
  text: string, 
  x: number, 
  y: number, 
  maxWidth: number, 
  className: string,
  fillColor: string
): string {
  const charWidth = className === 'central-text' ? 11 : 
                    className === 'branch-text' ? 9 : 7.5;
  
  const maxCharsPerLine = Math.floor(maxWidth / charWidth);
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  words.forEach(word => {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length <= maxCharsPerLine) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      if (word.length > maxCharsPerLine) {
        currentLine = word.substring(0, maxCharsPerLine - 2) + '…';
      } else {
      currentLine = word;
      }
    }
  });
  if (currentLine) lines.push(currentLine);

  const maxLines = className === 'central-text' ? 5 : 4; // ✅ Increased from 4/3
  const displayLines = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    const lastLine = displayLines[maxLines - 1];
    displayLines[maxLines - 1] = lastLine.substring(0, Math.min(lastLine.length, maxCharsPerLine - 2)) + '…';
  }

  const lineHeight = className === 'central-text' ? 24 : className === 'branch-text' ? 20 : 18;
  const startY = y - ((displayLines.length - 1) * lineHeight) / 2;

  const fullText = escapeXml(text);
  const textElements = displayLines.map((line, i) =>
    `<text x="${x}" y="${startY + i * lineHeight}" class="${className}" fill="${fillColor}">
      <title>${fullText}</title>
      ${escapeXml(line)}
    </text>`
  ).join('\n  ');

  return textElements;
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
 * Calculate how many lines text will need
 */
function calculateLines(text: string, maxWidth: number, charWidth: number): number {
  const maxCharsPerLine = Math.floor(maxWidth / charWidth);
  const words = text.split(' ');
  let lines = 1;
  let currentLineLength = 0;

  words.forEach(word => {
    if (currentLineLength + word.length + 1 <= maxCharsPerLine) {
      currentLineLength += word.length + (currentLineLength > 0 ? 1 : 0);
    } else {
      lines++;
      currentLineLength = word.length;
    }
  });

  return lines;
}

/**
 * Wrap notes text into multiple lines for better readability
 */
function wrapNotes(text: string, x: number, y: number, maxWidth: number): string {
  const charWidth = 6; // Smaller font = smaller char width
  const maxCharsPerLine = Math.floor(maxWidth / charWidth);
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  words.forEach(word => {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length <= maxCharsPerLine) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      if (word.length > maxCharsPerLine) {
        currentLine = word.substring(0, maxCharsPerLine - 1) + '…';
      } else {
        currentLine = word;
      }
    }
  });
  if (currentLine) lines.push(currentLine);

  // Show 2 lines max for notes
  const maxLines = 2;
  const displayLines = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    const lastLine = displayLines[maxLines - 1];
    displayLines[maxLines - 1] = lastLine.substring(0, Math.min(lastLine.length, maxCharsPerLine - 1)) + '…';
  }

  const lineHeight = 14;
  const fullText = escapeXml(text);
  
  return displayLines.map((line, i) =>
    `<text x="${x}" y="${y + i * lineHeight}" class="child-notes" fill="#6B7280">
      <title>${fullText}</title>
      ${escapeXml(line)}
    </text>`
  ).join('\n      ');
}
