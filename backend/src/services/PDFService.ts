import { chromium } from 'playwright';
import { logger } from '../config/logger';

/**
 * 📄 PDF Export Service
 * Professional HTML to PDF conversion using Playwright
 * 
 * Features:
 * - Portrait & Landscape orientation
 * - Responsive page fitting
 * - High-quality rendering
 * - Modern CSS support (Flexbox, Grid, SVG)
 */

export type PDFOrientation = 'portrait' | 'landscape';

export interface PDFGenerationOptions {
  orientation?: PDFOrientation;
  format?: 'A4' | 'A3' | 'Letter';
  scale?: number; // 0.1 to 2 (default: 1)
  printBackground?: boolean;
  margin?: {
    top?: string;
    right?: string;
    bottom?: string;
    left?: string;
  };
}

export class PDFService {
  /**
   * 🎨 Generate PDF from HTML content
   */
  static async generatePDF(
    htmlContent: string,
    options: PDFGenerationOptions = {}
  ): Promise<Buffer> {
    const {
      orientation = 'portrait',
      format = 'A4',
      scale = 0.85, // ✅ Default scale to fit wide content
      printBackground = true,
      margin = {
        top: '20mm',
        right: '15mm',
        bottom: '20mm',
        left: '15mm',
      },
    } = options;

    logger.info('📄 Starting PDF generation', {
      orientation,
      format,
      scale,
      contentLength: htmlContent.length,
    });

    let browser;
    try {
      // 🚀 Launch headless Chromium
      browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu',
        ],
      });

      const context = await browser.newContext({
        viewport: null, // ✅ Use default viewport for PDF
      });

      const page = await context.newPage();

      // ✅ Set HTML content with proper wait
      await page.setContent(htmlContent, {
        waitUntil: 'networkidle',
        timeout: 30000, // 30 seconds timeout
      });

      // ✅ Calculate optimal scale for SVG elements
      const svgScaleScript = `
        const INCH_TO_PX = 96;
        const pageWidthPx = ${orientation === 'landscape' ? '(11.69 * INCH_TO_PX)' : '(8.27 * INCH_TO_PX)'};
        const horizontalMarginPx = 40; // ≈ 10mm per side
        const availableWidth = pageWidthPx - horizontalMarginPx;

        const svgs = document.querySelectorAll('svg');
        svgs.forEach(svg => {
          const style = window.getComputedStyle(svg);
          const viewBoxAttr = svg.getAttribute('viewBox');

          let bboxWidth = 0;
          let bboxHeight = 0;

          try {
            const bbox = svg.getBBox();
            bboxWidth = bbox.width;
            bboxHeight = bbox.height;
          } catch (err) {
            const rect = svg.getBoundingClientRect();
            bboxWidth = rect.width;
            bboxHeight = rect.height;
          }

          const attrWidth = parseFloat(svg.getAttribute('width') || '0');
          const attrHeight = parseFloat(svg.getAttribute('height') || '0');

          let originalWidth = attrWidth > 0 ? attrWidth : (bboxWidth > 0 ? bboxWidth : parseFloat(style.width) || 600);
          let originalHeight = attrHeight > 0 ? attrHeight : (bboxHeight > 0 ? bboxHeight : parseFloat(style.height) || 400);

          if (viewBoxAttr) {
            const [, , vbWidth, vbHeight] = viewBoxAttr.split(/\s+/).map(Number);
            if (vbWidth) originalWidth = vbWidth;
            if (vbHeight) originalHeight = vbHeight;
          } else if (originalWidth > 0 && originalHeight > 0) {
            svg.setAttribute('viewBox', '0 0 ' + originalWidth + ' ' + originalHeight);
          }

          if (originalWidth === 0 || originalHeight === 0) {
            originalWidth = availableWidth;
            originalHeight = availableWidth * 0.6;
          }

          const scaleRatio = availableWidth / originalWidth;
          const scaledHeight = originalHeight * scaleRatio;

          svg.removeAttribute('width');
          svg.removeAttribute('height');
          svg.style.width = availableWidth + 'px';
          svg.style.height = scaledHeight + 'px';
          svg.style.maxWidth = '100%';
          svg.style.display = 'block';
          svg.style.margin = '0 auto';
          svg.style.transform = 'none';

          const wrapper = document.createElement('div');
          wrapper.style.width = availableWidth + 'px';
          wrapper.style.maxWidth = '100%';
          wrapper.style.margin = '0 auto 24px auto';
          wrapper.style.display = 'flex';
          wrapper.style.justifyContent = 'center';

          if (svg.parentNode) {
            svg.parentNode.insertBefore(wrapper, svg);
            wrapper.appendChild(svg);
          }
        });
      `;
      
      await page.evaluate(svgScaleScript);

      // ✅ Add PDF-specific CSS for better fitting
      await page.addStyleTag({
        content: this.getPDFStylesheet(orientation),
      });

      // 🎨 Generate PDF with options
      const pdfBuffer = await page.pdf({
        format,
        landscape: orientation === 'landscape',
        printBackground,
        margin,
        scale,
        preferCSSPageSize: false, // ✅ Use format parameter instead of @page CSS
        displayHeaderFooter: false,
      });

      logger.info('✅ PDF generated successfully', {
        bufferSize: pdfBuffer.length,
        orientation,
        format,
      });

      await browser.close();
      return pdfBuffer;
    } catch (error) {
      logger.error('❌ PDF generation failed', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (browser) {
        await browser.close();
      }

      throw new Error(`PDF generation failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 📐 Get PDF-specific CSS for better content fitting
   */
  private static getPDFStylesheet(_orientation: PDFOrientation): string {
    return `
      @media print {
        /* ✅ Remove all margins and padding */
        * {
          box-sizing: border-box !important;
        }
        
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          overflow-x: hidden !important;
          width: 100% !important;
        }
        
        /* ✅ Remove ALL extra whitespace */
        .report-container {
          max-width: 100% !important;
          margin: 0 !important;
          padding: 12px !important;
        }
        
        /* ✅ Prevent wide content from being cut off */
        table, pre, code, .stats-grid, .insights-grid {
          max-width: 100% !important;
          overflow-wrap: break-word !important;
          word-wrap: break-word !important;
        }
        
        /* ✅ SVG will be scaled by JavaScript, just ensure proper display */
        svg {
          display: block !important;
          margin: 0 auto !important;
        }
        
        /* ✅ Prevent page breaks inside important content */
        .section, .finding-item, .interview-container, .insight-card {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        
        /* ✅ Force page breaks after major sections */
        .section {
          page-break-after: auto !important;
        }
        
        /* ✅ Hide interactive elements */
        button, .transcript-toggle {
          display: none !important;
        }
        
        /* ✅ Show collapsed content in PDF */
        .transcript-content {
          max-height: none !important;
          overflow: visible !important;
          display: block !important;
        }
        
        /* ✅ Optimize text for print */
        body, p, div, span {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        
        /* ✅ Remove extra padding from sections */
        .section {
          margin-bottom: 24px !important;
        }
      }
    `;
  }

  /**
   * 🎯 Generate PDF from Deliverable HTML
   * Wrapper method for easier integration with deliverables
   */
  static async generateDeliverablePDF(
    htmlContent: string,
    orientation: PDFOrientation = 'portrait'
  ): Promise<Buffer> {
    return this.generatePDF(htmlContent, {
      orientation,
      format: 'A4',
      scale: 1.0,
      printBackground: true,
      margin: {
        top: '5mm',
        right: '5mm',
        bottom: '5mm',
        left: '5mm',
      },
    });
  }

  /**
   * 🎯 Generate PDF from Report Package HTML
   * Optimized for professional reports with artifacts
   */
  static async generateReportPDF(
    htmlContent: string,
    orientation: PDFOrientation = 'portrait'
  ): Promise<Buffer> {
    logger.info('📄 Starting Report PDF generation', { orientation });

    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu',
          '--font-render-hinting=medium',
          '--disable-font-subpixel-positioning',
        ],
      });

      const context = await browser.newContext({
        viewport: { width: 1200, height: 800 },
        deviceScaleFactor: 2, // Higher resolution for better text
      });

      const page = await context.newPage();

      // Set content with longer timeout for complex reports
      await page.setContent(htmlContent, {
        waitUntil: 'networkidle',
        timeout: 60000,
      });

      // Wait for rendering
      await page.waitForTimeout(1000);

      // Fix text rendering and prepare SVGs for PDF
      await page.evaluate(() => {
        // Ensure all text has proper letter-spacing
        const textElements = document.querySelectorAll('*');
        textElements.forEach(el => {
          const element = el as HTMLElement;
          element.style.letterSpacing = '0';
          element.style.wordSpacing = 'normal';
        });

        // Prepare SVGs for PDF rendering
        const svgs = document.querySelectorAll('svg');
        svgs.forEach(svg => {
          // Set viewBox if not present
          const viewBox = svg.getAttribute('viewBox');
          const width = svg.getAttribute('width');
          const height = svg.getAttribute('height');
          
          if (!viewBox && width && height) {
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
          }
          
          // Set preserveAspectRatio for proper scaling
          svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          
          // Ensure SVG is visible
          svg.style.width = '100%';
          svg.style.height = 'auto';
          svg.style.maxWidth = '100%';
          svg.style.display = 'block';
          svg.style.overflow = 'visible';
          
          // Force re-render by triggering layout
          svg.getBoundingClientRect();
        });
      });

      // Generate PDF
      const pdfBuffer = await page.pdf({
        format: 'A4',
        landscape: orientation === 'landscape',
        printBackground: true,
        margin: {
          top: '15mm',
          right: '12mm',
          bottom: '15mm',
          left: '12mm',
        },
        scale: orientation === 'landscape' ? 0.85 : 0.9,
        preferCSSPageSize: false,
        displayHeaderFooter: false,
      });

      logger.info('✅ Report PDF generated successfully', {
        bufferSize: pdfBuffer.length,
        orientation,
      });

      await browser.close();
      return pdfBuffer;
    } catch (error) {
      logger.error('❌ Report PDF generation failed', {
        error: error instanceof Error ? error.message : String(error),
      });

      if (browser) {
        await browser.close();
      }

      throw error;
    }
  }
}

