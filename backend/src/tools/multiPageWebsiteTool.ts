import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { DeploymentService, DeploymentFile } from '../services/DeploymentService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🌐 MULTI-PAGE WEBSITE GENERATOR TOOL
 * 
 * Creates dynamic, AI-driven multi-page websites where:
 * - AI analyzes project context and decides what pages are needed
 * - Each page is generated separately for quality
 * - Shared CSS/navigation across all pages
 * - Auto-deploys to Cloudflare Pages
 */

// ============================================================================
// INTERFACES
// ============================================================================

interface PageDefinition {
  slug: string;      // "index", "about", "pricing"
  title: string;     // "Home", "About Us", "Pricing"
  purpose: string;   // Brief description for AI
  priority: number;  // Generation order
}

interface PageStructure {
  pages: PageDefinition[];
  reasoning: string;
  suggestedStyle: 'minimalist' | 'tech' | 'premium' | 'organic' | 'maximalist';
}

interface GeneratedPage {
  path: string;      // "index.html"
  html: string;
  title: string;
}

interface WebsiteArgs {
  topic?: string;
  brandName?: string;
  brandColor?: string;
  theme?: 'light' | 'dark';
  
  // Workflow context
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
  
  // Internal
  taskId?: string;
  projectId?: string;
}

interface MultiPageResult {
  type: 'multi_page_website';
  pages: GeneratedPage[];
  pageStructure: PageStructure;
  sharedCss: string;
  deployment?: {
    success: boolean;
    url?: string;
    subdomain?: string;
    error?: string;
  };
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

/**
 * 🎯 Create Multi-Page Website (Main Entry Point)
 * 
 * Flow:
 * 1. Analyze project context → Decide pages
 * 2. Generate shared CSS/navigation
 * 3. Generate each page HTML
 * 4. Deploy all files to Cloudflare
 */
export async function executeCreateMultiPageWebsite(args: WebsiteArgs): Promise<MultiPageResult> {
  const startTime = Date.now();
  const ctx = args._workflowContext;

  // 🔧 CONTEXT ENRICHMENT: Load project context for multi-page website
  let siteContext: GenericToolContext | null = null;
  if (ctx?.taskId) {
    try {
      const { Task } = require('../models/Task');
      const { AppDataSource } = require('../config/database');
      const taskRepo = AppDataSource.getRepository(Task);
      const task = await taskRepo.findOne({
        where: { id: ctx.taskId },
        relations: ['project'],
      });
      if (task?.project) {
        siteContext = ContextBuilder.forTool('create_multi_page_website', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for multi-page website', {
          projectName: siteContext?.projectName,
          industry: siteContext?.industry,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for multi-page website', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  const topic = args.topic
    || ctx?.taskTitle
    || ctx?.taskDescription
    || ctx?.projectName
    || 'Modern Website';

  const brandName = args.brandName || ctx?.projectName || 'Brand';
  const brandColor = args.brandColor || '#2563EB';
  
  logger.info('🌐 Multi-Page Website Generation Started', {
    topic: topic.substring(0, 50),
    brandName,
    projectId: args.projectId || ctx?.projectId,
  });

  try {
    // Step 1: AI decides page structure — enrich with project context
    const pageStructure = await analyzeAndDecidePages({
      topic,
      projectName: brandName,
      projectDescription: ctx?.taskDescription,
      taskTitle: ctx?.taskTitle,
      projectContext: siteContext,
      workflowContext: ctx,
    });
    
    logger.info('📋 Page structure decided', {
      pageCount: pageStructure.pages.length,
      pages: pageStructure.pages.map(p => p.slug),
      style: pageStructure.suggestedStyle,
    });

    // Step 2: Generate shared CSS
    const sharedCss = await generateSharedCss({
      brandColor,
      theme: args.theme || 'light',
      style: pageStructure.suggestedStyle,
      brandName,
    });

    // Step 3: Generate each page
    const pages: GeneratedPage[] = [];
    const navigation = pageStructure.pages.map(p => ({
      slug: p.slug,
      title: p.title,
      href: p.slug === 'index' ? 'index.html' : `${p.slug}.html`,
    }));

    for (let i = 0; i < pageStructure.pages.length; i++) {
      const pageDef = pageStructure.pages[i];
      logger.info(`📄 Generating page: ${pageDef.slug}`, { purpose: pageDef.purpose });

      // 📊 Emit progress: Per-page generation
      if (ctx?.workspaceId && ctx?.taskId) {
        const percentage = Math.round(20 + ((i / pageStructure.pages.length) * 70));
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'generating_pages',
            message: `Generating page: ${pageDef.title} (${i + 1}/${pageStructure.pages.length})`,
            percentage,
            toolName: 'create_multi_page_website',
          },
        });
      }

      const html = await generatePageHtml({
        pageDef,
        topic,
        brandName,
        brandColor,
        navigation,
        isHomePage: pageDef.slug === 'index',
        theme: args.theme || 'light',
        workflowContext: ctx,
      });

      pages.push({
        path: pageDef.slug === 'index' ? 'index.html' : `${pageDef.slug}.html`,
        html,
        title: pageDef.title,
      });
    }

    logger.info('✅ All pages generated', { 
      pageCount: pages.length,
      totalHtmlSize: pages.reduce((acc, p) => acc + p.html.length, 0),
      duration: Date.now() - startTime,
    });

    // Step 4: Deploy
    let deployment: MultiPageResult['deployment'];
    
    if (args.projectId || ctx?.projectId) {
      const projectId = args.projectId || ctx?.projectId;
      
      const files: DeploymentFile[] = [
        // All HTML pages
        ...pages.map(p => ({ path: p.path, content: p.html })),
        // Shared CSS
        { path: 'css/styles.css', content: sharedCss },
      ];
      
      logger.info('🚀 Deploying website', { fileCount: files.length, projectId });

      // 📊 Emit progress: Starting deployment
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'deploying',
            message: `Deploying ${files.length} files to Cloudflare Pages...`,
            percentage: 92,
            toolName: 'create_multi_page_website',
          },
        });
      }

      try {
        const deploymentService = new DeploymentService();
        const result = await deploymentService.createDeployment(
          projectId!,
          null, // Auto-generate subdomain
          files
        );

        deployment = {
          success: result.success,
          url: result.deploymentUrl,
          subdomain: result.deployment?.subdomain,
          error: result.error,
        };

        logger.info('🎉 Website deployed successfully', { url: deployment.url });

        // 📊 Emit progress: Deployment complete
        if (ctx?.workspaceId && ctx?.taskId) {
          emitToWorkspace(ctx.workspaceId, 'task_progress', {
            taskId: ctx.taskId,
            progress: {
              stage: 'deployed',
              message: result.success
                ? `Website live at ${deployment.url}!`
                : 'Deployment completed with issues',
              percentage: 100,
              toolName: 'create_multi_page_website',
            },
          });
        }
      } catch (deployError) {
        logger.error('❌ Deployment failed', { error: deployError });
        deployment = {
          success: false,
          error: deployError instanceof Error ? deployError.message : 'Deployment failed',
        };
      }
    }

    return {
      type: 'multi_page_website',
      pages,
      pageStructure,
      sharedCss,
      deployment,
    };
  } catch (error) {
    logger.error('❌ Website generation failed', { error });
    throw error;
  }
}

// ============================================================================
// AI PAGE STRUCTURE ANALYZER
// ============================================================================

interface ProjectContext {
  topic: string;
  projectName: string;
  projectDescription?: string;
  taskTitle?: string;
  projectContext?: GenericToolContext | null;
  workflowContext?: { workspaceId?: string; taskId?: string };
}

async function analyzeAndDecidePages(ctx: ProjectContext): Promise<PageStructure> {
  const prompt = `You are a website strategist. Analyze this project and decide what pages the website needs.

PROJECT:
- Name: "${ctx.projectName}"
- Topic: "${ctx.topic}"
${ctx.projectDescription ? `- Description: "${ctx.projectDescription}"` : ''}
${ctx.taskTitle ? `- Task: "${ctx.taskTitle}"` : ''}
${ctx.projectContext?.industry ? `- Industry: "${ctx.projectContext.industry}"` : ''}
${ctx.projectContext?.goals?.primary ? `- Goal: "${ctx.projectContext.goals.primary}"` : ''}
${ctx.projectContext?.targetAudience?.demographics ? `- Target Audience: "${ctx.projectContext.targetAudience.demographics}"` : ''}

ANALYZE the project type and decide:
1. What pages are ESSENTIAL for this type of website?
2. What design style fits best?

RULES:
- Every website needs "index" as home page
- Maximum 6 pages (focus on essentials)
- Slug must be lowercase, no spaces
- Priority 1 = most important

Return ONLY valid JSON (no markdown):
{
  "pages": [
    { "slug": "index", "title": "Home", "purpose": "Hero section, value proposition, main CTA", "priority": 1 },
    { "slug": "features", "title": "Features", "purpose": "Detailed feature breakdown", "priority": 2 }
  ],
  "reasoning": "This is a SaaS product so it needs clear feature explanation and pricing...",
  "suggestedStyle": "tech"
}

PAGE TYPES TO CONSIDER:
- index (required) - Home/landing
- about - Company/team story
- features - Product features detail
- pricing - Pricing tiers
- contact - Contact form/info
- services - Service offerings
- portfolio - Work samples
- blog - Content hub
- faq - Frequently asked questions
- team - Team members

STYLE OPTIONS:
- minimalist (SaaS, B2B, professional)
- tech (Startup, AI, developer tools)
- premium (Luxury, high-end)
- organic (Wellness, eco, natural)
- maximalist (Creative, entertainment, gaming)`;

  try {
    const response = await UnifiedAIService.complete({
      taskTitle: 'Analyze Website Page Structure',
      taskDescription: `Decide page structure for ${ctx.topic}`,
      workspaceId: ctx.workflowContext?.workspaceId,
      taskId: ctx.workflowContext?.taskId,
      systemPrompt: 'You are a website strategist. Return only valid JSON.',
      userPrompt: prompt,
      forceModel: 'gemini-flash',
      maxTokens: 2000,
      temperature: 0.7,
    });

    // Clean and parse JSON
    let jsonStr = response.content
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim();
    
    const repairResult = JSONRepair.repairAndParse(jsonStr);
    if (!repairResult.success) {
      throw new Error('Failed to parse page structure JSON');
    }
    const parsed = repairResult.data as PageStructure;
    
    // Validate
    if (!parsed.pages || !Array.isArray(parsed.pages) || parsed.pages.length === 0) {
      throw new Error('Invalid page structure');
    }
    
    // Ensure index exists
    if (!parsed.pages.some(p => p.slug === 'index')) {
      parsed.pages.unshift({
        slug: 'index',
        title: 'Home',
        purpose: 'Main landing page with hero and value proposition',
        priority: 1,
      });
    }
    
    // Sort by priority
    parsed.pages.sort((a, b) => (a.priority || 99) - (b.priority || 99));
    
    return parsed;
  } catch (error) {
    logger.error('Page structure analysis failed, using default', { error });
    
    // Fallback structure
    return {
      pages: [
        { slug: 'index', title: 'Home', purpose: 'Hero and value proposition', priority: 1 },
        { slug: 'about', title: 'About', purpose: 'Company story', priority: 2 },
        { slug: 'contact', title: 'Contact', purpose: 'Contact information', priority: 3 },
      ],
      reasoning: 'Default structure for general website',
      suggestedStyle: 'minimalist',
    };
  }
}

// ============================================================================
// SHARED CSS GENERATOR
// ============================================================================

interface CssOptions {
  brandColor: string;
  theme: 'light' | 'dark';
  style: string;
  brandName: string;
}

async function generateSharedCss(options: CssOptions): Promise<string> {
  const { brandColor, theme, style } = options;
  
  // Generate dynamic CSS based on brand color
  const isDark = theme === 'dark';
  
  return `
/* ============================================
   ${options.brandName} - Shared Styles
   Generated by Emotix AI
   ============================================ */

:root {
  --color-primary: ${brandColor};
  --color-primary-light: ${adjustColor(brandColor, 20)};
  --color-primary-dark: ${adjustColor(brandColor, -20)};
  --color-bg: ${isDark ? '#0f172a' : '#ffffff'};
  --color-bg-alt: ${isDark ? '#1e293b' : '#f8fafc'};
  --color-text: ${isDark ? '#f1f5f9' : '#1e293b'};
  --color-text-muted: ${isDark ? '#94a3b8' : '#64748b'};
  --color-border: ${isDark ? '#334155' : '#e2e8f0'};
  --font-heading: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-body: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  --max-width: 1200px;
  --spacing-xs: 0.5rem;
  --spacing-sm: 1rem;
  --spacing-md: 2rem;
  --spacing-lg: 4rem;
  --spacing-xl: 6rem;
  --radius-sm: 0.375rem;
  --radius-md: 0.75rem;
  --radius-lg: 1rem;
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 6px rgba(0,0,0,0.1);
  --shadow-lg: 0 10px 15px rgba(0,0,0,0.1);
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

body {
  font-family: var(--font-body);
  background: var(--color-bg);
  color: var(--color-text);
  line-height: 1.6;
}

/* Typography */
h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-heading);
  font-weight: 700;
  line-height: 1.2;
  margin-bottom: var(--spacing-sm);
}

h1 { font-size: clamp(2.5rem, 5vw, 4rem); }
h2 { font-size: clamp(2rem, 4vw, 3rem); }
h3 { font-size: clamp(1.5rem, 3vw, 2rem); }

p {
  color: var(--color-text-muted);
  margin-bottom: var(--spacing-sm);
}

a {
  color: var(--color-primary);
  text-decoration: none;
  transition: color 0.2s;
}

a:hover {
  color: var(--color-primary-dark);
}

/* Container */
.container {
  width: 100%;
  max-width: var(--max-width);
  margin: 0 auto;
  padding: 0 var(--spacing-md);
}

/* Navigation */
.navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  background: ${isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)'};
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--color-border);
}

.navbar-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 70px;
  max-width: var(--max-width);
  margin: 0 auto;
  padding: 0 var(--spacing-md);
}

.navbar-logo {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-text);
}

.navbar-links {
  display: flex;
  gap: var(--spacing-md);
  list-style: none;
}

.navbar-links a {
  color: var(--color-text-muted);
  font-weight: 500;
  transition: color 0.2s;
}

.navbar-links a:hover,
.navbar-links a.active {
  color: var(--color-primary);
}

/* Buttons */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.875rem 1.75rem;
  font-size: 1rem;
  font-weight: 600;
  border-radius: var(--radius-md);
  border: none;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: var(--color-primary);
  color: white;
}

.btn-primary:hover {
  background: var(--color-primary-dark);
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.btn-secondary {
  background: var(--color-bg-alt);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.btn-secondary:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

/* Sections */
section {
  padding: var(--spacing-xl) 0;
}

.section-header {
  text-align: center;
  max-width: 700px;
  margin: 0 auto var(--spacing-lg);
}

/* Cards */
.card {
  background: var(--color-bg-alt);
  border-radius: var(--radius-lg);
  padding: var(--spacing-md);
  border: 1px solid var(--color-border);
  transition: all 0.3s;
}

.card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
  border-color: var(--color-primary);
}

/* Grid */
.grid {
  display: grid;
  gap: var(--spacing-md);
}

.grid-2 { grid-template-columns: repeat(2, 1fr); }
.grid-3 { grid-template-columns: repeat(3, 1fr); }
.grid-4 { grid-template-columns: repeat(4, 1fr); }

@media (max-width: 768px) {
  .grid-2, .grid-3, .grid-4 {
    grid-template-columns: 1fr;
  }
  
  .navbar-links {
    display: none;
  }
}

/* Footer */
.footer {
  background: var(--color-bg-alt);
  padding: var(--spacing-lg) 0;
  margin-top: var(--spacing-xl);
  border-top: 1px solid var(--color-border);
}

.footer-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--spacing-md);
}

/* Hero */
.hero {
  min-height: 100vh;
  display: flex;
  align-items: center;
  padding-top: 70px;
  background: linear-gradient(135deg, var(--color-bg) 0%, var(--color-bg-alt) 100%);
}

/* Utilities */
.text-center { text-align: center; }
.text-primary { color: var(--color-primary); }
.mt-sm { margin-top: var(--spacing-sm); }
.mt-md { margin-top: var(--spacing-md); }
.mb-md { margin-bottom: var(--spacing-md); }
`;
}

// ============================================================================
// PAGE HTML GENERATOR
// ============================================================================

interface PageGenerationOptions {
  pageDef: PageDefinition;
  topic: string;
  brandName: string;
  brandColor: string;
  navigation: { slug: string; title: string; href: string }[];
  isHomePage: boolean;
  theme: 'light' | 'dark';
  workflowContext?: { workspaceId?: string; taskId?: string };
}

async function generatePageHtml(options: PageGenerationOptions): Promise<string> {
  const { pageDef, topic, brandName, navigation, isHomePage, theme } = options;
  
  const navHtml = navigation.map(nav => 
    `<li><a href="${nav.href}" ${nav.slug === pageDef.slug ? 'class="active"' : ''}>${nav.title}</a></li>`
  ).join('\n          ');

  const prompt = `Create a complete HTML page for: "${pageDef.title}" page

WEBSITE: "${brandName}" - ${topic}
PAGE PURPOSE: ${pageDef.purpose}
THEME: ${theme}
${isHomePage ? 'This is the HOME PAGE - include a compelling hero section!' : ''}

CRITICAL REQUIREMENTS:
1. Return ONLY the <main> content section - NO doctype, html, head, body tags
2. Use semantic HTML5
3. Use classes from the shared CSS (already linked)
4. Create compelling, realistic content for this page
5. Include relevant sections based on page purpose
6. Images: use "https://images.unsplash.com/photo-[ID]?w=800&q=80" or placeholder

PAGE STRUCTURE HINT:
${isHomePage ? `
- Hero section with headline, subheadline, CTA buttons
- Features/benefits grid
- Social proof section
- Final CTA` : `
- Page header with title
- Main content sections
- Related links or CTAs`}

Available CSS classes:
- .container, .section-header
- .hero (for home page)
- .grid, .grid-2, .grid-3, .grid-4
- .card
- .btn, .btn-primary, .btn-secondary
- .text-center, .text-primary, .mt-sm, .mt-md, .mb-md

Return ONLY the main content HTML, nothing else.`;

  try {
    const response = await UnifiedAIService.complete({
      taskTitle: `Generate ${options.pageDef.title} Page HTML`,
      taskDescription: `Generate HTML for ${options.pageDef.purpose}`,
      workspaceId: options.workflowContext?.workspaceId,
      taskId: options.workflowContext?.taskId,
      systemPrompt: 'You are an expert HTML/CSS developer. Return only raw HTML content for the main section, no markdown or explanation.',
      userPrompt: prompt,
      forceModel: 'gemini-2.5-pro',
      maxTokens: 8000,
      temperature: 0.7,
    });

    // Clean response
    let content = response.content
      .replace(/```html\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim();
    
    // Wrap in full HTML document
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${pageDef.title} - ${brandName}</title>
  <link rel="stylesheet" href="css/styles.css">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body>
  <nav class="navbar">
    <div class="navbar-inner">
      <a href="index.html" class="navbar-logo">${brandName}</a>
      <ul class="navbar-links">
        ${navHtml}
      </ul>
    </div>
  </nav>

  ${content}

  <footer class="footer">
    <div class="container footer-inner">
      <p>&copy; ${new Date().getFullYear()} ${brandName}. All rights reserved.</p>
      <nav>
        ${navigation.map(n => `<a href="${n.href}">${n.title}</a>`).join(' · ')}
      </nav>
    </div>
  </footer>
</body>
</html>`;

    return fullHtml;
  } catch (error) {
    logger.error(`Page generation failed for ${pageDef.slug}`, { error });
    
    // Return basic fallback
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${pageDef.title} - ${brandName}</title>
  <link rel="stylesheet" href="css/styles.css">
</head>
<body>
  <nav class="navbar">
    <div class="navbar-inner">
      <a href="index.html" class="navbar-logo">${brandName}</a>
      <ul class="navbar-links">
        ${navHtml}
      </ul>
    </div>
  </nav>

  <section class="hero">
    <div class="container text-center">
      <h1>${pageDef.title}</h1>
      <p>${pageDef.purpose}</p>
    </div>
  </section>

  <footer class="footer">
    <div class="container footer-inner">
      <p>&copy; ${new Date().getFullYear()} ${brandName}. All rights reserved.</p>
    </div>
  </footer>
</body>
</html>`;
  }
}

// ============================================================================
// UTILITIES
// ============================================================================

function adjustColor(hex: string, amount: number): string {
  const clamp = (val: number) => Math.min(255, Math.max(0, val));
  
  let color = hex.replace('#', '');
  if (color.length === 3) {
    color = color.split('').map(c => c + c).join('');
  }
  
  const r = clamp(parseInt(color.slice(0, 2), 16) + amount);
  const g = clamp(parseInt(color.slice(2, 4), 16) + amount);
  const b = clamp(parseInt(color.slice(4, 6), 16) + amount);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
