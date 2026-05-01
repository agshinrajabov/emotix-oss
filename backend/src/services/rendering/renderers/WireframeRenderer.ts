/**
 * WireframeRenderer - Renders wireframes and UI designs
 * 
 * Handles:
 * - wireframe
 * - ui_design
 * - mockup
 * - prototype
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, WireframeData } from '../types';
import { escapeHtml } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class WireframeRenderer extends BaseRenderer<WireframeData> {
  readonly name = 'WireframeRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'wireframe',
    'ui_design',
    'mockup',
    'prototype',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'svg', 'markdown', 'json'];

  async render(data: WireframeData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      svg: data.svg || this.renderPlaceholderSVG(data),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Wireframe data is required';
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: WireframeData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    const hasMultipleScreens = data.screens && data.screens.length > 0;
    
    return `
      ${styleBlock}
      <div class="wireframe-report ${hasMultipleScreens ? 'multi-screen' : ''}">
        ${this.renderHeader(data)}
        ${hasMultipleScreens ? this.renderMultiScreenPreview(data) : this.renderPreview(data)}
        ${!hasMultipleScreens ? this.renderComponents(data) : ''}
        ${!hasMultipleScreens ? this.renderAnnotations(data) : ''}
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .wireframe-report {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 1000px;
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: ${COLORS.neutral[0]};
        }

        .wireframe-header {
          margin-bottom: ${SPACING[8]};
          padding-bottom: ${SPACING[6]};
          border-bottom: 2px solid ${COLORS.neutral[200]};
        }

        .wireframe-header .badge {
          display: inline-block;
          background: ${COLORS.neutral[100]};
          color: ${COLORS.neutral[700]};
          padding: ${SPACING[1]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: ${SPACING[4]};
        }

        .wireframe-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${TEXT.primary};
          margin: 0 0 ${SPACING[2]} 0;
        }

        .wireframe-header .description {
          font-size: ${TYPOGRAPHY.fontSize.md};
          color: ${TEXT.secondary};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .wireframe-preview {
          background: ${COLORS.neutral[50]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          padding: ${SPACING[6]};
          margin-bottom: ${SPACING[8]};
          text-align: center;
        }

        .wireframe-preview svg {
          max-width: 100%;
          height: auto;
          border-radius: ${BORDERS.radius.lg};
          box-shadow: ${SHADOWS.lg};
          background: white;
        }

        .wireframe-preview img {
          max-width: 100%;
          height: auto;
          border-radius: ${BORDERS.radius.lg};
          box-shadow: ${SHADOWS.lg};
        }

        /* Multi-screen Export Layout */
        .screens-grid {
          display: grid;
          gap: ${SPACING[8]};
          margin-bottom: ${SPACING[8]};
        }

        .wireframe-report.multi-screen.device-mobile .screens-grid {
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        }

        .wireframe-report.multi-screen.device-desktop .screens-grid {
          grid-template-columns: 1fr;
        }

        .screen-item {
          display: flex;
          flex-direction: column;
          gap: ${SPACING[4]};
          background: ${COLORS.neutral[50]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          padding: ${SPACING[6]};
          break-inside: avoid;
        }

        .screen-item h3 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin: 0;
          color: ${TEXT.primary};
          text-align: left;
        }

        .screen-content {
          display: flex;
          justify-content: center;
          align-items: center;
          background: white;
          border-radius: ${BORDERS.radius.lg};
          padding: ${SPACING[4]};
          box-shadow: ${SHADOWS.sm};
        }

        .screen-meta {
          text-align: left;
        }

        .screen-notes {
          margin-top: ${SPACING[4]};
          padding-top: ${SPACING[4]};
          border-top: 1px solid ${COLORS.neutral[200]};
        }

        .screen-notes h4 {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          text-transform: uppercase;
          color: ${COLORS.primary[600]};
          margin: 0 0 ${SPACING[2]} 0;
        }

        .screen-notes ul {
          margin: 0;
          padding-left: ${SPACING[5]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
        }

        @media print {
          .wireframe-report { padding: 0; }
          .screen-item { border: 1px solid #eee; }
        }
      </style>
    `;
  }

  private renderHeader(data: WireframeData): string {
    const deviceType = data.deviceType || 'mobile';
    return `
      <header class="wireframe-header">
        <span class="badge">${deviceType} UI Design</span>
        <h1>${escapeHtml(data.pageName || data.title || 'Wireframe Design')}</h1>
        ${data.description ? `<p class="description">${escapeHtml(data.description)}</p>` : ''}
      </header>
    `;
  }

  private renderPreview(data: WireframeData): string {
    if (!data.svg) return '';
    
    return `
      <div class="wireframe-preview">
        ${data.svg}
      </div>
    `;
  }

  private renderMultiScreenPreview(data: WireframeData): string {
    if (!data.screens || data.screens.length === 0) return '';
    const deviceType = data.deviceType || 'mobile';
    
    return `
      <div class="screens-grid-container wireframe-report multi-screen device-${deviceType}">
        <div class="screens-grid">
          ${data.screens.map(screen => `
            <div class="screen-item">
              <h3>${escapeHtml(screen.title)}</h3>
              <div class="screen-content">
                ${screen.svg}
              </div>
              ${screen.annotations && screen.annotations.length > 0 ? `
                <div class="screen-notes">
                  <h4>Design Notes</h4>
                  <ul>
                    ${screen.annotations.map(note => `<li>${escapeHtml(note)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
              ${screen.components && screen.components.length > 0 ? `
                <div class="screen-meta">
                   <p style="font-size: 11px; color: #999; margin-top: 10px;">
                     Components: ${screen.components.map(c => c.name).join(', ')}
                   </p>
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  private renderComponents(data: WireframeData): string {
    if (!data.components || data.components.length === 0) return '';
    
    return `
      <section class="components-section">
        <h2>Components</h2>
        <div class="components-grid">
          ${data.components.map(comp => `
            <div class="component-card">
              <span class="type-badge">${escapeHtml(comp.type)}</span>
              <h3>${escapeHtml(comp.name)}</h3>
              ${comp.description ? `<p>${escapeHtml(comp.description)}</p>` : ''}
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  private renderAnnotations(data: WireframeData): string {
    if (!data.annotations || data.annotations.length === 0) return '';
    
    return `
      <section class="annotations-section">
        <h2>Design Notes</h2>
        <ul class="annotations-list">
          ${data.annotations.map((note, i) => `
            <li>
              <span class="annotation-number">${i + 1}</span>
              <span>${escapeHtml(note)}</span>
            </li>
          `).join('')}
        </ul>
      </section>
    `;
  }

  // ===========================================================================
  // SVG PLACEHOLDER
  // ===========================================================================

  private renderPlaceholderSVG(data: WireframeData): string {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
        <rect width="400" height="300" fill="${COLORS.neutral[100]}" rx="8"/>
        <rect x="20" y="20" width="360" height="40" fill="${COLORS.neutral[200]}" rx="4"/>
        <rect x="20" y="80" width="160" height="200" fill="${COLORS.neutral[200]}" rx="4"/>
        <rect x="200" y="80" width="180" height="95" fill="${COLORS.neutral[200]}" rx="4"/>
        <rect x="200" y="185" width="180" height="95" fill="${COLORS.neutral[200]}" rx="4"/>
        <text x="200" y="155" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="${TEXT.tertiary}">
          ${escapeHtml(data.title || 'Wireframe')}
        </text>
      </svg>
    `;
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: WireframeData): string {
    const sections: string[] = [];

    sections.push(`# ${data.pageName || data.title || 'Wireframe Design'}`);
    
    if (data.description) {
      sections.push(data.description);
    }

    if (data.screens && data.screens.length > 0) {
      data.screens.forEach((screen, i) => {
        sections.push(`## Screen ${i + 1}: ${screen.title}`);
        sections.push('> SVG content embedded in original deliverable');
        
        if (screen.annotations && screen.annotations.length > 0) {
          sections.push('### Design Notes');
          sections.push(screen.annotations.map((note, idx) => `${idx + 1}. ${note}`).join('\n'));
        }
        
        if (screen.components && screen.components.length > 0) {
          sections.push('### Components');
          sections.push(screen.components.map(c => `- **${c.name}** (${c.type}): ${c.description || ''}`).join('\n'));
        }
      });
    } else {
      if (data.components && data.components.length > 0) {
        sections.push('## Components\n');
        sections.push(data.components.map(c => 
          `### ${c.name}\n**Type:** ${c.type}\n${c.description || ''}`
        ).join('\n\n'));
      }

      if (data.annotations && data.annotations.length > 0) {
        sections.push('## Design Notes\n');
        sections.push(data.annotations.map((note, i) => `${i + 1}. ${note}`).join('\n'));
      }
    }

    return sections.join('\n\n');
  }
}
