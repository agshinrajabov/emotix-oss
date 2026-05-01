/**
 * Bar Chart - Professional SVG Template
 *
 * Renders a professional bar chart with:
 * - Grid lines and axis labels
 * - Value labels on bars
 * - Color-coded bars
 * - Responsive scaling
 * - Legend (if multiple categories)
 */

import { ChartData } from '../../types';

export function renderBarChart(data: ChartData): string {
  const width = 800;
  const height = 550; // ✅ Increased for better label spacing
  const padding = { top: 60, right: 160, bottom: 140, left: 80 }; // ✅ Increased for legend safety
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  // ✅ DESIGN SYSTEM COLORS: Emotix brand colors
  const colors = {
    primary: '#6172F3',
    grid: '#E7E7E9',
    text: '#0F1013',
    textLight: '#636466',
    bars: ['#4CAF50', '#2196F3', '#FFC107', '#FF5722', '#9C27B0', '#00BCD4'], // Vibrant, distinct colors
  };

  // ✅ GUARD: Handle empty or invalid data gracefully
  if (!data.data || !Array.isArray(data.data) || data.data.length === 0) {
    return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${height}" fill="white"/>
      <text x="${width / 2}" y="35" font-family="Inter, sans-serif" font-size="20" font-weight="700" fill="#0F1013" text-anchor="middle">${escapeXml(data.title || 'Chart')}</text>
      <rect x="${padding.left}" y="${padding.top}" width="${chartWidth}" height="${chartHeight}" fill="#F8FAFB" stroke="#E7E7E9" stroke-width="1"/>
      <text x="${width / 2}" y="${height / 2}" font-family="Inter, sans-serif" font-size="14" fill="#636466" text-anchor="middle">No data available for visualization</text>
    </svg>`;
  }

  // ✅ DATA VALIDATION: Reject meaningless charts
  const values = data.data.map(d => typeof d.value === 'number' ? d.value : 0);
  const validValues = values.filter(v => !isNaN(v) && isFinite(v));
  
  if (validValues.length === 0) {
    return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${height}" fill="white"/>
      <text x="${width / 2}" y="35" font-family="Inter, sans-serif" font-size="20" font-weight="700" fill="#0F1013" text-anchor="middle">${escapeXml(data.title || 'Chart')}</text>
      <rect x="${padding.left}" y="${padding.top}" width="${chartWidth}" height="${chartHeight}" fill="#F8FAFB" stroke="#E7E7E9" stroke-width="1"/>
      <text x="${width / 2}" y="${height / 2}" font-family="Inter, sans-serif" font-size="14" fill="#636466" text-anchor="middle">Invalid data: no numeric values found</text>
    </svg>`;
  }


  // Calculate scales with smart rounding for clean Y-axis
  const maxValue = Math.max(...validValues);
  // minValue calculated but not used (using maxValue for scaling)
  
  // Smart Y-axis: Round to nice numbers (10, 20, 50, 100, etc.)
  let yAxisMax = maxValue;
  if (maxValue <= 10) {
    yAxisMax = Math.ceil(maxValue);
  } else if (maxValue <= 100) {
    yAxisMax = Math.ceil(maxValue / 10) * 10; // Round to nearest 10
  } else if (maxValue <= 1000) {
    yAxisMax = Math.ceil(maxValue / 50) * 50; // Round to nearest 50
  } else {
    yAxisMax = Math.ceil(maxValue / 100) * 100; // Round to nearest 100
  }
  
  const yScale = chartHeight / yAxisMax;
  
  // 🔧 FIX: Limit data points to prevent overcrowding
  const MAX_BARS = 12;
  const chartData = data.data.length > MAX_BARS 
    ? data.data.slice(0, MAX_BARS)
    : data.data;
  
  // Calculate bar dimensions based on actual chart data
  const barWidth = chartWidth / chartData.length * 0.7;
  const barGap = chartWidth / chartData.length * 0.3;
  
  // Determine if we need rotated labels (more than 6 bars = rotate)
  const shouldRotateLabels = chartData.length > 6;
  const maxLabelChars = shouldRotateLabels ? 12 : 15;

  // Group by category if present
  const categories = [...new Set(chartData.map(d => d.category).filter(Boolean))];
  const hasCategories = categories.length > 0;

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .title { font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 700; fill: ${colors.text}; }
      .axis-label { font-family: 'Inter', sans-serif; font-size: 12px; fill: ${colors.textLight}; }
      .axis-title { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600; fill: ${colors.text}; }
      .value-label { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${colors.text}; text-anchor: middle; font-weight: 600; }
      .grid-line { stroke: ${colors.grid}; stroke-width: 1; }
      .bar { transition: opacity 0.2s; }
      .bar:hover { opacity: 0.8; }
      .legend-text { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${colors.text}; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="white"/>

  <!-- Title -->
  <text x="${width / 2}" y="35" class="title" text-anchor="middle">${escapeXml(data.title)}</text>

  <!-- Chart area background -->
  <rect x="${padding.left}" y="${padding.top}" width="${chartWidth}" height="${chartHeight}"
        fill="#F8FAFB" stroke="${colors.grid}" stroke-width="1"/>

  <!-- Grid lines (6 lines = 5 intervals) -->
  ${Array.from({ length: 6 }, (_, i) => {
    const y = padding.top + (chartHeight / 5) * i;
    const value = yAxisMax - (yAxisMax / 5) * i;
    return `
    <line x1="${padding.left}" y1="${y}" x2="${padding.left + chartWidth}" y2="${y}" class="grid-line"/>
    <text x="${padding.left - 10}" y="${y + 4}" class="axis-label" text-anchor="end">${formatNumber(value)}</text>
    `;
  }).join('\n  ')}

  <!-- Bars -->
  ${chartData.map((item, i) => {
    const x = padding.left + barGap / 2 + i * (barWidth + barGap);
    const barHeight = item.value * yScale;
    const minBarHeight = 4; // ✅ PRODUCTION FIX: Ensure small values are visible
    const actualBarHeight = Math.max(barHeight, minBarHeight);
    const y = padding.top + chartHeight - actualBarHeight;

    const color = item.color || (hasCategories
      ? colors.bars[categories.indexOf(item.category!) % colors.bars.length]
      : colors.primary);

    // ✅ WRAP TEXT: Use wrapText instead of hard truncation
    const labelLines = wrapText(item.label, maxLabelChars);
    const labelX = x + barWidth / 2;
    const labelY = padding.top + chartHeight + 20;

    // Use rotation for dense charts
    const labelTransform = shouldRotateLabels 
      ? `transform="rotate(-45, ${labelX}, ${labelY})"` 
      : '';
    const textAnchor = shouldRotateLabels ? 'end' : 'middle';

    return `
    <!-- Bar: ${escapeXml(item.label)} -->
    <rect class="bar" x="${x}" y="${y}" width="${barWidth}" height="${actualBarHeight}"
          fill="${color}" rx="4"/>

    <!-- Value label -->
    <text x="${labelX}" y="${y - 8}" class="value-label">${formatNumber(item.value)}</text>

    <!-- X-axis label -->
    <text x="${labelX}" y="${labelY}" class="axis-label" text-anchor="${textAnchor}" ${labelTransform}>
      ${labelLines.map((line, lineIdx) => `
        <tspan x="${labelX}" dy="${lineIdx === 0 ? 0 : 1.2 * 12}">${escapeXml(line)}</tspan>
      `).join('')}
    </text>
    `;
  }).join('\n  ')}

  <!-- Axis titles -->
  ${data.xAxisLabel ? `
  <text x="${width / 2}" y="${height - 15}" class="axis-title" text-anchor="middle">
    ${escapeXml(data.xAxisLabel)}
  </text>
  ` : ''}

  ${data.yAxisLabel ? `
  <text x="25" y="${padding.top + chartHeight / 2}" class="axis-title" text-anchor="middle"
        transform="rotate(-90, 25, ${padding.top + chartHeight / 2})">
    ${escapeXml(data.yAxisLabel)}
  </text>
  ` : ''}

  <!-- Legend (✅ FIXED: Safe position on the right) -->
  ${hasCategories && data.showLegend !== false ? `
  <g transform="translate(${width - padding.right + 20}, 70)">
    ${categories.map((cat, i) => {
      // ✅ Use same color logic as bars to ensure matching
      const categoryBars = data.data.filter(d => d.category === cat);
      const color = categoryBars[0]?.color || colors.bars[i % colors.bars.length];
      return `
      <rect x="0" y="${i * 25}" width="12" height="12" fill="${color}" rx="2"/>
      <text x="20" y="${i * 25 + 10}" class="legend-text">${escapeXml(cat || 'Unknown')}</text>
      `;
    }).join('\n    ')}
  </g>
  ` : ''}

</svg>`;

  return svg;
}

function formatNumber(value: number): string {
  // ✅ Guard against undefined/null/NaN - prevents "Cannot read properties of undefined" error
  if (value === undefined || value === null || isNaN(value) || !isFinite(value)) {
    return '0';
  }
  if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M';
  if (value >= 1000) return (value / 1000).toFixed(1) + 'K';
  return value.toFixed(0);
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
 * ✅ Wrap text into multiple lines for better readability
 * @param text - Text to wrap
 * @param maxCharsPerLine - Maximum characters per line
 * @returns Array of text lines
 */
function wrapText(text: string, maxCharsPerLine: number): string[] {
  if (text.length <= maxCharsPerLine) {
    return [text];
  }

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
      }
      // If single word is too long, truncate it
      currentLine = word.length > maxCharsPerLine ? word.substring(0, maxCharsPerLine - 2) + '..' : word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  // Limit to 3 lines max to avoid overflow
  return lines.slice(0, 3);
}
