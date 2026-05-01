/**
 * CardExportService
 *
 * Converts card data to styled HTML documents suitable for PDF export via Playwright.
 * Supports single-card export and multi-card session export with cover page and TOC.
 *
 * All styles are inlined for maximum compatibility with headless browser rendering.
 */

interface CardExportOptions {
  agentName?: string;
  agentRole?: string;
  createdAt?: string;
  title?: string;
}

interface SessionCard {
  cardType: string;
  cardData: any;
  agentName: string;
  agentRole: string;
  createdAt?: string;
}

// ── Shared Styles ───────────────────────────────────────────────────────────

const SHARED_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    color: #1a1a1a;
    background: #fff;
    max-width: 800px;
    margin: 0 auto;
    padding: 40px;
    line-height: 1.6;
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }

  h1 { font-size: 28px; font-weight: 700; margin-bottom: 8px; color: #1a1a1a; }
  h2 { font-size: 22px; font-weight: 600; margin-top: 32px; margin-bottom: 12px; color: #1a1a1a; }
  h3 { font-size: 17px; font-weight: 600; margin-top: 24px; margin-bottom: 8px; color: #1a1a1a; }
  h4 { font-size: 15px; font-weight: 600; margin-top: 16px; margin-bottom: 6px; color: #333; }
  p { margin-bottom: 12px; }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid #6172f3;
    padding-bottom: 16px;
    margin-bottom: 32px;
  }
  .header-brand {
    font-size: 20px;
    font-weight: 700;
    color: #6172f3;
    letter-spacing: -0.3px;
  }
  .header-meta {
    font-size: 12px;
    color: #6b7280;
    text-align: right;
  }

  .card-title { font-size: 24px; font-weight: 700; margin-bottom: 4px; }
  .card-attribution {
    font-size: 13px;
    color: #6b7280;
    margin-bottom: 24px;
  }
  .card-attribution span { font-weight: 500; color: #4b5563; }

  .section {
    background: #fafafa;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    padding: 20px;
    margin-bottom: 20px;
  }

  .badge {
    display: inline-block;
    font-size: 12px;
    font-weight: 500;
    padding: 3px 10px;
    border-radius: 12px;
    margin-right: 8px;
    margin-bottom: 4px;
  }
  .badge-gray { background: #f3f4f6; color: #4b5563; border: 1px solid #e0e0e0; }
  .badge-green { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
  .badge-red { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
  .badge-blue { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
  .badge-orange { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
  .badge-purple { background: #f5f3ff; color: #5b21b6; border: 1px solid #ddd6fe; }
  .badge-accent { background: #eef0ff; color: #3b4cc0; border: 1px solid #c7d0fc; }

  .bullet-list { list-style: none; padding: 0; margin: 8px 0; }
  .bullet-list li {
    position: relative;
    padding-left: 18px;
    margin-bottom: 6px;
    font-size: 13px;
    line-height: 1.5;
  }
  .bullet-list li::before {
    content: '';
    position: absolute;
    left: 0;
    top: 7px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }
  .bullet-green li::before { background: #10b981; }
  .bullet-red li::before { background: #ef4444; }
  .bullet-blue li::before { background: #3b82f6; }
  .bullet-orange li::before { background: #f59e0b; }
  .bullet-default li::before { background: #6b7280; }

  blockquote {
    border-left: 3px solid #6172f3;
    padding: 12px 16px;
    margin: 16px 0;
    background: #f8f9ff;
    font-style: italic;
    color: #374151;
    border-radius: 0 6px 6px 0;
    font-size: 14px;
  }

  .callout {
    background: #eef0ff;
    border: 1px solid #c7d0fc;
    border-left: 4px solid #6172f3;
    border-radius: 0 8px 8px 0;
    padding: 16px 20px;
    margin: 16px 0;
    font-size: 14px;
  }

  .info-bar {
    display: flex;
    gap: 24px;
    flex-wrap: wrap;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    padding: 10px 16px;
    margin-bottom: 16px;
    font-size: 13px;
    color: #4b5563;
  }
  .info-bar strong { color: #1a1a1a; font-weight: 600; }

  .metric-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    margin: 20px 0;
  }
  .metric-card {
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 16px;
    text-align: center;
  }
  .metric-value {
    font-size: 28px;
    font-weight: 700;
    color: #1a1a1a;
    line-height: 1.2;
  }
  .metric-label {
    font-size: 12px;
    color: #6b7280;
    margin-top: 4px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .metric-subtext {
    font-size: 11px;
    color: #9ca3af;
    margin-top: 2px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 16px 0;
    font-size: 13px;
  }
  th, td {
    padding: 12px;
    border: 1px solid #e0e0e0;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f3f4f6;
    font-weight: 600;
    color: #374151;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
  tbody tr:nth-child(even) { background: #fafafa; }
  tbody tr:hover { background: #f0f0f5; }

  .swot-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    overflow: hidden;
    margin: 16px 0;
  }
  .swot-cell {
    padding: 20px;
    min-height: 140px;
  }
  .swot-cell h4 {
    margin-top: 0;
    margin-bottom: 10px;
    font-size: 14px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .swot-cell ul { list-style: disc; padding-left: 20px; margin: 0; }
  .swot-cell li { margin-bottom: 4px; font-size: 13px; }
  .swot-strengths { background: #ecfdf5; border-right: 1px solid #e0e0e0; border-bottom: 1px solid #e0e0e0; }
  .swot-strengths h4 { color: #065f46; }
  .swot-weaknesses { background: #fef2f2; border-bottom: 1px solid #e0e0e0; }
  .swot-weaknesses h4 { color: #991b1b; }
  .swot-opportunities { background: #eff6ff; border-right: 1px solid #e0e0e0; }
  .swot-opportunities h4 { color: #1e40af; }
  .swot-threats { background: #fffbeb; }
  .swot-threats h4 { color: #92400e; }

  .bmc-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 0;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    overflow: hidden;
    margin: 16px 0;
  }
  .bmc-cell {
    padding: 16px;
    border-right: 1px solid #e0e0e0;
    border-bottom: 1px solid #e0e0e0;
    min-height: 120px;
  }
  .bmc-cell:nth-child(3n) { border-right: none; }
  .bmc-cell:nth-last-child(-n+3) { border-bottom: none; }
  .bmc-cell h4 {
    margin: 0 0 8px 0;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #6172f3;
  }
  .bmc-cell ul { list-style: disc; padding-left: 16px; margin: 0; }
  .bmc-cell li { font-size: 12px; margin-bottom: 3px; color: #374151; }
  .bmc-cell p { font-size: 12px; color: #374151; margin: 0; }
  .bmc-empty { background: #f9fafb; }

  .numbered-list { padding-left: 20px; margin: 12px 0; }
  .numbered-list li { margin-bottom: 8px; font-size: 13px; line-height: 1.5; }

  .wireframe-component {
    background: #f9fafb;
    border: 1px dashed #d1d5db;
    border-radius: 6px;
    padding: 12px 16px;
    margin-bottom: 8px;
    font-size: 13px;
  }
  .wireframe-component .type-label {
    font-weight: 600;
    color: #6172f3;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 16px 0;
  }
  .kpi-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 14px;
  }
  .kpi-name { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 4px; }
  .kpi-value { font-size: 22px; font-weight: 700; color: #1a1a1a; }
  .kpi-trend { font-size: 12px; margin-top: 2px; }
  .kpi-trend-up { color: #10b981; }
  .kpi-trend-down { color: #ef4444; }
  .kpi-trend-flat { color: #6b7280; }

  .divider {
    border: none;
    border-top: 1px solid #e0e0e0;
    margin: 40px 0;
  }

  .cover-page {
    min-height: 500px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    padding: 80px 40px;
  }
  .cover-title {
    font-size: 36px;
    font-weight: 700;
    color: #1a1a1a;
    margin-bottom: 16px;
    line-height: 1.2;
  }
  .cover-subtitle {
    font-size: 16px;
    color: #6b7280;
    margin-bottom: 40px;
  }
  .cover-brand {
    font-size: 14px;
    color: #6172f3;
    font-weight: 600;
    letter-spacing: 1px;
    text-transform: uppercase;
  }
  .cover-meta {
    font-size: 13px;
    color: #9ca3af;
    margin-top: 8px;
  }

  .toc { margin: 32px 0; }
  .toc-item {
    display: flex;
    align-items: baseline;
    padding: 8px 0;
    border-bottom: 1px dotted #e0e0e0;
    text-decoration: none;
    color: #1a1a1a;
    font-size: 14px;
  }
  .toc-item:hover { color: #6172f3; }
  .toc-number {
    font-weight: 600;
    color: #6172f3;
    min-width: 28px;
  }
  .toc-title { flex: 1; }
  .toc-agent { font-size: 12px; color: #9ca3af; margin-left: 8px; }

  .page-break { page-break-before: always; }

  @media print {
    body { padding: 20px; background: #fff; }
    .section { background: #fff; border-color: #ccc; }
    .swot-strengths, .swot-weaknesses, .swot-opportunities, .swot-threats { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .metric-card, .kpi-card { background: #fff; }
    .callout { background: #fff; border-left-color: #6172f3; }
    .page-break { page-break-before: always; }
    a { color: #1a1a1a; text-decoration: none; }
  }
`;

// ── Helper Utilities ────────────────────────────────────────────────────────

function esc(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

function marketPositionBadge(position: string): string {
  const p = (position || 'Challenger').toLowerCase();
  if (p.includes('leader')) return `<span class="badge badge-green">${esc(position)}</span>`;
  if (p.includes('challenger')) return `<span class="badge badge-blue">${esc(position)}</span>`;
  if (p.includes('niche')) return `<span class="badge badge-purple">${esc(position)}</span>`;
  if (p.includes('mid')) return `<span class="badge badge-orange">${esc(position)}</span>`;
  return `<span class="badge badge-gray">${esc(position)}</span>`;
}

function bulletList(items: string[], colorClass: string): string {
  if (!Array.isArray(items) || items.length === 0) return '';
  const listItems = items.map(item => `<li>${esc(item)}</li>`).join('\n');
  return `<ul class="bullet-list ${colorClass}">\n${listItems}\n</ul>`;
}

/**
 * Get display name for a card. Uses cardData-specific titles when available
 * (e.g., wireframe pageName, persona name) so TOC shows meaningful names.
 */
function getCardDisplayName(cardType: string, cardData?: any): string {
  if (cardData) {
    // Wireframe: use pageName (e.g., "Homepage", "Search Results")
    if (cardType === 'wireframe' && cardData.pageName) {
      return `Wireframe: ${cardData.pageName}`;
    }
    // Persona: use persona name
    if (cardType === 'persona_profile' && (cardData.name || cardData.personas?.[0]?.name)) {
      const name = cardData.name || cardData.personas?.[0]?.name;
      return `Persona: ${name}`;
    }
    // Use title field if available
    if (cardData.title) {
      return cardData.title;
    }
  }
  return cardTypeDisplayName(cardType);
}

function cardTypeDisplayName(cardType: string): string {
  const names: Record<string, string> = {
    competitor_landscape: 'Competitor Landscape',
    persona_profile: 'Persona Profile',
    swot_analysis: 'SWOT Analysis',
    wireframe: 'Wireframe',
    strategy_insight: 'Strategy Insight',
    comparison_matrix: 'Comparison Matrix',
    market_data: 'Market Data',
    business_model_canvas: 'Business Model Canvas',
    analytics_summary: 'Analytics Summary',
    journey_map: 'Journey Map',
    data_chart: 'Data Chart',
    monetization_analysis: 'Monetization Analysis',
    product_validation: 'Product Validation',
    agent_summary: 'Agent Summary',
    flowchart: 'Flowchart',
    erd_diagram: 'ERD Diagram',
    generic_result: 'Analysis Result',
  };
  return names[cardType] || cardType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Minimal inline markdown conversion: **bold**, *italic*, and `- ` bullet lines.
 */
function renderMarkdown(text: string): string {
  if (!text) return '';
  const escaped = esc(text);
  let html = escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Convert lines starting with "- " into a bullet list
  const lines = html.split('\n');
  let inList = false;
  const result: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ')) {
      if (!inList) { result.push('<ul class="bullet-list bullet-default">'); inList = true; }
      result.push(`<li>${trimmed.slice(2)}</li>`);
    } else {
      if (inList) { result.push('</ul>'); inList = false; }
      if (trimmed.length > 0) {
        result.push(`<p>${trimmed}</p>`);
      }
    }
  }
  if (inList) result.push('</ul>');
  return result.join('\n');
}

// ── Card Type Renderers ─────────────────────────────────────────────────────

function renderCompetitorLandscape(data: any): string {
  const competitors = Array.isArray(data.competitors) ? data.competitors : [];
  let html = '';

  for (const comp of competitors) {
    html += `<div class="section">`;
    html += `<h3>${esc(comp.name)}</h3>`;
    if (comp.url) {
      html += `<p style="font-size: 12px; color: #6b7280; margin-bottom: 8px;">${esc(comp.url)}</p>`;
    }
    if (comp.description || comp.tagline) {
      html += `<p>${esc(comp.description || comp.tagline)}</p>`;
    }
    html += `<div style="margin: 8px 0;">`;
    html += `<span class="badge badge-gray">${esc(comp.pricing || 'Pricing not available')}</span>`;
    html += marketPositionBadge(comp.marketPosition || 'Challenger');
    html += `</div>`;

    if (Array.isArray(comp.strengths) && comp.strengths.length > 0) {
      html += `<h4>Strengths</h4>`;
      html += bulletList(comp.strengths, 'bullet-green');
    }
    if (Array.isArray(comp.weaknesses) && comp.weaknesses.length > 0) {
      html += `<h4>Weaknesses</h4>`;
      html += bulletList(comp.weaknesses, 'bullet-red');
    }
    html += `</div>`;
  }

  if (data.summary) {
    html += `<div class="callout"><strong>Market Summary:</strong> ${esc(data.summary)}</div>`;
  }
  if (data.marketGap) {
    html += `<div class="callout"><strong>Market Gap:</strong> ${esc(data.marketGap)}</div>`;
  }

  return html;
}

function renderPersonaProfile(data: any): string {
  // Handle both formats: { personas: [...] } and { name, role, goals, ... } (single persona)
  let personas: any[];
  if (Array.isArray(data.personas) && data.personas.length > 0) {
    personas = data.personas;
  } else if (data.name || data.role || data.goals) {
    personas = [data]; // Single persona — wrap in array
  } else {
    personas = [];
  }
  let html = '';

  for (const persona of personas) {
    html += `<div class="section">`;
    html += `<h3>${esc(persona.name)}</h3>`;
    html += `<div class="info-bar">`;
    if (persona.age) html += `<div><strong>Age:</strong> ${esc(persona.age)}</div>`;
    if (persona.role) html += `<div><strong>Role:</strong> ${esc(persona.role)}</div>`;
    if (persona.location) html += `<div><strong>Location:</strong> ${esc(persona.location)}</div>`;
    html += `</div>`;

    if (persona.bio) {
      html += `<p>${esc(persona.bio)}</p>`;
    }

    if (Array.isArray(persona.goals) && persona.goals.length > 0) {
      html += `<h4>Goals</h4>`;
      html += bulletList(persona.goals, 'bullet-green');
    }
    if (Array.isArray(persona.painPoints) && persona.painPoints.length > 0) {
      html += `<h4>Frustrations</h4>`;
      html += bulletList(persona.painPoints, 'bullet-red');
    }
    if (persona.quote) {
      html += `<blockquote>"${esc(persona.quote)}"</blockquote>`;
    }
    html += `</div>`;
  }

  if (data.summary) {
    html += `<p style="margin-top: 16px; color: #4b5563;">${esc(data.summary)}</p>`;
  }

  return html;
}

function renderSwotAnalysis(data: any): string {
  const renderItems = (items: any[]) => {
    if (!Array.isArray(items) || items.length === 0) return '<li>None identified</li>';
    return items.map(item => `<li>${esc(item)}</li>`).join('\n');
  };

  let html = '';
  if (data.title) {
    html += `<h3>${esc(data.title)}</h3>`;
  }
  html += `<div class="swot-grid">`;
  html += `<div class="swot-cell swot-strengths"><h4>Strengths</h4><ul>${renderItems(data.strengths)}</ul></div>`;
  html += `<div class="swot-cell swot-weaknesses"><h4>Weaknesses</h4><ul>${renderItems(data.weaknesses)}</ul></div>`;
  html += `<div class="swot-cell swot-opportunities"><h4>Opportunities</h4><ul>${renderItems(data.opportunities)}</ul></div>`;
  html += `<div class="swot-cell swot-threats"><h4>Threats</h4><ul>${renderItems(data.threats)}</ul></div>`;
  html += `</div>`;
  return html;
}

function renderWireframe(data: any): string {
  let html = '';

  if (data.pageName) {
    html += `<h3>${esc(data.pageName)}</h3>`;
  }
  if (data.deviceType) {
    html += `<span class="badge badge-accent" style="margin-bottom: 16px; display: inline-block;">${esc(data.deviceType)}</span>`;
  }

  // If SVG content exists, embed it directly
  if (data.svg) {
    const svgContent = String(data.svg);
    if (svgContent.trim().startsWith('<svg')) {
      html += `<div style="margin: 20px 0; text-align: center;">${svgContent}</div>`;
    } else {
      html += `<div style="margin: 20px 0; text-align: center;"><img src="data:image/svg+xml;base64,${svgContent}" style="max-width: 100%; height: auto;" alt="Wireframe" /></div>`;
    }
  } else if (Array.isArray(data.components) && data.components.length > 0) {
    // Render as a visual wireframe layout (not just a text list)
    const isDesktop = data.deviceType === 'desktop';
    const frameWidth = isDesktop ? '100%' : '320px';
    const frameBorder = isDesktop
      ? `<div style="height: 32px; background: #f0f0f0; border-bottom: 1px solid #ddd; display: flex; align-items: center; padding: 0 12px; gap: 6px; border-radius: 8px 8px 0 0;">
           <div style="width: 10px; height: 10px; border-radius: 50%; background: #ff5f57;"></div>
           <div style="width: 10px; height: 10px; border-radius: 50%; background: #febc2e;"></div>
           <div style="width: 10px; height: 10px; border-radius: 50%; background: #28c840;"></div>
           <div style="flex: 1; height: 18px; background: #fff; border-radius: 4px; border: 1px solid #ddd; margin-left: 8px;"></div>
         </div>`
      : '';

    html += `<div style="margin: 20px auto; max-width: ${frameWidth}; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; background: #fff;">`;
    html += frameBorder;
    html += `<div style="padding: 0;">`;

    for (const comp of data.components) {
      const type = typeof comp === 'string' ? 'generic' : (comp.type || 'generic');
      const label = typeof comp === 'string' ? comp : (comp.label || comp.type || '');

      // Render each component as a visual block
      if (type === 'header' || type.includes('header')) {
        html += `<div style="padding: 16px 24px; border-bottom: 1px solid #e0e0e0; display: flex; align-items: center; justify-content: space-between; background: #fff;">
          <div style="font-weight: 600; font-size: 14px; color: #1a1a1a;">${esc(label)}</div>
          <div style="display: flex; gap: 12px;">
            <div style="width: 50px; height: 8px; background: #e5e5e5; border-radius: 4px;"></div>
            <div style="width: 50px; height: 8px; background: #e5e5e5; border-radius: 4px;"></div>
          </div>
        </div>`;
      } else if (type === 'navigation' || type.includes('nav')) {
        html += `<div style="padding: 12px 24px; border-bottom: 1px solid #e0e0e0; display: flex; gap: 16px; align-items: center; background: #fff;">
          <div style="font-weight: 700; font-size: 13px;">Logo</div>
          <div style="display: flex; gap: 14px; flex: 1;">
            ${label.split(/[,;()]/).filter(Boolean).slice(0, 5).map((item: string) =>
              `<div style="font-size: 11px; color: #666;">${esc(item.trim())}</div>`
            ).join('')}
          </div>
        </div>`;
      } else if (type === 'hero') {
        html += `<div style="padding: 32px 24px; background: #fafafa;">
          <div style="font-weight: 700; font-size: 20px; color: #1a1a1a; margin-bottom: 8px;">${esc(label)}</div>
          <div style="width: 60%; height: 8px; background: #e5e5e5; border-radius: 4px; margin-bottom: 6px;"></div>
          <div style="width: 40%; height: 8px; background: #e5e5e5; border-radius: 4px; margin-bottom: 16px;"></div>
          <div style="display: inline-block; padding: 8px 20px; background: #333; color: #fff; border-radius: 4px; font-size: 12px;">Button</div>
        </div>`;
      } else if (type === 'search' || type.includes('search')) {
        html += `<div style="padding: 12px 24px;">
          <div style="border: 1.5px solid #ccc; border-radius: 6px; padding: 10px 14px; display: flex; align-items: center; gap: 8px;">
            <div style="color: #aaa; font-size: 14px;">&#x1F50D;</div>
            <div style="font-size: 12px; color: #aaa;">${esc(label)}</div>
          </div>
        </div>`;
      } else if (type === 'card' || type === 'card-grid' || type.includes('card')) {
        html += `<div style="padding: 12px 24px;">
          <div style="border: 1px solid #e0e0e0; border-radius: 6px; overflow: hidden;">
            <div style="height: 80px; background: #f0f0f0; position: relative;">
              <svg style="position: absolute; inset: 0; width: 100%; height: 100%;" preserveAspectRatio="none" viewBox="0 0 100 100">
                <line x1="0" y1="0" x2="100" y2="100" stroke="#ddd" stroke-width="0.5"/>
                <line x1="100" y1="0" x2="0" y2="100" stroke="#ddd" stroke-width="0.5"/>
              </svg>
            </div>
            <div style="padding: 12px;">
              <div style="font-size: 12px; font-weight: 600; color: #1a1a1a; margin-bottom: 6px;">${esc(label)}</div>
              <div style="width: 80%; height: 6px; background: #f0f0f0; border-radius: 3px;"></div>
            </div>
          </div>
        </div>`;
      } else if (type === 'image' || type === 'image-placeholder') {
        html += `<div style="padding: 12px 24px;">
          <div style="height: 100px; background: #f0f0f0; border: 1px solid #e0e0e0; border-radius: 6px; position: relative;">
            <svg style="position: absolute; inset: 0; width: 100%; height: 100%;" preserveAspectRatio="none" viewBox="0 0 100 100">
              <line x1="0" y1="0" x2="100" y2="100" stroke="#ccc" stroke-width="0.4"/>
              <line x1="100" y1="0" x2="0" y2="100" stroke="#ccc" stroke-width="0.4"/>
            </svg>
            <div style="position: absolute; bottom: 6px; width: 100%; text-align: center; font-size: 10px; color: #aaa;">${esc(label)}</div>
          </div>
        </div>`;
      } else if (type === 'button') {
        html += `<div style="padding: 8px 24px;">
          <div style="display: inline-block; padding: 10px 24px; background: #333; color: #fff; border-radius: 4px; font-size: 12px; font-weight: 500;">${esc(label)}</div>
        </div>`;
      } else if (type === 'footer') {
        html += `<div style="padding: 16px 24px; border-top: 1px solid #e0e0e0; background: #fafafa; display: flex; justify-content: space-between; align-items: center;">
          <div style="font-size: 12px; font-weight: 600; color: #1a1a1a;">${esc(label)}</div>
          <div style="display: flex; gap: 12px;">
            <div style="font-size: 10px; color: #999;">Home</div>
            <div style="font-size: 10px; color: #999;">About</div>
            <div style="font-size: 10px; color: #999;">Contact</div>
          </div>
        </div>`;
      } else if (type === 'form-input' || type === 'form') {
        html += `<div style="padding: 8px 24px;">
          <div style="font-size: 11px; color: #1a1a1a; font-weight: 500; margin-bottom: 4px;">${esc(label)}</div>
          <div style="border: 1.5px solid #ccc; border-radius: 4px; height: 32px; background: #fff;"></div>
        </div>`;
      } else if (type === 'list') {
        html += `<div style="padding: 8px 24px;">
          <div style="font-size: 12px; font-weight: 600; margin-bottom: 8px;">${esc(label)}</div>
          ${[1,2,3].map(() => `<div style="display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #eee;">
            <div style="width: 28px; height: 28px; border-radius: 4px; background: #f0f0f0;"></div>
            <div style="flex: 1;"><div style="width: 50%; height: 6px; background: #f0f0f0; border-radius: 3px;"></div></div>
          </div>`).join('')}
        </div>`;
      } else if (type === 'text-block' || type === 'text') {
        html += `<div style="padding: 8px 24px;">
          <div style="font-size: 13px; font-weight: 600; margin-bottom: 6px;">${esc(label)}</div>
          <div style="width: 100%; height: 6px; background: #f0f0f0; border-radius: 3px; margin-bottom: 4px;"></div>
          <div style="width: 85%; height: 6px; background: #f0f0f0; border-radius: 3px; margin-bottom: 4px;"></div>
          <div style="width: 60%; height: 6px; background: #f0f0f0; border-radius: 3px;"></div>
        </div>`;
      } else if (type === 'divider') {
        html += `<div style="padding: 4px 24px;"><hr style="border: none; border-top: 1px solid #e0e0e0; margin: 0;" /></div>`;
      } else {
        // Generic component
        html += `<div style="padding: 8px 24px;">
          <div style="border: 1.5px dashed #e0e0e0; border-radius: 4px; padding: 12px; text-align: center; font-size: 12px; color: #888; background: #fafafa;">${esc(label)}</div>
        </div>`;
      }
    }
    html += `</div></div>`;
  }

  // Annotations
  if (Array.isArray(data.annotations) && data.annotations.length > 0) {
    html += `<div style="margin-top: 16px; padding: 12px 16px; background: #f8f8f8; border-radius: 6px; border: 1px solid #eee;">`;
    html += `<div style="font-size: 11px; font-weight: 600; color: #666; text-transform: uppercase; margin-bottom: 6px;">Annotations</div>`;
    data.annotations.forEach((note: string, idx: number) => {
      html += `<div style="font-size: 13px; color: #1a1a1a; margin-bottom: 3px;">${idx + 1}. ${esc(note)}</div>`;
    });
    html += `</div>`;
  }

  return html;
}

function renderStrategyInsight(data: any): string {
  let html = '';

  // Key insight / summary as callout
  if (data.summary) {
    html += `<div class="callout"><strong>Key Insight:</strong> ${esc(data.summary)}</div>`;
  }

  // Supporting points as bullets
  if (Array.isArray(data.points) && data.points.length > 0) {
    html += `<h4>Strategic Points</h4>`;
    for (const point of data.points) {
      const priorityBadge = point.priority === 'high'
        ? '<span class="badge badge-red">High</span>'
        : point.priority === 'low'
          ? '<span class="badge badge-gray">Low</span>'
          : '<span class="badge badge-orange">Medium</span>';
      html += `<div style="margin-bottom: 12px;">`;
      html += `<div style="margin-bottom: 4px;">${priorityBadge} <strong>${esc(point.label)}</strong></div>`;
      html += `<p style="margin: 0; font-size: 13px; color: #374151;">${esc(point.insight)}</p>`;
      html += `</div>`;
    }
  }

  // Recommendations
  if (Array.isArray(data.recommendations) && data.recommendations.length > 0) {
    html += `<h4>Recommendations</h4>`;
    html += `<ol class="numbered-list">`;
    for (const rec of data.recommendations) {
      html += `<li>${esc(typeof rec === 'string' ? rec : rec.text || rec.recommendation || '')}</li>`;
    }
    html += `</ol>`;
  }

  return html;
}

function renderComparisonMatrix(data: any): string {
  let html = '';
  if (data.title) {
    html += `<h3>${esc(data.title)}</h3>`;
  }

  const allProducts = [data.ourProduct, ...(Array.isArray(data.competitors) ? data.competitors : [])].filter(Boolean);
  const features = Array.isArray(data.features) ? data.features : [];

  if (allProducts.length === 0 || features.length === 0) {
    return `<p>No comparison data available.</p>`;
  }

  html += `<table>`;
  html += `<thead><tr><th>Feature</th>`;
  for (const product of allProducts) {
    const isOurs = product === data.ourProduct;
    html += `<th${isOurs ? ' style="color: #6172f3;"' : ''}>${esc(product)}</th>`;
  }
  html += `</tr></thead>`;
  html += `<tbody>`;
  for (const feature of features) {
    html += `<tr><td style="font-weight: 500;">${esc(feature.name)}</td>`;
    for (const product of allProducts) {
      const rating = feature.ratings?.[product] || '-';
      let cellStyle = '';
      const ratingLower = String(rating).toLowerCase();
      if (['yes', 'strong', 'excellent', 'full'].some(w => ratingLower.includes(w))) {
        cellStyle = 'color: #10b981; font-weight: 500;';
      } else if (['no', 'none', 'weak', 'missing'].some(w => ratingLower.includes(w))) {
        cellStyle = 'color: #ef4444;';
      } else if (ratingLower === 'planned') {
        cellStyle = 'color: #6172f3; font-style: italic;';
      }
      html += `<td style="${cellStyle}">${esc(rating)}</td>`;
    }
    html += `</tr>`;
  }
  html += `</tbody></table>`;
  return html;
}

function renderMarketData(data: any): string {
  let html = '';

  // Metrics grid
  if (Array.isArray(data.metrics) && data.metrics.length > 0) {
    html += `<div class="metric-grid">`;
    for (const metric of data.metrics) {
      html += `<div class="metric-card">`;
      html += `<div class="metric-value">${esc(metric.value)}</div>`;
      html += `<div class="metric-label">${esc(metric.label)}</div>`;
      if (metric.subtext) {
        html += `<div class="metric-subtext">${esc(metric.subtext)}</div>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
  }

  // Summary narrative
  if (data.summary) {
    html += `<div style="margin-top: 16px;">${renderMarkdown(data.summary)}</div>`;
  }

  // Segments
  if (Array.isArray(data.segments) && data.segments.length > 0) {
    html += `<h4>Market Segments</h4>`;
    for (const seg of data.segments) {
      html += `<div style="margin-bottom: 8px;">`;
      html += `<strong>${esc(seg.name)}</strong>`;
      if (seg.size) html += ` <span class="badge badge-gray">${esc(seg.size)}</span>`;
      if (seg.description) html += `<p style="margin: 2px 0 0; font-size: 13px; color: #4b5563;">${esc(seg.description)}</p>`;
      html += `</div>`;
    }
  }

  return html;
}

function renderBusinessModelCanvas(data: any): string {
  const cell = (label: string, key: string) => {
    const content = data[key];
    let inner = '';
    if (Array.isArray(content)) {
      inner = `<ul>${content.map((item: any) => `<li>${esc(typeof item === 'string' ? item : item.name || item.description || JSON.stringify(item))}</li>`).join('')}</ul>`;
    } else if (typeof content === 'string' && content.trim()) {
      inner = `<p>${esc(content)}</p>`;
    } else if (content && typeof content === 'object') {
      const entries = Object.entries(content);
      inner = `<ul>${entries.map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${esc(String(v))}</li>`).join('')}</ul>`;
    } else {
      inner = `<p style="color: #9ca3af; font-style: italic;">Not defined</p>`;
    }
    return `<div class="bmc-cell"><h4>${esc(label)}</h4>${inner}</div>`;
  };

  let html = '';
  if (data.title) {
    html += `<h3>${esc(data.title)}</h3>`;
  }
  html += `<div class="bmc-grid">`;
  // Row 1
  html += cell('Key Partners', 'keyPartners');
  html += cell('Key Activities', 'keyActivities');
  html += cell('Value Propositions', 'valuePropositions');
  // Row 2
  html += cell('Customer Relationships', 'customerRelationships');
  html += cell('Customer Segments', 'customerSegments');
  html += cell('Channels', 'channels');
  // Row 3
  html += cell('Cost Structure', 'costStructure');
  html += `<div class="bmc-cell bmc-empty"></div>`;
  html += cell('Revenue Streams', 'revenueStreams');
  html += `</div>`;

  return html;
}

function renderAnalyticsSummary(data: any): string {
  let html = '';

  // KPI cards
  const kpis = Array.isArray(data.kpis) ? data.kpis : (Array.isArray(data.metrics) ? data.metrics : []);
  if (kpis.length > 0) {
    html += `<div class="kpi-grid">`;
    for (const kpi of kpis) {
      html += `<div class="kpi-card">`;
      html += `<div class="kpi-name">${esc(kpi.name || kpi.label || kpi.metric)}</div>`;
      html += `<div class="kpi-value">${esc(kpi.value)}</div>`;
      if (kpi.trend || kpi.change) {
        const trend = String(kpi.trend || kpi.change);
        const trendClass = trend.startsWith('+') || trend.toLowerCase().includes('up')
          ? 'kpi-trend-up'
          : trend.startsWith('-') || trend.toLowerCase().includes('down')
            ? 'kpi-trend-down'
            : 'kpi-trend-flat';
        html += `<div class="kpi-trend ${trendClass}">${esc(trend)}</div>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
  }

  // Summary text
  if (data.summary) {
    html += `<div style="margin-top: 16px;">${renderMarkdown(data.summary)}</div>`;
  }

  // Insights
  if (Array.isArray(data.insights) && data.insights.length > 0) {
    html += `<h4>Insights</h4>`;
    html += bulletList(data.insights.map((i: any) => typeof i === 'string' ? i : i.text || i.insight || ''), 'bullet-blue');
  }

  return html;
}

function renderJourneyMap(data: any): string {
  let html = '';
  if (data.title) html += `<h3>${esc(data.title)}</h3>`;
  if (data.persona?.name) {
    html += `<p style="color: #6b7280;">Persona: <strong>${esc(data.persona.name)}</strong>${data.persona.occupation ? ` — ${esc(data.persona.occupation)}` : ''}</p>`;
  }
  const stages = Array.isArray(data.stages) ? data.stages : [];
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i];
    html += `<div class="section" style="border-left: 3px solid #6172f3; padding-left: 16px; margin-bottom: 16px;">`;
    html += `<h4>Stage ${i + 1}: ${esc(stage.name)}</h4>`;
    if (stage.duration) html += `<span class="badge badge-gray">${esc(stage.duration)}</span>`;
    if (stage.emotionScore != null) {
      const emoji = stage.emotionScore >= 4 ? '😊' : stage.emotionScore >= 2 ? '😐' : '😞';
      html += ` <span style="font-size: 14px;">${emoji} ${stage.emotionScore}/5</span>`;
    }
    if (Array.isArray(stage.touchpoints) && stage.touchpoints.length > 0) {
      html += `<p style="margin-top: 8px;"><strong>Touchpoints:</strong></p>`;
      html += bulletList(stage.touchpoints, 'bullet-blue');
    }
    if (Array.isArray(stage.painPoints) && stage.painPoints.length > 0) {
      html += `<p><strong>Pain Points:</strong></p>`;
      html += bulletList(stage.painPoints, 'bullet-red');
    }
    if (Array.isArray(stage.opportunities) && stage.opportunities.length > 0) {
      html += `<p><strong>Opportunities:</strong></p>`;
      html += bulletList(stage.opportunities, 'bullet-green');
    }
    html += `</div>`;
  }
  if (Array.isArray(data.criticalMoments) && data.criticalMoments.length > 0) {
    html += `<div class="callout"><strong>Critical Moments:</strong></div>`;
    html += bulletList(data.criticalMoments, 'bullet-red');
  }
  return html;
}

function renderFlowchart(data: any): string {
  let html = '';
  if (data.title) html += `<h3>${esc(data.title)}</h3>`;
  if (data.description) html += `<p>${esc(data.description)}</p>`;
  if (data.nodeCount) html += `<span class="badge badge-gray">${data.nodeCount} nodes</span>`;
  if (data.svg) {
    const svgContent = String(data.svg);
    if (svgContent.trim().startsWith('<svg')) {
      html += `<div style="margin: 20px 0; text-align: center;">${svgContent}</div>`;
    } else {
      html += `<div style="margin: 20px 0; text-align: center;"><img src="data:image/svg+xml;base64,${svgContent}" style="max-width: 100%; height: auto;" alt="Flowchart" /></div>`;
    }
  }
  if (data.content) html += renderMarkdown(String(data.content));
  return html;
}

function renderErdDiagram(data: any): string {
  let html = '';
  if (data.title) html += `<h3>${esc(data.title)}</h3>`;
  if (data.description) html += `<p>${esc(data.description)}</p>`;
  if (data.tableCount) html += `<span class="badge badge-gray">${data.tableCount} tables</span>`;
  if (data.svg) {
    const svgContent = String(data.svg);
    if (svgContent.trim().startsWith('<svg')) {
      html += `<div style="margin: 20px 0; text-align: center;">${svgContent}</div>`;
    } else {
      html += `<div style="margin: 20px 0; text-align: center;"><img src="data:image/svg+xml;base64,${svgContent}" style="max-width: 100%; height: auto;" alt="ERD Diagram" /></div>`;
    }
  }
  if (data.content) html += renderMarkdown(String(data.content));
  return html;
}

function renderProductValidation(data: any): string {
  let html = '';
  // Overall verdict
  const verdictColor = data.overallVerdict === 'Proceed' ? '#10b981' : data.overallVerdict === 'Pivot' ? '#ef4444' : '#f59e0b';
  html += `<div style="display: flex; align-items: center; gap: 16px; margin-bottom: 20px;">`;
  if (data.overallScore != null) {
    html += `<div style="width: 64px; height: 64px; border-radius: 50%; background: ${verdictColor}15; border: 3px solid ${verdictColor}; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700; color: ${verdictColor};">${data.overallScore}</div>`;
  }
  html += `<div>`;
  if (data.overallVerdict) html += `<div style="font-size: 20px; font-weight: 700; color: ${verdictColor};">${esc(data.overallVerdict)}</div>`;
  if (data.evidenceQuality) html += `<div style="font-size: 13px; color: #6b7280;">Evidence quality: ${esc(data.evidenceQuality)}</div>`;
  html += `</div></div>`;

  if (data.bottomLine) {
    html += `<div class="callout"><strong>Bottom Line:</strong> ${esc(data.bottomLine)}</div>`;
  }

  // Dimensions
  const dims = Array.isArray(data.dimensions) ? data.dimensions : [];
  if (dims.length > 0) {
    html += `<h4>Validation Dimensions</h4>`;
    for (const dim of dims) {
      const statusColor = dim.status === 'green' ? '#10b981' : dim.status === 'red' ? '#ef4444' : '#f59e0b';
      html += `<div class="section" style="border-left: 3px solid ${statusColor}; padding-left: 12px; margin-bottom: 12px;">`;
      html += `<div style="display: flex; align-items: center; gap: 8px;">`;
      html += `<strong>${esc(dim.name)}</strong>`;
      html += `<span class="badge" style="background: ${statusColor}15; color: ${statusColor}; border: 1px solid ${statusColor}30;">${dim.score}/100</span>`;
      html += `</div>`;
      if (dim.rationale) html += `<p style="font-size: 13px; margin: 4px 0;">${esc(dim.rationale)}</p>`;
      if (dim.recommendation) html += `<p style="font-size: 12px; color: #6b7280;"><em>Recommendation: ${esc(dim.recommendation)}</em></p>`;
      html += `</div>`;
    }
  }

  // Risks
  const risks = Array.isArray(data.risks) ? data.risks : [];
  if (risks.length > 0) {
    html += `<h4>Risks</h4>`;
    for (const risk of risks) {
      const sevColor = risk.severity === 'high' ? '#ef4444' : risk.severity === 'medium' ? '#f59e0b' : '#10b981';
      html += `<div style="margin-bottom: 8px;">`;
      html += `<span class="badge" style="background: ${sevColor}15; color: ${sevColor}; border: 1px solid ${sevColor}30;">${esc(risk.severity)}</span> `;
      html += `<strong>${esc(risk.risk)}</strong>`;
      if (risk.mitigation) html += `<p style="font-size: 12px; color: #6b7280; margin: 2px 0 0;">Mitigation: ${esc(risk.mitigation)}</p>`;
      html += `</div>`;
    }
  }

  // Validation actions
  if (Array.isArray(data.validationActions) && data.validationActions.length > 0) {
    html += `<h4>Next Steps</h4>`;
    html += bulletList(data.validationActions, 'bullet-blue');
  }
  return html;
}

function renderAgentSummary(data: any): string {
  let html = '';
  if (data.headline) {
    html += `<div class="callout" style="font-size: 16px; font-weight: 600;">${esc(data.headline)}</div>`;
  }
  if (data.summary) {
    html += `<p style="font-size: 14px; line-height: 1.6; margin: 12px 0;">${esc(data.summary)}</p>`;
  }
  if (data.deliverableCount) {
    html += `<p style="color: #6b7280; font-size: 13px;">${data.deliverableCount} deliverable${data.deliverableCount !== 1 ? 's' : ''} produced</p>`;
  }
  if (Array.isArray(data.cardTypes) && data.cardTypes.length > 0) {
    html += `<div style="margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap;">`;
    for (const ct of data.cardTypes) {
      html += `<span class="badge badge-accent">${esc(cardTypeDisplayName(ct))}</span>`;
    }
    html += `</div>`;
  }
  if (data.confidence) {
    const confColor = data.confidence === 'high' ? '#10b981' : data.confidence === 'medium' ? '#f59e0b' : '#ef4444';
    html += `<p style="margin-top: 8px;"><span class="badge" style="background: ${confColor}15; color: ${confColor}; border: 1px solid ${confColor}30;">Confidence: ${esc(data.confidence)}</span></p>`;
  }
  // Fall back to content if headline/summary are missing
  if (!data.headline && !data.summary && data.content) {
    html += renderMarkdown(String(data.content));
  }
  return html;
}

function renderPmSynthesis(data: any): string {
  let html = '';
  if (data.summary) {
    html += `<div class="callout">${esc(data.summary)}</div>`;
  }
  if (Array.isArray(data.keyActions) && data.keyActions.length > 0) {
    html += `<h4>Key Actions</h4>`;
    html += bulletList(data.keyActions, 'bullet-blue');
  }
  if (Array.isArray(data.specialistHighlights) && data.specialistHighlights.length > 0) {
    html += `<h4>Specialist Highlights</h4>`;
    for (const sh of data.specialistHighlights) {
      html += `<div style="margin-bottom: 8px; padding: 8px 12px; background: #f8f8f8; border-radius: 6px;">`;
      html += `<strong>${esc(sh.agent)}</strong>`;
      html += `<p style="font-size: 13px; margin: 2px 0 0;">${esc(sh.highlight)}</p>`;
      html += `</div>`;
    }
  }
  return html;
}

function renderDataChart(data: any): string {
  let html = '';
  if (data.title) html += `<h3>${esc(data.title)}</h3>`;
  if (data.chartType) html += `<span class="badge badge-accent">${esc(data.chartType)} chart</span>`;
  if (data.svg) {
    const svgContent = String(data.svg);
    if (svgContent.trim().startsWith('<svg')) {
      html += `<div style="margin: 20px 0; text-align: center;">${svgContent}</div>`;
    }
  }
  // Data table fallback
  const chartData = Array.isArray(data.data) ? data.data : [];
  if (chartData.length > 0) {
    html += `<table><thead><tr><th>${esc(data.xAxisLabel || 'Label')}</th><th>${esc(data.yAxisLabel || 'Value')}</th></tr></thead><tbody>`;
    for (const d of chartData) {
      html += `<tr><td>${esc(d.label)}</td><td>${d.value}</td></tr>`;
    }
    html += `</tbody></table>`;
  }
  if (Array.isArray(data.findings) && data.findings.length > 0) {
    html += `<h4>Findings</h4>`;
    html += bulletList(data.findings, 'bullet-default');
  }
  if (data.content) html += renderMarkdown(String(data.content));
  return html;
}

function renderGenericResult(data: any): string {
  let html = '';

  if (data.content) {
    html += renderMarkdown(String(data.content));
  } else if (data.summary) {
    html += renderMarkdown(String(data.summary));
  } else if (data.headline) {
    html += `<h3>${esc(data.headline)}</h3>`;
    if (data.summary) html += `<p>${esc(data.summary)}</p>`;
  } else {
    // Last resort: render all string values
    for (const [key, value] of Object.entries(data)) {
      if (key.startsWith('_')) continue;
      if (typeof value === 'string' && value.trim()) {
        html += `<h4>${esc(key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase()))}</h4>`;
        html += renderMarkdown(value);
      } else if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') {
        html += `<h4>${esc(key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase()))}</h4>`;
        html += bulletList(value, 'bullet-default');
      }
    }
  }

  if (!html.trim()) {
    html = `<p style="color: #9ca3af;">No content available for this card.</p>`;
  }

  return html;
}

// ── Card Content Router ─────────────────────────────────────────────────────

function renderCardContent(cardType: string, cardData: any): string {
  if (!cardData) return `<p style="color: #9ca3af;">No data available.</p>`;

  switch (cardType) {
    case 'competitor_landscape':
      return renderCompetitorLandscape(cardData);
    case 'persona_profile':
      return renderPersonaProfile(cardData);
    case 'swot_analysis':
      return renderSwotAnalysis(cardData);
    case 'wireframe':
      return renderWireframe(cardData);
    case 'strategy_insight':
      return renderStrategyInsight(cardData);
    case 'comparison_matrix':
      return renderComparisonMatrix(cardData);
    case 'market_data':
      return renderMarketData(cardData);
    case 'business_model_canvas':
      return renderBusinessModelCanvas(cardData);
    case 'analytics_summary':
      return renderAnalyticsSummary(cardData);
    case 'journey_map':
      return renderJourneyMap(cardData);
    case 'flowchart':
      return renderFlowchart(cardData);
    case 'erd_diagram':
      return renderErdDiagram(cardData);
    case 'data_chart':
      return renderDataChart(cardData);
    case 'product_validation':
      return renderProductValidation(cardData);
    case 'agent_summary':
      return renderAgentSummary(cardData);
    case 'pm_synthesis':
      return renderPmSynthesis(cardData);
    case 'generic_result':
    default:
      return renderGenericResult(cardData);
  }
}

// ── Public API ──────────────────────────────────────────────────────────────

export class CardExportService {
  /**
   * Generates a complete HTML document for a single card, ready for PDF rendering.
   *
   * @param cardType - The card type identifier (e.g., 'competitor_landscape', 'swot_analysis')
   * @param cardData - The card's data payload as produced by the AI pipeline
   * @param options  - Optional metadata: agent name/role, creation date, custom title
   * @returns A complete HTML document string
   */
  static cardToHTML(
    cardType: string,
    cardData: any,
    options?: CardExportOptions,
  ): string {
    const title = options?.title || cardTypeDisplayName(cardType);
    const date = formatDate(options?.createdAt);
    const cardContent = renderCardContent(cardType, cardData);

    const attribution = options?.agentName
      ? `<div class="card-attribution">Generated by <span>${esc(options.agentName)}</span>${options.agentRole ? ` (${esc(options.agentRole)})` : ''} &middot; ${esc(date)}</div>`
      : `<div class="card-attribution">${esc(date)}</div>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} - Emotix</title>
  <style>${SHARED_CSS}</style>
</head>
<body>
  <div class="header">
    <div class="header-brand">Emotix</div>
    <div class="header-meta">${esc(date)}</div>
  </div>
  <h1 class="card-title">${esc(title)}</h1>
  ${attribution}
  ${cardContent}
</body>
</html>`;
  }

  /**
   * Generates a combined HTML document for an entire session's cards,
   * with cover page, table of contents, and page breaks for print/PDF.
   *
   * @param cards        - Array of card objects with type, data, and agent metadata
   * @param sessionTitle - The session/project title for the cover page
   * @returns A complete HTML document string
   */
  static sessionToHTML(
    cards: SessionCard[],
    sessionTitle: string,
  ): string {
    const date = formatDate();
    const cardCount = cards.length;

    // Cover page
    const coverPage = `
      <div class="cover-page">
        <div class="cover-brand">Emotix</div>
        <div class="cover-title">${esc(sessionTitle)}</div>
        <div class="cover-subtitle">${cardCount} deliverable${cardCount !== 1 ? 's' : ''} generated</div>
        <div class="cover-meta">${esc(date)}</div>
      </div>
    `;

    // Table of contents (on same page as cover — no page break)
    let toc = `<div style="margin-top: 48px;"><h2>Table of Contents</h2>\n<div class="toc">`;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const displayName = getCardDisplayName(card.cardType, card.cardData);
      toc += `<a href="#card-${i}" class="toc-item">`;
      toc += `<span class="toc-number">${i + 1}.</span>`;
      toc += `<span class="toc-title">${esc(displayName)}</span>`;
      toc += `<span class="toc-agent">${esc(card.agentName)}</span>`;
      toc += `</a>`;
    }
    toc += `</div></div>`;

    // Card sections
    let cardSections = '';
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const displayName = getCardDisplayName(card.cardType, card.cardData);
      const cardDate = formatDate(card.createdAt);
      const content = renderCardContent(card.cardType, card.cardData);

      cardSections += `
        <div class="page-break" id="card-${i}">
          <h2>${esc(displayName)}</h2>
          <div class="card-attribution">
            Generated by <span>${esc(card.agentName)}</span>${card.agentRole ? ` (${esc(card.agentRole)})` : ''} &middot; ${esc(cardDate)}
          </div>
          ${content}
        </div>
      `;

      // Add divider between cards (not after the last one)
      if (i < cards.length - 1) {
        cardSections += `<hr class="divider">`;
      }
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(sessionTitle)} - Emotix Report</title>
  <style>${SHARED_CSS}</style>
</head>
<body>
  ${coverPage}
  ${toc}
  ${cardSections}
</body>
</html>`;
  }
}
