/**
 * Toolkit Renderer - Main Entry Point
 *
 * This is the central renderer that routes data to the appropriate template.
 * AI agents provide JSON data, and this renderer converts it to professional SVG/HTML.
 */

import {
  CustomerJourneyMapData,
  UserFlowData,
  MindMapData,
  ChartData,
  ComprehensiveReport,
} from '../types';

import { renderCustomerJourneyMap } from '../templates/CustomerJourneyMap';
import { renderUserFlow } from '../templates/UserFlow';
import { renderMindMap } from '../templates/MindMap';
import { renderBarChart } from '../templates/charts/BarChart';
import { renderLineChart } from '../templates/charts/LineChart';
import { renderPieChart } from '../templates/charts/PieChart';

export class ToolkitRenderer {
  /**
   * Render Customer Journey Map from JSON data
   */
  static renderCustomerJourneyMap(data: CustomerJourneyMapData): string {
    return renderCustomerJourneyMap(data);
  }

  /**
   * Render User Flow diagram from JSON data
   */
  static renderUserFlow(data: UserFlowData): string {
    return renderUserFlow(data);
  }

  /**
   * Render Mind Map from JSON data
   */
  static renderMindMap(data: MindMapData): string {
    return renderMindMap(data);
  }

  /**
   * Render Chart based on type
   */
  static renderChart(data: ChartData): string {
    try {
      const type = data.type || 'bar'; // Default to bar if undefined
      switch (type) {
        case 'bar':
          return renderBarChart(data);
        case 'line':
          return renderLineChart(data);
        case 'pie':
          return renderPieChart(data, true); // Donut style
        default:
          console.warn(`Unsupported chart type: ${type}, falling back to bar`);
          return renderBarChart({ ...data, type: 'bar' });
      }
    } catch (e) {
      console.error('Error rendering chart:', e);
      return `<div style="padding:20px;background:#fee;border:1px solid red;color:red;border-radius:4px;">Error rendering chart: ${e instanceof Error ? e.message : String(e)}</div>`;
    }
  }

  /**
   * Auto-detect type and render accordingly
   */
  static render(type: string, data: any): string {
    try {
      switch (type) {
        case 'customer_journey_map':
        case 'journey_map':
          return this.renderCustomerJourneyMap(data);

        case 'user_flow':
          return this.renderUserFlow(data);

        case 'mind_map':
          return this.renderMindMap(data);

        case 'chart':
        case 'bar_chart':
        case 'line_chart':
        case 'pie_chart':
          return this.renderChart(data);

        default:
          console.warn(`Unknown visualization type: ${type}`);
          return `<div style="padding:10px;background:#f0f0f0;color:#666;border-radius:4px;">Unknown visualization type: ${type}</div>`;
      }
    } catch (e) {
      console.error(`Error rendering visualization ${type}:`, e);
      return `<div style="padding:20px;background:#fee;border:1px solid red;color:red;border-radius:4px;">Error rendering ${type}</div>`;
    }
  }

  /**
   * Render a comprehensive report with multiple visualizations
   */
  static renderComprehensiveReport(report: ComprehensiveReport): string {
    let html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(report.title)}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      line-height: 1.6;
      color: #0F1013;
      background: white;
      padding: 60px 40px;
      max-width: 1200px;
      margin: 0 auto;
    }

    h1 {
      font-size: 36px;
      font-weight: 700;
      margin-bottom: 16px;
      color: #0F1013;
    }

    h2 {
      font-size: 24px;
      font-weight: 600;
      margin: 48px 0 24px;
      color: #0F1013;
      border-bottom: 2px solid #6172F3;
      padding-bottom: 12px;
    }

    h3 {
      font-size: 18px;
      font-weight: 600;
      margin: 32px 0 16px;
      color: #0F1013;
    }

    .executive-summary {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 32px;
      border-radius: 12px;
      margin: 32px 0;
    }

    .executive-summary h2 {
      color: white;
      border-bottom: 2px solid rgba(255,255,255,0.3);
      margin-top: 0;
    }

    .executive-summary p {
      font-size: 16px;
      line-height: 1.8;
      margin: 16px 0;
    }

    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin: 24px 0;
    }

    .metric-card {
      background: rgba(255,255,255,0.15);
      padding: 20px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.2);
    }

    .metric-value {
      font-size: 32px;
      font-weight: 700;
      margin: 8px 0;
    }

    .metric-label {
      font-size: 13px;
      opacity: 0.9;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .methodology {
      background: #F8FAFB;
      padding: 32px;
      border-radius: 12px;
      border: 1px solid #E7E7E9;
      margin: 32px 0;
    }

    .findings {
      margin: 32px 0;
    }

    .finding-card {
      background: white;
      border: 1px solid #E7E7E9;
      border-radius: 12px;
      padding: 24px;
      margin: 24px 0;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    }

    .finding-card h3 {
      margin-top: 0;
      color: #6172F3;
    }

    .visualization {
      margin: 32px 0;
      text-align: center;
      background: white;
      padding: 24px;
      border-radius: 12px;
      border: 1px solid #E7E7E9;
    }

    .visualization svg {
      max-width: 100%;
      height: auto;
    }

    .pain-points, .opportunities {
      display: grid;
      gap: 16px;
      margin: 24px 0;
    }

    .pain-point {
      background: #FEE2E2;
      border-left: 4px solid #EF4444;
      padding: 16px;
      border-radius: 6px;
    }

    .opportunity {
      background: #D1FAE5;
      border-left: 4px solid #10B981;
      padding: 16px;
      border-radius: 6px;
    }

    .severity-critical { border-left-color: #DC2626; background: #FEE2E2; }
    .severity-high { border-left-color: #EF4444; background: #FEF3C7; }
    .severity-medium { border-left-color: #F59E0B; background: #FEF9C3; }
    .severity-low { border-left-color: #84CC16; background: #F0FDF4; }

    .impact-high { border-left-color: #10B981; background: #D1FAE5; }
    .impact-medium { border-left-color: #06B6D4; background: #CFFAFE; }
    .impact-low { border-left-color: #8B5CF6; background: #EDE9FE; }

    .quote {
      font-size: 18px;
      font-style: italic;
      color: #636466;
      padding: 24px;
      border-left: 4px solid #6172F3;
      background: #F8FAFB;
      margin: 24px 0;
      border-radius: 6px;
    }

    .quote-source {
      font-size: 14px;
      font-style: normal;
      color: #0F1013;
      margin-top: 12px;
      font-weight: 600;
    }

    .recommendations {
      margin: 32px 0;
    }

    .recommendation-card {
      background: white;
      border: 1px solid #E7E7E9;
      border-radius: 12px;
      padding: 24px;
      margin: 24px 0;
    }

    .recommendation-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }

    .priority-badge {
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .priority-critical { background: #FEE2E2; color: #DC2626; }
    .priority-high { background: #FEF3C7; color: #B45309; }
    .priority-medium { background: #DBEAFE; color: #1E40AF; }
    .priority-low { background: #F0FDF4; color: #166534; }

    .implementation-steps {
      list-style: none;
      margin: 16px 0;
    }

    .implementation-steps li {
      padding: 8px 0 8px 32px;
      position: relative;
    }

    .implementation-steps li:before {
      content: "→";
      position: absolute;
      left: 0;
      color: #6172F3;
      font-weight: 700;
    }

    ul, ol {
      margin: 16px 0 16px 24px;
    }

    li {
      margin: 8px 0;
    }

    .evidence-list {
      list-style: none;
      margin: 12px 0;
    }

    .evidence-list li {
      padding: 8px 0 8px 28px;
      position: relative;
    }

    .evidence-list li:before {
      content: "✓";
      position: absolute;
      left: 0;
      color: #10B981;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(report.title)}</h1>

  <!-- Executive Summary -->
  <div class="executive-summary">
    <h2>📊 Executive Summary</h2>
    <p>${escapeHtml(report.executiveSummary.overview)}</p>

    <div class="metrics">
      ${report.executiveSummary.keyMetrics.map(metric => `
        <div class="metric-card">
          <div class="metric-label">${escapeHtml(metric.label)}</div>
          <div class="metric-value">${escapeHtml(String(metric.value))}</div>
        </div>
      `).join('')}
    </div>
  </div>

  <!-- Methodology -->
  <div class="methodology">
    <h2>🔬 Methodology</h2>
    <p><strong>Approach:</strong> ${escapeHtml(report.methodology.approach)}</p>

    ${report.methodology.techniques.length > 0 ? `
    <p><strong>Techniques Used:</strong></p>
    <ul>
      ${report.methodology.techniques.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
    </ul>
    ` : ''}

    ${report.methodology.participants ? `
    <p><strong>Participants:</strong> ${report.methodology.participants.count} participants${report.methodology.participants.demographics ? ` (${escapeHtml(report.methodology.participants.demographics)})` : ''}</p>
    ` : ''}

    ${report.methodology.duration ? `
    <p><strong>Duration:</strong> ${escapeHtml(report.methodology.duration)}</p>
    ` : ''}
  </div>

  <!-- Key Findings -->
  <h2>🎯 Key Findings</h2>
  <div class="findings">
    ${report.findings.map((finding, i) => `
      <div class="finding-card">
        <h3>${i + 1}. ${escapeHtml(finding.title)}</h3>
        <p>${escapeHtml(finding.description)}</p>

        ${finding.evidence && finding.evidence.length > 0 ? `
        <p><strong>Evidence:</strong></p>
        <ul class="evidence-list">
          ${finding.evidence.map(e => `<li>${escapeHtml(e)}</li>`).join('')}
        </ul>
        ` : ''}

        ${finding.visualization ? `
        <div class="visualization">
          ${this.render(finding.visualization.type, finding.visualization.data)}
        </div>
        ` : ''}
      </div>
    `).join('')}
  </div>

  <!-- Visual Analysis -->
  ${report.visualizations && report.visualizations.length > 0 ? `
  <h2>📈 Visual Analysis</h2>
  ${report.visualizations.map(viz => `
    <div class="visualization">
      <h3>${escapeHtml(viz.title)}</h3>
      ${this.render(viz.type, viz.data)}
    </div>
  `).join('')}
  ` : ''}

  <!-- Detailed Insights -->
  <h2>💡 Detailed Insights</h2>

  ${report.insights.painPoints.length > 0 ? `
  <h3>⚠️ Pain Points</h3>
  <div class="pain-points">
    ${report.insights.painPoints.map(pain => `
      <div class="pain-point severity-${pain.severity}">
        <h4>${escapeHtml(pain.title)}</h4>
        <p>${escapeHtml(pain.description)}</p>
        <p><small><strong>Severity:</strong> ${escapeHtml(pain.severity.toUpperCase())} | <strong>Affected Users:</strong> ${escapeHtml(pain.affectedUsers)}</small></p>
      </div>
    `).join('')}
  </div>
  ` : ''}

  ${report.insights.opportunities.length > 0 ? `
  <h3>✨ Opportunities</h3>
  <div class="opportunities">
    ${report.insights.opportunities.map(opp => `
      <div class="opportunity impact-${opp.impact}">
        <h4>${escapeHtml(opp.title)}</h4>
        <p>${escapeHtml(opp.description)}</p>
        <p><small><strong>Impact:</strong> ${escapeHtml(opp.impact.toUpperCase())}</small></p>
      </div>
    `).join('')}
  </div>
  ` : ''}

  ${report.insights.quotes.length > 0 ? `
  <h3>💬 User Quotes</h3>
  ${report.insights.quotes.map(q => `
    <div class="quote">
      "${escapeHtml(q.quote)}"
      <div class="quote-source">— ${escapeHtml(q.source)} <small>(${escapeHtml(q.context)})</small></div>
    </div>
  `).join('')}
  ` : ''}

  <!-- Recommendations -->
  <h2>🎯 Recommendations</h2>
  <div class="recommendations">
    ${report.recommendations.map((rec, i) => `
      <div class="recommendation-card">
        <div class="recommendation-header">
          <h3>${i + 1}. ${escapeHtml(rec.title)}</h3>
          <span class="priority-badge priority-${rec.priority}">${escapeHtml(rec.priority)}</span>
        </div>
        <p>${escapeHtml(rec.description)}</p>
        <p><strong>Impact:</strong> ${escapeHtml(rec.impact)}</p>
        <p><strong>Effort:</strong> ${escapeHtml(rec.effort.toUpperCase())}</p>

        ${rec.implementation.length > 0 ? `
        <p><strong>Implementation Steps:</strong></p>
        <ul class="implementation-steps">
          ${rec.implementation.map(step => `<li>${escapeHtml(step)}</li>`).join('')}
        </ul>
        ` : ''}
      </div>
    `).join('')}
  </div>

  ${report.appendix ? `
  <h2>📎 Appendix</h2>
  <div class="methodology">
    ${report.appendix.notes && report.appendix.notes.length > 0 ? `
    <h3>Additional Notes</h3>
    <ul>
      ${report.appendix.notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}
    </ul>
    ` : ''}
  </div>
  ` : ''}

</body>
</html>`;

    return html;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default ToolkitRenderer;
