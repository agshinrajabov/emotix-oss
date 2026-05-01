/**
 * Pie Chart - Professional SVG Template
 *
 * Renders a professional pie chart with:
 * - Donut or full pie style
 * - Percentage labels
 * - Legend with values
 * - Hover effects
 * - Color-coded segments
 */

import { ChartData } from '../../types';

export function renderPieChart(data: ChartData, donut: boolean = true): string {
  const width = 900; // Increased for longer titles
  const height = 500;
  const centerX = 350; // Adjusted for wider canvas
  const centerY = height / 2;
  const radius = 140;
  const innerRadius = donut ? radius * 0.6 : 0;

  const colors = {
    segments: ['#6172F3', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16'],
    text: '#0F1013',
    textLight: '#636466',
  };

  // Calculate total and percentages
  const total = data.data.reduce((sum, item) => sum + item.value, 0);
  const segments = data.data.map((item, i) => ({
    ...item,
    percentage: (item.value / total) * 100,
    color: item.color || colors.segments[i % colors.segments.length],
  }));

  // Calculate arc paths
  let currentAngle = -90; // Start from top
  const arcs = segments.map(seg => {
    const angle = (seg.percentage / 100) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    currentAngle = endAngle;

    const start = polarToCartesian(centerX, centerY, radius, startAngle);
    const end = polarToCartesian(centerX, centerY, radius, endAngle);
    const innerStart = polarToCartesian(centerX, centerY, innerRadius, startAngle);
    const innerEnd = polarToCartesian(centerX, centerY, innerRadius, endAngle);

    const largeArc = angle > 180 ? 1 : 0;

    // Outer arc path
    const path = donut
      ? `M ${start.x},${start.y} A ${radius},${radius} 0 ${largeArc},1 ${end.x},${end.y} L ${innerEnd.x},${innerEnd.y} A ${innerRadius},${innerRadius} 0 ${largeArc},0 ${innerStart.x},${innerStart.y} Z`
      : `M ${centerX},${centerY} L ${start.x},${start.y} A ${radius},${radius} 0 ${largeArc},1 ${end.x},${end.y} Z`;

    // Label position (middle of arc, slightly outside)
    const labelAngle = startAngle + angle / 2;
    const labelRadius = donut ? (radius + innerRadius) / 2 : radius * 0.7;
    const labelPos = polarToCartesian(centerX, centerY, labelRadius, labelAngle);

    return {
      ...seg,
      path,
      labelPos,
      angle,
    };
  });

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .title { font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 700; fill: ${colors.text}; }
      .segment { transition: opacity 0.2s; cursor: pointer; }
      .segment:hover { opacity: 0.8; }
      .percentage-label { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600; fill: white; text-anchor: middle; }
      .legend-text { font-family: 'Inter', sans-serif; font-size: 12px; fill: ${colors.text}; }
      .legend-value { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${colors.textLight}; }
      .center-text { font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 700; fill: ${colors.text}; text-anchor: middle; }
      .center-label { font-family: 'Inter', sans-serif; font-size: 12px; fill: ${colors.textLight}; text-anchor: middle; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="white"/>

  <!-- Title -->
  <text x="${width / 2}" y="35" class="title" text-anchor="middle">${escapeXml(truncate(data.title, 70))}</text>

  <!-- Pie segments -->
  ${arcs.map(arc => `
  <path class="segment" d="${arc.path}" fill="${arc.color}"/>
  ${arc.percentage >= 5 ? `
  <text x="${arc.labelPos.x}" y="${arc.labelPos.y}" class="percentage-label">
    ${arc.percentage.toFixed(0)}%
  </text>
  ` : ''}
  `).join('\n  ')}

  <!-- Center label (for donut) -->
  ${donut ? `
  <text x="${centerX}" y="${centerY - 5}" class="center-text">${formatNumber(total)}</text>
  <text x="${centerX}" y="${centerY + 15}" class="center-label">Total</text>
  ` : ''}

  <!-- Legend -->
  <g transform="translate(${centerX + radius + 60}, 80)">
    ${segments.map((seg, i) => `
    <g transform="translate(0, ${i * 35})">
      <rect x="0" y="0" width="20" height="20" fill="${seg.color}" rx="4"/>
      <text x="30" y="15" class="legend-text">${escapeXml(truncate(seg.label, 25))}</text>
      <text x="30" y="28" class="legend-value">
        ${formatNumber(seg.value)} (${seg.percentage.toFixed(1)}%)
      </text>
    </g>
    `).join('\n    ')}
  </g>

</svg>`;

  return svg;
}

function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number) {
  const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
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

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}
