/**
 * Line Chart - Professional SVG Template
 *
 * Renders a professional line chart with:
 * - Multiple lines (if categories present)
 * - Data points with values
 * - Grid lines
 * - Legend
 * - Smooth curves
 */

import { ChartData } from '../../types';

export function renderLineChart(data: ChartData): string {
  const width = 800;
  const height = 500;
  const padding = { top: 60, right: 40, bottom: 80, left: 80 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const colors = {
    lines: ['#6172F3', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4'],
    grid: '#E7E7E9',
    text: '#0F1013',
    textLight: '#636466',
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

  // ✅ DATA VALIDATION: Ensure we have valid numeric values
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

  // Group data by category
  const categories = [...new Set(data.data.map(d => d.category || 'default'))];
  const series = categories.map(cat => ({
    category: cat,
    data: data.data.filter(d => (d.category || 'default') === cat),
    color: colors.lines[categories.indexOf(cat) % colors.lines.length],
  }));

  // Calculate scales with safeguards
  const maxValue = Math.max(...validValues);
  const minValue = Math.min(...validValues, 0);
  const yRange = maxValue - minValue;
  const yScale = yRange > 0 ? chartHeight / yRange : 1;
  const dataCount = data.data.length / categories.length;
  const xStep = dataCount > 1 ? chartWidth / (dataCount - 1) : chartWidth;

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .title { font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 700; fill: ${colors.text}; }
      .axis-label { font-family: 'Inter', sans-serif; font-size: 12px; fill: ${colors.textLight}; text-anchor: middle; }
      .axis-title { font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600; fill: ${colors.text}; }
      .value-label { font-family: 'Inter', sans-serif; font-size: 10px; fill: ${colors.text}; font-weight: 500; }
      .grid-line { stroke: ${colors.grid}; stroke-width: 1; }
      .line { stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; }
      .dot { stroke: white; stroke-width: 2; }
      .legend-text { font-family: 'Inter', sans-serif; font-size: 11px; fill: ${colors.text}; }
    </style>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="white"/>

  <!-- Title -->
  <text x="${width / 2}" y="35" class="title" text-anchor="middle">${escapeXml(data.title)}</text>

  <!-- Chart area -->
  <rect x="${padding.left}" y="${padding.top}" width="${chartWidth}" height="${chartHeight}"
        fill="#F8FAFB" stroke="${colors.grid}" stroke-width="1"/>

  <!-- Horizontal grid lines -->
  ${Array.from({ length: 6 }, (_, i) => {
    const y = padding.top + (chartHeight / 5) * i;
    const value = maxValue - ((maxValue - minValue) / 5) * i;
    return `
    <line x1="${padding.left}" y1="${y}" x2="${padding.left + chartWidth}" y2="${y}" class="grid-line"/>
    <text x="${padding.left - 10}" y="${y + 4}" class="axis-label" text-anchor="end">${formatNumber(value)}</text>
    `;
  }).join('\n  ')}

  <!-- Vertical grid lines and X labels -->
  ${series[0].data.map((item, i) => {
    const x = padding.left + i * xStep;
    return `
    <line x1="${x}" y1="${padding.top}" x2="${x}" y2="${padding.top + chartHeight}" class="grid-line" opacity="0.3"/>
    <text x="${x}" y="${padding.top + chartHeight + 20}" class="axis-label">${escapeXml(truncate(item.label, 10))}</text>
    `;
  }).join('\n  ')}

  <!-- Lines -->
  ${series.map(s => {
    const points = s.data.map((item, i) => {
      const x = padding.left + i * xStep;
      const y = padding.top + chartHeight - (item.value - minValue) * yScale;
      return { x, y, value: item.value };
    });

    const pathData = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x},${p.y}`).join(' ');

    return `
    <!-- Line: ${s.category} -->
    <path d="${pathData}" class="line" stroke="${s.color}"/>

    <!-- Data points -->
    ${points.map((p, i) => `
    <circle cx="${p.x}" cy="${p.y}" r="5" fill="${s.color}" class="dot"/>
    ${i % 2 === 0 || points.length < 10 ? `
    <text x="${p.x}" y="${p.y - 12}" class="value-label" text-anchor="middle">${formatNumber(p.value)}</text>
    ` : ''}
    `).join('\n    ')}
    `;
  }).join('\n  ')}

  <!-- Axis titles -->
  ${data.xAxisLabel ? `
  <text x="${width / 2}" y="${height - 10}" class="axis-title" text-anchor="middle">
    ${escapeXml(data.xAxisLabel)}
  </text>
  ` : ''}

  ${data.yAxisLabel ? `
  <text x="20" y="${height / 2}" class="axis-title" text-anchor="middle"
        transform="rotate(-90, 20, ${height / 2})">
    ${escapeXml(data.yAxisLabel)}
  </text>
  ` : ''}

  <!-- Legend -->
  ${categories.length > 1 && data.showLegend !== false ? `
  <g transform="translate(${width - 150}, 60)">
    ${series.map((s, i) => `
    <line x1="0" y1="${i * 25 + 6}" x2="15" y2="${i * 25 + 6}" stroke="${s.color}" stroke-width="3"/>
    <text x="20" y="${i * 25 + 10}" class="legend-text">${escapeXml(s.category)}</text>
    `).join('\n    ')}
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

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}
