/**
 * Customer Journey Map - Professional SVG Template
 *
 * Renders a comprehensive customer journey map with:
 * - Stages (Awareness, Consideration, Purchase, Retention, Advocacy)
 * - Touchpoints per stage
 * - Emotion curve visualization
 * - Pain points and opportunities
 * - Customer actions, thoughts, and quotes
 */

import { CustomerJourneyMapData } from '../types';

export function renderCustomerJourneyMap(data: CustomerJourneyMapData): string {
  const width = 1600;
  const labelWidth = 200;
  const stageWidth = Math.floor((width - labelWidth - 80) / data.stages.length);
  const height = 1100; // Increased for better spacing
  const headerHeight = 140;
  const rowHeight = 220; // Increased for text wrapping

  // ✅ Color scheme - Frontend Design System
  const colors = {
    headerBg: '#6172f3', // Primary blue (design system)
    headerText: '#FFFFFF',
    labelBg: '#f8f9ff', // Light blue background (design system)
    labelBorder: '#6172f3', // Primary blue border
    labelText: '#0f1013', // Heading text (design system)
    stageHeaderBg: '#d1fae5', // Light green (design system)
    stageHeaderBorder: '#10b981', // Green border
    stageHeaderText: '#0f1013',
    stickyBlue: '#f8f9ff', // Light blue (design system)
    stickyYellow: '#fff9e6', // Light yellow (design system - from quotes)
    stickyGreen: '#f0fdf4', // Light green (design system - from recommendations)
    background: '#ffffff', // White background
    text: '#636466', // Body text (design system)
    border: '#e7e7e9', // Border (design system)
  };

  // Row labels
  const rows = ['OBJECTIVES', 'NEEDS', 'FEELINGS', 'BARRIERS'];
  
  // Build SVG
  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <defs>
    <style>
      .header-text { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 42px; font-weight: 700; fill: ${colors.headerText}; }
      .header-subtext { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 14px; fill: ${colors.headerText}; opacity: 0.9; }
      .stage-label { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 14px; font-weight: 600; fill: ${colors.stageHeaderText}; text-anchor: middle; }
      .row-label { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 16px; font-weight: 600; fill: ${colors.labelText}; text-anchor: middle; }
      .sticky-text { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 12px; font-weight: 400; fill: ${colors.text}; line-height: 1.6; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="${colors.background}"/>

  <!-- Header Section -->
  <rect x="0" y="0" width="${width}" height="${headerHeight}" fill="${colors.headerBg}"/>
  <text x="60" y="75" class="header-text">Customer Journey Map</text>
  <text x="${width - 60}" y="65" class="header-subtext" text-anchor="end">Customer Journey Maps visualize the user's</text>
  <text x="${width - 60}" y="90" class="header-subtext" text-anchor="end">experience across all touchpoints, revealing</text>
  <text x="${width - 60}" y="115" class="header-subtext" text-anchor="end">pain points and opportunities for improvement.</text>

  <!-- Stage Headers (Green with border) -->
  ${data.stages.map((stage, i) => {
    const x = labelWidth + 40 + (i * stageWidth);
    // ✅ Use REAL stage names from data (not "STAGE 1, STAGE 2")
    const stageName = stage.name || `Stage ${i + 1}`;
    
    // ✅ WRAP TEXT: Wrap stage headers to prevent overlap
    // Stage width is about 200px (calculated dynamically), font is 14px bold
    // Approx 15-20 chars per line max
    const maxChars = Math.floor((stageWidth - 30) / 9); 
    const lines = wrapText(stageName.toUpperCase(), maxChars);
    
    // Center properly based on number of lines
    const startY = headerHeight + 45 - ((lines.length - 1) * 8); // Shift up if multiple lines
    
    return `
  <rect x="${x}" y="${headerHeight + 10}" width="${stageWidth - 20}" height="65" fill="${colors.stageHeaderBg}" stroke="${colors.stageHeaderBorder}" stroke-width="1" rx="6"/>
  <text x="${x + (stageWidth - 20) / 2}" y="${startY}" class="stage-label" text-anchor="middle">
    ${renderWrappedText(lines, x + (stageWidth - 20) / 2, startY, 18)}
  </text>`;
  }).join('')}

  <!-- Row Labels (Pink) + Content Grid -->
  ${rows.map((rowLabel, rowIdx) => {
    const y = headerHeight + 75 + (rowIdx * rowHeight);
    
    return `
  <!-- Row ${rowIdx + 1}: ${rowLabel} -->
  <rect x="30" y="${y}" width="${labelWidth}" height="${rowHeight - 10}" fill="${colors.labelBg}" stroke="${colors.labelBorder}" stroke-width="2" rx="8"/>
  <text x="${30 + labelWidth / 2}" y="${y + rowHeight / 2 + 5}" class="row-label">${rowLabel}</text>
  
  <!-- Stage Content for ${rowLabel} -->
  ${data.stages.map((stage, stageIdx) => {
    const stageX = labelWidth + 40 + (stageIdx * stageWidth);
    const stickyX = stageX + 10;
    const stickyY = y + 15;
    const stickyWidth = stageWidth - 30;
    const stickyHeight = 110;
    const padding = 12;
    
    // Pick color based on row and stage (variety)
    let stickyColor = colors.stickyBlue;
    if ((rowIdx + stageIdx) % 3 === 1) stickyColor = colors.stickyYellow;
    else if ((rowIdx + stageIdx) % 3 === 2) stickyColor = colors.stickyGreen;
    
    // ✅ DATA-DRIVEN CONTENT: Use actual stage data
    let content = '';
    let icon = '';
    
    if (rowLabel === 'OBJECTIVES' && stage.actions && stage.actions[0]) {
      content = stage.actions[0];
      // No icon for objectives - keep it clean
    } else if (rowLabel === 'NEEDS' && stage.touchpoints && stage.touchpoints[0]) {
      content = stage.touchpoints[0];
      // No icon for needs - keep it clean
    } else if (rowLabel === 'FEELINGS') {
      content = stage.quote || (stage.thoughts && stage.thoughts[0]) || '';
      // ✅ SENTIMENT-DRIVEN EMOJI: Based on actual emotion data
      icon = getEmotionIcon(stage.emotions, stage.emotionScore);
    } else if (rowLabel === 'BARRIERS' && stage.painPoints && stage.painPoints[0]) {
      content = stage.painPoints[0];
      // Pain points get warning icon (data-driven: only if pain points exist)
      icon = ''; // Removed emoji - barriers section is already labeled
    } else {
      content = '';
    }
    
    // ✅ WRAP TEXT: Calculate max chars based on sticky width (adjusted for 12px font)
    const maxCharsPerLine = Math.floor((stickyWidth - padding * 2) / 7); // ~7px per char at 12px font
    const lines = content ? wrapText(content, maxCharsPerLine) : [];
    const textCenterX = stickyX + stickyWidth / 2;
    const textCenterY = stickyY + stickyHeight / 2;
    
    // ✅ UX BEST PRACTICE: Don't render empty sticky notes
    // Not all blocks need content - this is realistic!
    if (lines.length === 0 && !icon) {
      return ''; // Skip rendering this sticky note entirely
    }
    
    return `
  <rect x="${stickyX}" y="${stickyY}" width="${stickyWidth}" height="${stickyHeight}" fill="${stickyColor}" rx="6" stroke="${colors.border}" stroke-width="1"/>
  ${lines.length > 0 ? `<text x="${textCenterX}" y="${textCenterY}" class="sticky-text" text-anchor="middle">
    ${renderWrappedText(lines, textCenterX, textCenterY, 16)}
  </text>` : ''}
  ${icon ? `<text x="${stickyX + stickyWidth - 30}" y="${stickyY + stickyHeight - 20}" style="font-size: 20px;">${icon}</text>` : ''}`;
  }).join('')}`;
  }).join('\n')}

</svg>`;

  return svg;
}

// Helper functions
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Removed unused truncate function - text wrapping handles this

/**
 * Wrap text into multiple lines to fit within width
 * Returns array of text lines
 */
function wrapText(text: string, maxCharsPerLine: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    
    if (testLine.length <= maxCharsPerLine) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        // Word itself is too long, truncate it
        lines.push(word.substring(0, maxCharsPerLine - 3) + '...');
        currentLine = '';
      }
    }
  }
  
  if (currentLine) {
    lines.push(currentLine);
  }
  
  // Limit to max 3 lines
  if (lines.length > 3) {
    lines[2] = lines[2].substring(0, maxCharsPerLine - 3) + '...';
    return lines.slice(0, 3);
  }
  
  return lines;
}

/**
 * Render wrapped text as tspan elements
 */
function renderWrappedText(lines: string[], x: number, _y: number, lineHeight: number = 16): string {
  // Text is vertically centered using dy attribute in tspan
  return lines.map((line, i) => 
    `<tspan x="${x}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`
  ).join('');
}

/**
 * DATA-DRIVEN EMOTION INDICATORS
 * Maps actual emotion data to colored dots with text labels
 * Professional appearance - no emojis
 */
function getEmotionIcon(
  emotion: 'very_negative' | 'negative' | 'neutral' | 'positive' | 'very_positive',
  emotionScore: number
): string {
  // Returns a colored dot with emotion label (SVG-safe text)
  switch (emotion) {
    case 'very_positive':
      return '● Delighted';
    case 'positive':
      return '● Happy';
    case 'neutral':
      return '● Neutral';
    case 'negative':
      return '● Concerned';
    case 'very_negative':
      return '● Frustrated';
    default:
      // Fallback: Use numeric score if emotion string is missing
      if (emotionScore >= 1.5) return '● Delighted';
      if (emotionScore >= 0.5) return '● Happy';
      if (emotionScore >= -0.5) return '● Neutral';
      if (emotionScore >= -1.5) return '● Concerned';
      return '● Frustrated';
  }
}

