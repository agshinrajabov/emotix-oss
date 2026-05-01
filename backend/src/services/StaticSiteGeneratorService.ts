/**
 * StaticSiteGeneratorService
 * 
 * AI-powered static website generation service.
 * Uses Gemini to generate multi-page HTML/CSS sites.
 */

import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { logger } from '../config/logger';

interface SiteGenerationRequest {
  projectName: string;
  siteType: 'landing' | 'portfolio' | 'blog' | 'ecommerce' | 'saas' | 'affiliate';
  description: string;
  pages?: string[];          // e.g., ["home", "about", "pricing", "contact"]
  colorScheme?: string;      // e.g., "blue and white, modern"
  style?: string;            // e.g., "minimal", "corporate", "playful"
  includeAnalytics?: boolean;
  seoKeywords?: string[];
  workspaceId?: string;
}

interface GeneratedFile {
  path: string;
  content: string;
  contentType?: string;
}

interface SiteGenerationResult {
  success: boolean;
  files: GeneratedFile[];
  error?: string;
}

const SITE_GENERATION_PROMPT = `You are an expert web developer. Generate a complete, production-ready static website.

Requirements:
- Modern, responsive design using vanilla CSS (no frameworks)
- Clean, semantic HTML5
- Mobile-first approach
- SEO optimized (meta tags, headings, alt text)
- Fast loading (minimal dependencies)
- Professional and polished appearance

Output Format:
Return a JSON object with a "files" array. Each file should have:
- "path": file path (e.g., "index.html", "css/styles.css")
- "content": complete file content

Example structure:
{
  "files": [
    {"path": "index.html", "content": "<!DOCTYPE html>..."},
    {"path": "css/styles.css", "content": "/* styles */..."},
    {"path": "about.html", "content": "<!DOCTYPE html>..."}
  ]
}`;

export class StaticSiteGeneratorService {
  private aiService: UnifiedAIService;

  constructor() {
    this.aiService = new UnifiedAIService();
  }

  /**
   * Generate a complete static website
   */
  async generateSite(request: SiteGenerationRequest): Promise<SiteGenerationResult> {
    const startTime = Date.now();
    
    try {
      logger.info('🎨 Starting site generation', {
        projectName: request.projectName,
        siteType: request.siteType,
        pageCount: request.pages?.length || 1,
      });

      const pages = request.pages || this.getDefaultPages(request.siteType);
      
      const prompt = this.buildPrompt(request, pages);

      // Use Gemini for cost-effective generation
      const response = await UnifiedAIService.complete({
        taskTitle: `Generate ${request.siteType} website`,
        taskDescription: request.description,
        workspaceId: request.workspaceId,
        systemPrompt: SITE_GENERATION_PROMPT,
        userPrompt: prompt,
        temperature: 0.7,
        maxTokens: 32000, // Large output for multiple files
      });

      // Parse the response
      const files = this.parseGeneratedFiles(response.content);

      if (!files || files.length === 0) {
        throw new Error('No files generated');
      }

      // Add analytics if requested
      if (request.includeAnalytics) {
        this.injectAnalytics(files);
      }

      const duration = Date.now() - startTime;
      logger.info('✅ Site generation complete', {
        projectName: request.projectName,
        fileCount: files.length,
        durationMs: duration,
      });

      return {
        success: true,
        files,
      };

    } catch (error) {
      logger.error('Failed to generate site', {
        projectName: request.projectName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return {
        success: false,
        files: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Generate a simple landing page (faster, for quick deployments)
   */
  async generateLandingPage(
    projectName: string,
    headline: string,
    description: string,
    ctaText: string = 'Learn More',
    ctaUrl: string = ''
  ): Promise<SiteGenerationResult> {
    try {
      const html = this.createMinimalLandingPage(projectName, headline, description, ctaText, ctaUrl);
      
      return {
        success: true,
        files: [
          { path: 'index.html', content: html },
        ],
      };
    } catch (error) {
      return {
        success: false,
        files: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Build the AI prompt for site generation
   */
  private buildPrompt(request: SiteGenerationRequest, pages: string[]): string {
    return `Generate a ${request.siteType} website for "${request.projectName}".

Description: ${request.description}

Pages to generate: ${pages.join(', ')}

Style preferences:
- Color scheme: ${request.colorScheme || 'Modern, professional colors'}
- Style: ${request.style || 'Clean and minimal'}

SEO keywords: ${request.seoKeywords?.join(', ') || 'Not specified'}

Important:
1. Create all HTML pages and a shared CSS file
2. Include proper navigation between pages
3. Make it fully responsive
4. Add proper meta tags for SEO
5. Use modern CSS (flexbox, grid)
6. Include a footer with copyright

Return ONLY the JSON object with files array. No explanation or markdown.`;
  }

  /**
   * Get default pages based on site type
   */
  private getDefaultPages(siteType: string): string[] {
    const pageMap: Record<string, string[]> = {
      landing: ['index'],
      portfolio: ['index', 'projects', 'about', 'contact'],
      blog: ['index', 'about', 'contact'],
      ecommerce: ['index', 'products', 'about', 'contact'],
      saas: ['index', 'features', 'pricing', 'about', 'contact'],
      affiliate: ['index', 'reviews', 'compare', 'about'],
    };
    return pageMap[siteType] || ['index'];
  }

  /**
   * Parse AI response to extract files
   */
  private parseGeneratedFiles(content: string): GeneratedFile[] {
    try {
      // Try to find JSON in the response
      const jsonMatch = content.match(/\{[\s\S]*"files"[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.files || [];
    } catch (error) {
      logger.error('Failed to parse generated files', {
        error: error instanceof Error ? error.message : 'Unknown',
        contentPreview: content.slice(0, 200),
      });
      return [];
    }
  }

  /**
   * Inject analytics script into HTML files
   */
  private injectAnalytics(files: GeneratedFile[]): void {
    const analyticsScript = `
    <!-- Analytics -->
    <script>
      (function() {
        // Basic page view tracking
        console.log('Page view:', window.location.pathname);
      })();
    </script>`;

    for (const file of files) {
      if (file.path.endsWith('.html')) {
        file.content = file.content.replace('</head>', `${analyticsScript}\n</head>`);
      }
    }
  }

  /**
   * Create a minimal landing page without AI (fast fallback)
   */
  private createMinimalLandingPage(
    projectName: string,
    headline: string,
    description: string,
    ctaText: string,
    ctaUrl: string
  ): string {
    // Escape HTML in dynamic values to prevent XSS
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="${esc(description)}">
  <title>${esc(projectName)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      text-align: center;
      padding: 20px;
    }
    .container { max-width: 600px; }
    h1 { font-size: 3rem; margin-bottom: 1rem; font-weight: 700; }
    p { font-size: 1.25rem; opacity: 0.9; margin-bottom: 2rem; line-height: 1.6; }
    .cta {
      display: inline-block;
      padding: 16px 32px;
      background: white;
      color: #667eea;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 600;
      font-size: 1.1rem;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .cta:hover { transform: translateY(-2px); box-shadow: 0 10px 30px rgba(0,0,0,0.2); }
    @media (max-width: 600px) {
      h1 { font-size: 2rem; }
      p { font-size: 1rem; }
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>${esc(headline)}</h1>
    <p>${esc(description)}</p>
    ${ctaUrl ? `<a href="${esc(ctaUrl)}" class="cta">${esc(ctaText)}</a>` : ''}
  </div>
</body>
</html>`;
  }
}

export const staticSiteGeneratorService = new StaticSiteGeneratorService();
