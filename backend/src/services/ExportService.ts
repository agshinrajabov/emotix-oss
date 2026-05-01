import { logger } from '../config/logger';
import { Deliverable } from '../models/Deliverable';

/**
 * 📦 EXPORT SERVICE
 * 
 * Handles conversion of deliverables to various download formats:
 * - PDF: Using html-pdf or puppeteer (SVG/HTML → PDF)
 * - PPTX: PowerPoint format for presentations
 * - ZIP: Bundle multiple files (code components, etc.)
 */

export interface ExportResult {
  success: boolean;
  buffer?: Buffer;
  filename: string;
  mimeType: string;
  error?: string;
}

export class ExportService {
  /**
   * 🎯 Export deliverable to requested format
   */
  static async export(
    deliverable: Deliverable,
    format: string
  ): Promise<ExportResult> {
    const baseFilename = this.sanitizeFilename(deliverable.title);

    try {
      switch (format.toLowerCase()) {
        case 'pdf':
          return await this.exportToPDF(deliverable, baseFilename);
        
        case 'pptx':
          return await this.exportToPPTX(deliverable, baseFilename);
        
        case 'zip':
          return await this.exportToZIP(deliverable, baseFilename);
        
        case 'svg':
          return this.exportToSVG(deliverable, baseFilename);
        
        case 'html':
          return this.exportToHTML(deliverable, baseFilename);
        
        case 'json':
          return this.exportToJSON(deliverable, baseFilename);
        
        case 'markdown':
        case 'md':
          return this.exportToMarkdown(deliverable, baseFilename);
        
        default:
          return {
            success: false,
            filename: '',
            mimeType: '',
            error: `Unsupported format: ${format}`,
          };
      }
    } catch (error) {
      logger.error('Export failed', {
        deliverableId: deliverable.id,
        format,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return {
        success: false,
        filename: baseFilename,
        mimeType: 'application/octet-stream',
        error: error instanceof Error ? error.message : 'Export failed',
      };
    }
  }

  /**
   * 📄 Export to PDF
   */
  private static async exportToPDF(
    deliverable: Deliverable,
    baseFilename: string
  ): Promise<ExportResult> {
    const formats = deliverable.content?.formats || {};
    
    // Get HTML or SVG content
    let htmlContent = formats.html || '';
    
    if (!htmlContent && formats.svg) {
      // Wrap SVG in HTML
      htmlContent = this.wrapSVGInPrintableHTML(formats.svg, deliverable.title);
    }
    
    if (!htmlContent && formats.markdown) {
      // Convert markdown to simple HTML
      htmlContent = this.markdownToHTML(formats.markdown, deliverable.title);
    }

    if (!htmlContent) {
      return {
        success: false,
        filename: `${baseFilename}.pdf`,
        mimeType: 'application/pdf',
        error: 'No content available for PDF export',
      };
    }

    // For now, return HTML with print-optimized styles
    // In production, you'd use puppeteer or html-pdf here
    const printableHTML = this.makePrintable(htmlContent, deliverable.title);
    
    return {
      success: true,
      buffer: Buffer.from(printableHTML, 'utf-8'),
      filename: `${baseFilename}.html`, // Fallback to HTML until PDF library is added
      mimeType: 'text/html',
    };
  }

  /**
   * 📊 Export to PPTX (PowerPoint)
   */
  private static async exportToPPTX(
    deliverable: Deliverable,
    baseFilename: string
  ): Promise<ExportResult> {
    const formats = deliverable.content?.formats || {};
    
    // Check if we have slides data
    if (formats.slides?.slides) {
      // In production, use pptxgenjs library
      // For now, return the HTML presentation
      if (formats.html) {
        return {
          success: true,
          buffer: Buffer.from(formats.html, 'utf-8'),
          filename: `${baseFilename}.html`,
          mimeType: 'text/html',
        };
      }
    }

    return {
      success: false,
      filename: `${baseFilename}.pptx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      error: 'PPTX export not available for this deliverable type',
    };
  }

  /**
   * 📦 Export to ZIP (for code components, multi-file deliverables)
   */
  private static async exportToZIP(
    deliverable: Deliverable,
    baseFilename: string
  ): Promise<ExportResult> {
    const formats = deliverable.content?.formats || {};
    
    // Check if we have code files
    if (formats.code?.files) {
      // Create a simple JSON bundle of files (in production, use archiver/jszip)
      const bundle = {
        componentName: formats.code.entryPoint || 'component',
        files: formats.code.files,
        instructions: 'Extract these files to your project directory.',
      };

      return {
        success: true,
        buffer: Buffer.from(JSON.stringify(bundle, null, 2), 'utf-8'),
        filename: `${baseFilename}-code.json`,
        mimeType: 'application/json',
      };
    }

    // Bundle all available formats
    const bundle: Record<string, any> = {
      title: deliverable.title,
      type: deliverable.type,
      exportedAt: new Date().toISOString(),
      files: {},
    };

    if (formats.html) bundle.files['index.html'] = formats.html;
    if (formats.svg) bundle.files['graphic.svg'] = formats.svg;
    if (formats.markdown) bundle.files['content.md'] = formats.markdown;
    if (formats.json) bundle.files['data.json'] = formats.json;

    return {
      success: true,
      buffer: Buffer.from(JSON.stringify(bundle, null, 2), 'utf-8'),
      filename: `${baseFilename}-bundle.json`,
      mimeType: 'application/json',
    };
  }

  /**
   * 🖼️ Export to SVG
   */
  private static exportToSVG(
    deliverable: Deliverable,
    baseFilename: string
  ): ExportResult {
    const svg = deliverable.content?.formats?.svg;
    
    if (!svg) {
      return {
        success: false,
        filename: `${baseFilename}.svg`,
        mimeType: 'image/svg+xml',
        error: 'No SVG content available',
      };
    }

    return {
      success: true,
      buffer: Buffer.from(svg, 'utf-8'),
      filename: `${baseFilename}.svg`,
      mimeType: 'image/svg+xml',
    };
  }

  /**
   * 🌐 Export to HTML
   */
  private static exportToHTML(
    deliverable: Deliverable,
    baseFilename: string
  ): ExportResult {
    const formats = deliverable.content?.formats || {};
    let html = formats.html || '';

    if (!html && formats.svg) {
      html = this.wrapSVGInPrintableHTML(formats.svg, deliverable.title);
    }

    if (!html && formats.markdown) {
      html = this.markdownToHTML(formats.markdown, deliverable.title);
    }

    if (!html) {
      return {
        success: false,
        filename: `${baseFilename}.html`,
        mimeType: 'text/html',
        error: 'No HTML content available',
      };
    }

    return {
      success: true,
      buffer: Buffer.from(html, 'utf-8'),
      filename: `${baseFilename}.html`,
      mimeType: 'text/html',
    };
  }

  /**
   * 📝 Export to JSON
   */
  private static exportToJSON(
    deliverable: Deliverable,
    baseFilename: string
  ): ExportResult {
    const data = deliverable.content?.data || deliverable.content?.formats?.json;
    
    return {
      success: true,
      buffer: Buffer.from(JSON.stringify(data, null, 2), 'utf-8'),
      filename: `${baseFilename}.json`,
      mimeType: 'application/json',
    };
  }

  /**
   * 📄 Export to Markdown
   */
  private static exportToMarkdown(
    deliverable: Deliverable,
    baseFilename: string
  ): ExportResult {
    const markdown = deliverable.content?.formats?.markdown;
    
    if (!markdown) {
      return {
        success: false,
        filename: `${baseFilename}.md`,
        mimeType: 'text/markdown',
        error: 'No markdown content available',
      };
    }

    return {
      success: true,
      buffer: Buffer.from(markdown, 'utf-8'),
      filename: `${baseFilename}.md`,
      mimeType: 'text/markdown',
    };
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  /**
   * 🧹 Sanitize filename
   */
  private static sanitizeFilename(name: string): string {
    return name
      .replace(/[^a-z0-9-_]/gi, '_')
      .replace(/_+/g, '_')
      .substring(0, 50);
  }

  /**
   * 🖼️ Wrap SVG in printable HTML
   */
  private static wrapSVGInPrintableHTML(svg: string, title: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { 
      margin: 0; 
      padding: 20px; 
      display: flex; 
      justify-content: center; 
      background: #fff;
    }
    svg { max-width: 100%; height: auto; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  ${svg}
</body>
</html>`;
  }

  /**
   * 📝 Convert markdown to simple HTML
   */
  private static markdownToHTML(markdown: string, title: string): string {
    // Simple markdown conversion (in production, use marked/showdown)
    let html = markdown
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/\*\*(.*)\*\*/gim, '<strong>$1</strong>')
      .replace(/\*(.*)\*/gim, '<em>$1</em>')
      .replace(/\n/gim, '<br>');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      max-width: 800px;
      margin: 40px auto;
      padding: 20px;
      line-height: 1.6;
      color: #333;
    }
    h1, h2, h3 { color: #111; }
    @media print {
      body { margin: 0; padding: 20px; }
    }
  </style>
</head>
<body>
  ${html}
</body>
</html>`;
  }

  /**
   * 🖨️ Make HTML print-ready
   */
  private static makePrintable(html: string, title: string): string {
    // If already a full HTML document, just return
    if (html.includes('<!DOCTYPE') || html.includes('<html')) {
      return html;
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    @media print {
      body { margin: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  ${html}
</body>
</html>`;
  }
}
