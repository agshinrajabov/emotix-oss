import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type LandingPageToolContext } from '../services/ContextBuilder';

/**
 * 🌐 LANDING PAGE GENERATOR TOOL
 * 
 * Creates professional, responsive HTML landing pages
 * 
 * Features:
 * - Hero section with CTA
 * - Features grid
 * - Social proof/testimonials
 * - Call-to-action buttons
 * - Responsive design
 * - Modern styling
 */

interface Feature {
  iconSvg?: string;     // SVG path data (d attribute) 🚫 No Emojis
  title: string;
  description: string;
}

interface Step {
  stepNumber: string;
  title: string;
  description: string;
}

interface PricingPlan {
  name: string;
  price: string;
  features: string[];
  isPopular?: boolean;
  ctaText: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface Testimonial {
  quote: string;
  author: string;
  role?: string;
  company?: string;
  avatarUrl?: string; // 🖼️ New: User Image
}

interface LandingPageArgs {
  topic?: string;
  
  // Hero Section
  headline?: string;
  subheadline?: string;
  ctaText?: string;
  ctaUrl?: string;
  heroImageUrl?: string; // 🖼️ New: Hero Image
  
  // Features Section
  features?: Feature[];
  featuresTitle?: string;
  
  // 🆕 Process / How it Works
  steps?: Step[];
  
  // Social Proof
  testimonials?: Testimonial[];
  
  // 🆕 Pricing Section
  pricing?: PricingPlan[];
  
  // 🆕 FAQ Section
  faq?: FaqItem[];
  
  // Footer CTA
  footerCta?: {
    headline: string;
    ctaText: string;
  };
  
  // Branding
  brandName?: string;
  brandColor?: string; // Primary
  accentColor?: string; // Secondary
  theme?: 'light' | 'dark';
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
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
}

/**
 * 🎯 Create Landing Page (Main Entry Point)
 * 
 * 🚀 AUTO-DEPLOY: After generating HTML, this tool automatically
 * deploys to Cloudflare Pages - no user action needed!
 */
export async function executeCreateLandingPage(args: LandingPageArgs): Promise<{
  type: 'landing_page';
  html: string;
  sections: string[];
  // 🚀 Auto-Deployment Result
  deployment?: {
    success: boolean;
    url?: string;
    subdomain?: string;
    error?: string;
  };
}> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    
    let { 
      headline, features = [], brandName, subheadline 
    } = args;
    
    // 🔧 FIX: Derive topic from MULTIPLE sources - never fall back to template if we have ANY context
    // Priority: args.topic → taskTitle → taskDescription → headline → brandName → subheadline
    const topic = args.topic 
      || ctx?.taskTitle 
      || ctx?.taskDescription 
      || headline  // 🆕 Use headline as topic if no explicit topic
      || brandName // 🆕 Use brandName as topic
      || subheadline; // 🆕 Use subheadline as last resort
    
    // Dynamic brandName: args → projectName → default
    brandName = brandName || ctx?.projectName;

    // 🎨 VISUAL IDENTITY INJECTION
    // Check if we have project-level visual identity (from ProductAnalysisService)
    if ((ctx as any)?.project?.designRequirements?.visualIdentity) {
       const vid = (ctx as any).project.designRequirements.visualIdentity;
       logger.info('🎨 Using Project Visual Identity for Landing Page', { 
         primary: vid.primaryColor,
         style: vid.style 
       });
       
       // Override args if not explicitly provided
       if (!args.brandColor && vid.primaryColor) args.brandColor = vid.primaryColor;
       if (!args.accentColor && vid.accentColor) args.accentColor = vid.accentColor;
       if (!args.theme && vid.theme !== 'auto') args.theme = vid.theme;
       
       // Inject style hint into topic/context
       if (vid.style) {
         // contentHints is not available here, so we append to topic/context
         // This ensures the AI sees the style restriction
         logger.info(`🎨 Enforcing style: ${vid.style}`);
       }
    }

    logger.info('🎯 Landing Page Tool: Analyzing context', {
      hasTopic: !!topic,
      topic: topic?.substring(0, 50),
      hasWorkflowContext: !!ctx,
      argsKeys: Object.keys(args).filter(k => !k.startsWith('_')),
    });

    // 🎯 Build enriched context using ContextBuilder
    let lpContext: LandingPageToolContext | undefined;
    try {
      // Load project for ContextBuilder if available
      if (ctx?.taskId) {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const taskForCtx = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (taskForCtx?.project) {
          lpContext = ContextBuilder.forTool('create_landing_page', {
            project: taskForCtx.project,
            projectKnowledge: (ctx as any)?.projectKnowledge,
          });
          logger.info('🎯 Loaded enriched design brief for landing page', {
            hasDesignBrief: !!lpContext.designBrief,
            designBriefLength: lpContext.designBrief?.length || 0,
            hasCompetitors: !!lpContext.competitors.competitors?.length,
            completedInsights: lpContext.completedInsights?.length || 0,
          });
        }
      }
    } catch (ctxError) {
      logger.warn('⚠️ Could not load enriched context for landing page (non-critical)', {
        error: ctxError instanceof Error ? ctxError.message : 'Unknown',
      });
    }

    // 🎨 SECONDARY COLOR EXTRACTION: Pull from project visual identity if args are empty
    if (lpContext?.visualIdentity) {
      if (!args.brandColor && lpContext.visualIdentity.primaryColor) {
        args.brandColor = lpContext.visualIdentity.primaryColor;
        logger.info('🎨 Injected brandColor from project context', { brandColor: args.brandColor });
      }
      if (!args.accentColor && (lpContext.visualIdentity as any).accentColor) {
        args.accentColor = (lpContext.visualIdentity as any).accentColor;
        logger.info('🎨 Injected accentColor from project context', { accentColor: args.accentColor });
      }
    }

    // 🤖 AI GENERATION MODE - ALWAYS TRY if we have ANY topic
    if (topic) {
      // 🎨 Inject style into topic for AI
      const effectiveTopic = (ctx as any)?.project?.designRequirements?.visualIdentity?.style
        ? `${topic} (Design Style: ${(ctx as any).project.designRequirements.visualIdentity.style.toUpperCase()})`
        : topic;

      logger.info('🤖 AI Generation Mode: Generating CUSTOM HTML for topic', { topic: effectiveTopic });

      // 📊 Emit progress: Starting HTML generation
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'generating_html',
            message: 'AI is crafting your custom landing page...',
            percentage: 30,
            toolName: 'create_landing_page',
          },
        });
      }

      let customHtml = await generateCustomHtmlWithAI(effectiveTopic, ctx, args, lpContext);

      // 🚦 HTML Quality Gate: Validate generated HTML
      if (customHtml && customHtml.trim().length > 100) {
        const qualityIssues = validateLandingPageHTML(customHtml);
        if (qualityIssues.length > 0) {
          logger.warn('🚦 HTML quality gate: Issues detected, attempting fix', {
            issues: qualityIssues,
            issueCount: qualityIssues.length,
          });

          // Retry once with specific feedback
          try {
            customHtml = await retryWithQualityFeedback(customHtml, qualityIssues, effectiveTopic, ctx, args, lpContext);
            logger.info('✅ HTML quality gate: Retry completed', {
              newLength: customHtml?.length || 0,
            });
          } catch (retryError) {
            logger.warn('⚠️ HTML quality gate retry failed, using original', {
              error: retryError instanceof Error ? retryError.message : 'Unknown',
            });
          }
        } else {
          logger.info('✅ HTML quality gate: All checks passed');
        }
      }

      if (customHtml && customHtml.trim().length > 100) {
        logger.info('✅ Custom HTML generated successfully', { length: customHtml.length });

        // 📊 Emit progress: HTML generation complete
        if (ctx?.workspaceId && ctx?.taskId) {
          emitToWorkspace(ctx.workspaceId, 'task_progress', {
            taskId: ctx.taskId,
            progress: {
              stage: 'html_generated',
              message: 'Landing page HTML ready! Preparing deployment...',
              percentage: 70,
              toolName: 'create_landing_page',
            },
          });
        }
        return { 
          type: 'landing_page', 
          html: customHtml, 
          sections: ['custom'],
        };
      } else {
        logger.warn('⚠️ AI generation returned empty/short HTML, falling back to template', {
          htmlLength: customHtml?.length || 0,
        });
      }
    } else {
      logger.warn('⚠️ No topic available - using fallback template', {
        argsKeys: Object.keys(args),
      });
    }
    
    // Fallback to template if AI generation fails (or if no topic provided)
    // 🎯 Contextual fallback: Use project data instead of fully static defaults
    const fallbackBrandName = args.brandName || lpContext?.projectName || ctx?.projectName || 'PremiumBrand';
    const fallbackHeadline = args.headline || lpContext?.goals.primary || '';
    const fallbackSubheadline = args.subheadline || (lpContext?.targetAudience.demographics
      ? `Built for ${lpContext.targetAudience.demographics}`
      : '');

    const html = generateLandingPageHTML({
      ...args,
      brandName: fallbackBrandName,
      headline: fallbackHeadline || args.headline,
      subheadline: fallbackSubheadline || args.subheadline,
      brandColor: args.brandColor || lpContext?.visualIdentity.primaryColor || '#2563EB',
      isDark: args.theme === 'dark',
    });

    // 🚀 AUTO-DEPLOY: Deploy the generated HTML to Cloudflare
    let deploymentResult;
    try {
      const { executeDeployToCloudflare } = await import('./deployToCloudfareTool');

      // Determine subdomain: use brand name or project name
      const subdomain = (args.brandName || ctx?.projectName || 'site')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || `site-${Date.now()}`;

      logger.info('🚀 Auto-deploying landing page', { subdomain, projectId: ctx?.projectId });

      // 📊 Emit progress: Starting deployment
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'deploying',
            message: `Deploying to ${subdomain}.pages.dev...`,
            percentage: 85,
            toolName: 'create_landing_page',
          },
        });
      }

      deploymentResult = await executeDeployToCloudflare({
        subdomain,
        htmlContent: html,
        siteTitle: args.headline || args.brandName,
        _workflowContext: ctx,
      });

      // 📊 Emit progress: Deployment complete
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'deployed',
            message: deploymentResult.success
              ? `Landing page live at ${deploymentResult.url}!`
              : 'Deployment completed with issues',
            percentage: 100,
            toolName: 'create_landing_page',
          },
        });
      }
    } catch (deployError) {
      logger.error('❌ Auto-deployment failed', { error: deployError });
      deploymentResult = { success: false, error: deployError instanceof Error ? deployError.message : 'Unknown error' };
    }
    
    return { 
      type: 'landing_page', 
      html, 
      sections: ['hero', 'features', 'pricing', 'faq'],
      deployment: deploymentResult.success ? {
        success: true,
        url: deploymentResult.url,
        subdomain: deploymentResult.subdomain,
      } : {
        success: false,
        error: deploymentResult.error,
      }
    };
  } catch (error) { 
    logger.error('❌ Landing Page generation error, using fallback', { error });
    throw error; 
  }
}    


/**
 * 🚦 HTML Quality Gate — Validate generated landing page HTML
 * Returns a list of issues found. Empty list = all checks passed.
 */
function validateLandingPageHTML(html: string): string[] {
  const issues: string[] = [];

  // Check for required sections
  const sectionChecks: Array<{ pattern: RegExp; label: string }> = [
    { pattern: /class="[^"]*hero[^"]*"|<section[^>]*hero|<header/i, label: 'Hero section' },
    { pattern: /btn|button|cta|call.to.action/i, label: 'Call-to-action button' },
    { pattern: /feature|benefit|advantage/i, label: 'Features/benefits section' },
    { pattern: /testimonial|review|quote|social.proof/i, label: 'Social proof/testimonials' },
  ];

  for (const check of sectionChecks) {
    if (!check.pattern.test(html)) {
      issues.push(`Missing: ${check.label}`);
    }
  }

  // Verify responsive meta tag
  if (!html.includes('viewport') || !html.includes('width=device-width')) {
    issues.push('Missing responsive viewport meta tag');
  }

  // Check for broken image references (src="" or src="undefined")
  if (/src=["'](?:undefined|null|)["']/i.test(html)) {
    issues.push('Broken image reference (empty/undefined src)');
  }

  // Basic WCAG color contrast check: ensure body text isn't very light on white
  // Look for text colors that are too light (#fff on white, very light grays)
  const lightTextOnLight = /color:\s*#(?:fff|fef|fdf|fcf|fbf|faf|f9f|f8f)/i;
  const hasDarkBackground = /background[^;]*#(?:0|1|2|3|4)/i;
  if (lightTextOnLight.test(html) && !hasDarkBackground.test(html)) {
    issues.push('Potential contrast issue: very light text without dark background');
  }

  return issues;
}

/**
 * 🔄 Retry HTML generation with specific quality feedback
 */
async function retryWithQualityFeedback(
  originalHtml: string,
  issues: string[],
  topic: string,
  ctx: any,
  args: LandingPageArgs,
  lpContext?: LandingPageToolContext,
): Promise<string | null> {
  const issueList = issues.map(i => `- ${i}`).join('\n');

  const response = await UnifiedAIService.complete({
    taskTitle: 'Fix Landing Page HTML',
    taskDescription: `Fix quality issues in generated landing page`,
    workspaceId: ctx?.workspaceId,
    taskId: ctx?.taskId,
    systemPrompt: `You are an expert frontend developer fixing a landing page HTML.
The following quality issues were found:
${issueList}

Fix ALL issues while preserving the existing design. Return the COMPLETE fixed HTML.
- If missing hero section: add one with a clear headline and CTA
- If missing CTA: add prominent call-to-action buttons
- If missing features section: add a features grid
- If missing social proof: add a testimonials section with placeholder quotes
- If missing viewport meta: add <meta name="viewport" content="width=device-width, initial-scale=1.0">
- If broken images: replace with valid Unsplash URLs matching the topic
- If contrast issues: ensure readable text colors`,
    userPrompt: `Topic: "${topic}"

Here is the HTML to fix:\n\n${originalHtml.substring(0, 12000)}

Return ONLY the fixed HTML starting with <!DOCTYPE html>. No markdown, no explanations.`,
    priority: 'quality',
    temperature: 0.5,
    forceModel: 'gemini-2.5-pro',
    maxTokens: 16000,
  });

  let fixedHtml = response.content || '';
  if (fixedHtml.includes('```')) {
    fixedHtml = fixedHtml.replace(/```html/gi, '').replace(/```/g, '').trim();
  }

  // Find HTML start
  if (!fixedHtml.startsWith('<!DOCTYPE') && !fixedHtml.startsWith('<html')) {
    const doctypeIndex = fixedHtml.indexOf('<!DOCTYPE');
    const htmlIndex = fixedHtml.indexOf('<html');
    const startIndex = Math.min(
      doctypeIndex >= 0 ? doctypeIndex : Infinity,
      htmlIndex >= 0 ? htmlIndex : Infinity
    );
    if (startIndex !== Infinity) fixedHtml = fixedHtml.substring(startIndex);
  }

  return fixedHtml && fixedHtml.length > 100 ? fixedHtml : originalHtml;
}

/**
 * 🤖 Generate FULL CUSTOM HTML with AI
 * Replacing the rigid template with a creative, robust AI generation process.
 */
async function generateCustomHtmlWithAI(topic: string, ctx: any, args: LandingPageArgs, lpContext?: LandingPageToolContext): Promise<string | null> {
    // 🆕 Build rich context from provided args
    const contentHints: string[] = [];
    if (args.headline) contentHints.push(`Headline: "${args.headline}"`);
    if (args.subheadline) contentHints.push(`Subheadline: "${args.subheadline}"`);
    if (args.ctaText) contentHints.push(`CTA Button Text: "${args.ctaText}"`);
    if (args.brandColor) contentHints.push(`Primary Brand Color: ${args.brandColor}`);
    
    // 🎯 DYNAMIC STRATEGIC CONTEXT EXTRACTION
    if (ctx?.projectKnowledge) {
        const pk = ctx.projectKnowledge;
        
        // 👥 Target Audience extraction
        if (pk.userInsights && Array.isArray(pk.userInsights)) {
            const audience = pk.userInsights.filter((i: any) => i.category === 'Audience' || i.type === 'target_audience');
            if (audience.length > 0) {
                contentHints.push(`TARGET AUDIENCE:\n${audience.map((a: any) => `- ${a.content || a.description || a}`).join('\n')}`);
            }
        }
        
        // 🏆 Competitors & Differentiators
        if (pk.constraints && Array.isArray(pk.constraints)) {
            const competitors = pk.constraints.filter((c: any) => c.category === 'Competitor' || c.type === 'competitor');
            if (competitors.length > 0) {
                contentHints.push(`COMPETITORS & LANDSCAPE:\n${competitors.map((c: any) => `- ${c.content || c.description || c}`).join('\n')}`);
            }
        }

        // 🎯 Goals & Unique Value Proposition
        if (pk.goals && Array.isArray(pk.goals)) {
            contentHints.push(`BUSINESS GOALS:\n${pk.goals.map((g: any) => `- ${g.content || g.description || g}`).join('\n')}`);
        }
        
        // 🛠️ General context (Iterate dynamically over everything else)
        Object.entries(pk).forEach(([key, value]) => {
            if (['goals', 'constraints', 'userInsights', 'risks'].includes(key)) return;
            if (Array.isArray(value) && value.length > 0) {
                contentHints.push(`${key.toUpperCase()}:\n${value.map(v => typeof v === 'string' ? `- ${v}` : `- ${JSON.stringify(v)}`).join('\n')}`);
            } else if (typeof value === 'string' && value.length > 20) {
                contentHints.push(`${key.toUpperCase()}: ${value}`);
            }
        });
    }

    // 🎯 Inject enriched design brief from ContextBuilder (structured, not raw JSON)
    if (lpContext?.designBrief) {
      contentHints.push(`\n═══ DESIGN BRIEF ═══\n${lpContext.designBrief}\n═══════════════════`);
    }

    // Inject prior tool insights (e.g., competitor analysis, interview findings)
    if (lpContext?.completedInsights && lpContext.completedInsights.length > 0) {
      const insightText = lpContext.completedInsights
        .map(i => `[${i.toolName}] ${i.summary}\n${i.keyFindings.slice(0, 3).map(f => `  - ${f}`).join('\n')}`)
        .join('\n');
      contentHints.push(`RESEARCH INSIGHTS TO INCORPORATE:\n${insightText}`);
    }

    if (args.features && args.features.length > 0) {
        contentHints.push(`Features to highlight:\n${args.features.map((f, i) => `  ${i+1}. ${f.title}: ${f.description}`).join('\n')}`);
    }
    if (args.testimonials && args.testimonials.length > 0) {
        contentHints.push(`Testimonials to include:\n${args.testimonials.map(t => `  - "${t.quote}" - ${t.author}${t.role ? `, ${t.role}` : ''}`).join('\n')}`);
    }

    const systemPrompt = `You are an Awwwards-Winning Frontend Designer creating BESPOKE, CUSTOM landing pages.

TOPIC/PRODUCT: "${topic}"

${contentHints.length > 0 ? `CLIENT CONTENT (integrate creatively):\n${contentHints.join('\n\n')}` : ''}

🎨 DESIGN STYLE DETECTION:
Analyze the topic and choose ONE design style that BEST fits:

**MINIMALIST** (for: SaaS, productivity tools, B2B, finance, healthcare, professional services)
- Lots of whitespace, clean typography, subtle animations
- Muted color palette (blacks, whites, one accent)
- Simple layouts, focus on content
- Swiss design principles, geometric shapes

**MAXIMALIST** (for: gaming, entertainment, creative agencies, fashion, food/restaurant, nightlife)
- Bold colors, gradients, dynamic layouts
- Large imagery, overlapping elements
- Excitement, energy, visual impact
- Layered compositions, creative typography

**PREMIUM/LUXURY** (for: high-end products, jewelry, automotive, luxury real estate, premium services)
- Dark themes, gold/rose gold accents
- Elegant serif fonts, subtle animations
- High-contrast images, sophisticated palette
- Lots of padding, refined details

**TECH/STARTUP** (for: tech products, AI tools, developer tools, apps, platforms)
- Gradient backgrounds (purple-blue, cyan-magenta)
- Glassmorphism, neon accents, dark mode
- Code-like fonts, grid patterns
- Animated SVGs, floating elements

**ORGANIC/NATURAL** (for: wellness, eco-friendly, organic products, yoga, health)
- Earth tones, soft curves, natural textures
- Hand-drawn elements, organic shapes
- Warm palette, botanical imagery
- Calm, soothing visual language

🎯 CRITICAL DESIGN RULES:
1. **NO GENERIC TEMPLATES** - Each page must feel custom-made for this specific project
2. **CUSTOM COLOR SYSTEM** - Generate unique color palette (primary, secondary, accent, backgrounds)
3. **TYPOGRAPHY PAIRING** - Use 2 complementary fonts (heading + body)
4. **UNIQUE SECTION LAYOUTS** - Every section should have different visual treatment
5. **PREMIUM FEEL** - This should look like a $10,000+ agency-designed website
6. **MINIMUM 6 SECTIONS** - Hero, features, social proof, how-it-works/process, pricing or FAQ, footer CTA — each with a DIFFERENT layout technique
7. **DEVICE MOCKUP** - Include a device mockup (laptop/phone frame) in the hero section using CSS shapes
8. **HOVER EFFECTS** - All buttons and cards must have hover transitions
9. **MOBILE BREAKPOINTS** - Include @media queries for tablet (768px) and mobile (480px)

📐 MODERN PATTERNS TO USE:
- Bento Grid layouts for features
- Floating/sticky elements
- Animated gradient backgrounds
- Custom SVG illustrations/icons
- Scroll-triggered animations (CSS only)
- Asymmetric layouts for visual interest
- Card hover effects with transforms
- Numbered step processes
- Quote highlights with custom styling
- Before/after sliders (CSS)

🖼️ IMAGE STRATEGY:
Use Unsplash with SPECIFIC queries matching the topic:
- "https://images.unsplash.com/photo-[ID]?w=1200&q=80" 
- OR "https://source.unsplash.com/random/1200x800?{specific-topic-keywords}"

📱 RESPONSIVE REQUIREMENTS:
- Mobile-first approach
- Hamburger menu for mobile
- Touch-friendly buttons (min 44px)
- Readable text sizes

💻 TECHNICAL:
- Single HTML file with embedded <style>
- Google Fonts: Inter, Plus Jakarta Sans, Space Grotesk, or DM Sans
- CSS Variables for colors
- Smooth transitions (0.3s ease)
- No external dependencies

PROJECT CONTEXT:
Brand Name: ${args.brandName || ctx?.projectName || 'The Brand'}
Theme Preference: ${args.theme || 'auto-detect based on industry'}
Primary Color: ${args.brandColor || 'auto-generate based on industry'}${args.brandColor ? `\n\n⚠️ MANDATORY: You MUST use ${args.brandColor} as the primary color throughout the page (buttons, links, accents, gradients). Do NOT generate a different primary color.` : ''}`;

    const userPrompt = `Generate a PREMIUM, CUSTOM landing page for "${topic}".

IMPORTANT:
1. First, detect the best design style (minimalist/maximalist/premium/tech/organic)
2. Create a UNIQUE color palette that matches
3. Design sections that feel custom, not templated
4. Make it look like a $10,000 agency-designed website

Return ONLY raw HTML starting with <!DOCTYPE html>.
No markdown, no explanations.`;


    try {
        logger.info('🚀 Calling AI for custom landing page HTML', { 
            topic, 
            hasFeatures: args.features?.length || 0,
            hasTestimonials: args.testimonials?.length || 0,
            model: 'gemini-2.5-pro',
        });

        const response = await UnifiedAIService.complete({
            taskTitle: 'Generate Custom Landing Page HTML',
            taskDescription: `Generate full HTML/CSS for ${topic}`,
            workspaceId: ctx?.workspaceId,
            taskId: ctx?.taskId,
            systemPrompt,
            userPrompt,
            priority: 'quality',
            temperature: 0.7,
            forceModel: 'gemini-2.5-pro', // 🎯 Use Gemini 2.5 Pro - #1 on WebDev Arena
            maxTokens: 16000, // 🔧 Full HTML needs ~12-15K tokens
        });

        let html = response.content || '';
        
        // Clean up markdown code blocks if present
        if (html.includes('```')) {
            html = html.replace(/```html/gi, '').replace(/```/g, '').trim();
        }
        
        // Validate HTML starts correctly
        if (!html.startsWith('<!DOCTYPE') && !html.startsWith('<html')) {
            // Try to find the start of HTML
            const doctypeIndex = html.indexOf('<!DOCTYPE');
            const htmlIndex = html.indexOf('<html');
            const startIndex = Math.min(
                doctypeIndex >= 0 ? doctypeIndex : Infinity,
                htmlIndex >= 0 ? htmlIndex : Infinity
            );
            if (startIndex !== Infinity) {
                html = html.substring(startIndex);
            }
        }

        // 🔧 NEW: Validate HTML completeness - check for closing tags
        const hasClosingHtml = html.includes('</html>');
        const hasClosingBody = html.includes('</body>');
        
        if (!hasClosingHtml || !hasClosingBody) {
            logger.warn('⚠️ HTML appears truncated, attempting to fix', {
                length: html.length,
                hasClosingHtml,
                hasClosingBody,
            });
            
            // Attempt to close truncated HTML
            if (!hasClosingBody) {
                html += '\n</body>';
            }
            if (!hasClosingHtml) {
                html += '\n</html>';
            }
        }

        logger.info('✅ AI returned HTML', { 
            length: html.length, 
            startsCorrectly: html.startsWith('<!DOCTYPE') || html.startsWith('<html'),
            isComplete: hasClosingHtml && hasClosingBody,
        });
        return html;
    } catch (error) {
        logger.error('❌ Failed to generate custom HTML', error);
        return null;

    }
}

// ... [Keep existing template function as a fallback mechanism below] ...
// (Renaming the start of the old function to avoid conflicts if needed, or just keeping it for the fallback call above)

/**
 * 🎨 [FALLBACK] Generate Premium Landing Page HTML (Template)
 * Used only if AI generation fails or specific structured params were passed explicitly.
 */
function generateLandingPageHTML(args: LandingPageArgs & { brandColor: string; isDark: boolean }): string {

  const { 
    headline = '', subheadline = '', ctaText = '', ctaUrl = '#', heroImageUrl,
    features = [], featuresTitle = 'Key Features',
    steps = [], 
    pricing = [],
    faq = [],
    testimonials = [], footerCta, 
    brandName = 'Brand', brandColor, accentColor = '#F472B6', isDark 
  } = args;

  const bg = isDark ? '#0f172a' : '#ffffff';
  const text = isDark ? '#f8fafc' : '#1e293b';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const cardBg = isDark ? '#1e293b' : '#f8fafc';
  const border = isDark ? '#334155' : '#e2e8f0';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(brandName)} - ${escapeHtml(headline)}</title>
  <meta name="description" content="${escapeHtml(subheadline)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&family=Plus+Jakarta+Sans:wght@400;500;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --primary: ${brandColor};
      --accent: ${accentColor};
      --bg: ${bg};
      --text: ${text};
      --text-muted: ${textMuted};
      --card-bg: ${cardBg};
      --border: ${border};
    }
    
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      overflow-x: hidden;
    }
    
    h1, h2, h3, h4 {
      font-family: 'Outfit', sans-serif;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    
    .container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 0 24px;
    }
    
    /* Navbar */
    nav {
      padding: 24px 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    
    .logo {
      font-size: 24px;
      font-weight: 800;
      color: var(--text);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .logo::before {
      content: '';
      width: 20px;
      height: 20px;
      background: var(--primary);
      border-radius: 6px;
      display: inline-block;
    }

    /* Hero */
    .hero {
      padding: 80px 0 100px;
      position: relative;
      overflow: hidden;
    }
    
    .hero-content {
      position: relative;
      z-index: 10;
      max-width: 800px;
      margin: 0 auto;
      text-align: center;
    }

    ${heroImageUrl ? `
    .hero::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: url('${heroImageUrl}') center/cover no-repeat;
      opacity: 0.15;
      mask-image: linear-gradient(to bottom, black, transparent);
      -webkit-mask-image: linear-gradient(to bottom, black, transparent);
      z-index: 1;
      filter: blur(2px) grayscale(50%);
    }
    ` : ''}
    
    .hero h1 {
      font-size: clamp(48px, 6vw, 72px);
      line-height: 1.1;
      margin-bottom: 24px;
      background: linear-gradient(135deg, var(--text) 0%, var(--text-muted) 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    
    .hero p {
      font-size: 20px;
      color: var(--text-muted);
      max-width: 600px;
      margin: 0 auto 40px;
    }
    
    .btn-primary {
      display: inline-block;
      padding: 16px 40px;
      background: linear-gradient(135deg, var(--primary) 0%, ${adjustColor(brandColor, -20)} 100%);
      color: white;
      font-size: 18px;
      font-weight: 600;
      text-decoration: none;
      border-radius: 100px; /* Pill shape */
      transition: all 0.3s ease;
      box-shadow: 0 10px 30px -10px var(--primary);
    }
    
    .btn-primary:hover {
      transform: translateY(-2px) scale(1.02);
      box-shadow: 0 20px 40px -12px var(--primary);
      filter: brightness(1.1);
    }

    /* Features */
    .section-header {
      text-align: center;
      margin-bottom: 60px;
    }
    
    .section-header h2 {
      font-size: 42px;
      margin-bottom: 16px;
    }
    
    .section-header p {
      color: var(--text-muted);
      font-size: 18px;
    }

    .features, .steps, .pricing, .faq, .testimonials {
      padding: 100px 0;
      border-top: 1px solid var(--border);
    }
    
    .features-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 40px;
    }
    
    .feature-card {
      background: var(--card-bg);
      padding: 40px;
      border-radius: 24px;
      border: 1px solid var(--border);
      transition: all 0.3s ease;
    }
    
    .feature-card:hover {
      transform: translateY(-5px);
      border-color: var(--primary);
      box-shadow: 0 20px 40px -20px var(--primary);
    }
    
    .feature-icon {
      width: 56px;
      height: 56px;
      background: linear-gradient(135deg, var(--primary) 0%, var(--accent) 100%);
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 24px;
      color: white;
    }
    
    .feature-icon svg {
      width: 28px;
      height: 28px;
      fill: currentColor;
    }

    /* Steps */
    .steps-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 30px;
      counter-reset: step-counter;
    }
    
    .step-card {
      position: relative;
      padding: 30px;
    }
    
    .step-number {
      font-size: 80px;
      font-weight: 800;
      color: var(--border);
      opacity: 0.5;
      line-height: 1;
      margin-bottom: -40px;
      position: relative;
      z-index: 0;
    }
    
    .step-content {
      position: relative;
      z-index: 1;
    }

    /* Pricing */
    .pricing-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 30px;
      max-width: 1000px;
      margin: 0 auto;
    }
    
    .pricing-card {
      background: var(--card-bg);
      padding: 48px;
      border-radius: 24px;
      border: 1px solid var(--border);
      text-align: center;
      position: relative;
    }
    
    .pricing-card.popular {
      border-color: var(--primary);
      box-shadow: 0 0 0 2px var(--primary);
      transform: scale(1.05);
      z-index: 1;
      background: var(--bg);
    }
    
    .price {
      font-family: 'Outfit', sans-serif;
      font-size: 56px;
      font-weight: 800;
      color: var(--text);
      margin: 24px 0;
    }
    
    .features-list {
      list-style: none;
      margin: 30px 0;
      text-align: left;
    }
    
    .features-list li {
      padding: 12px 0;
      border-bottom: 1px solid var(--border);
      color: var(--text-muted);
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .features-list li::before {
      content: '✓';
      color: var(--primary);
      font-weight: 800;
    }

    /* FAQ */
    .faq-grid {
      max-width: 800px;
      margin: 0 auto;
      display: grid;
      gap: 24px;
    }
    
    .faq-item {
      padding: 30px;
      background: var(--card-bg);
      border-radius: 16px;
      border: 1px solid var(--border);
    }
    
    .faq-question {
      font-weight: 700;
      font-size: 20px;
      margin-bottom: 12px;
      color: var(--text);
    }
    
    .faq-answer {
      color: var(--text-muted);
    }

    /* Testimonials */
    .testimonials-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 30px;
    }
    
    .testimonial-card {
      background: var(--card-bg);
      padding: 40px;
      border-radius: 24px;
      border: 1px solid var(--border);
    }
    
    .testimonial-header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
    }
    
    .avatar {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      object-fit: cover;
      background: var(--border);
    }
    
    .footer-cta {
      padding: 120px 0;
      text-align: center;
      background: linear-gradient(135deg, var(--bg) 0%, var(--card-bg) 100%);
    }
    
    footer {
      padding: 40px 0;
      border-top: 1px solid var(--border);
      text-align: center;
      color: var(--text-muted);
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="container">
    <nav>
      <div class="logo">${escapeHtml(brandName)}</div>
      <a href="${ctaUrl}" class="btn-primary" style="padding: 10px 24px; font-size: 16px;">${escapeHtml(ctaText)}</a>
    </nav>
  </div>
  
  <section class="hero">
    <div class="container">
      <div class="hero-content">
        <h1>${escapeHtml(headline)}</h1>
        <p>${escapeHtml(subheadline)}</p>
        <a href="${ctaUrl}" class="btn-primary">${escapeHtml(ctaText)}</a>
      </div>
    </div>
  </section>
  
  <section class="features">
    <div class="container">
      <div class="section-header">
        <h2>${escapeHtml(featuresTitle)}</h2>
        <p>Everything you need to succeed</p>
      </div>
      <div class="features-grid">
        ${features.map(f => `
          <div class="feature-card">
            <div class="feature-icon">
              <!-- SVG Icon -->
              <svg viewBox="0 0 24 24">${f.iconSvg || '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>'}</svg>
            </div>
            <h3>${escapeHtml(f.title)}</h3>
            <p>${escapeHtml(f.description)}</p>
          </div>
        `).join('')}
      </div>
    </div>
  </section>
  
  ${steps.length > 0 ? `
  <section class="steps">
    <div class="container">
      <div class="section-header">
        <h2>How It Works</h2>
      </div>
      <div class="steps-grid">
        ${steps.map(s => `
          <div class="step-card">
            <div class="step-number">${s.stepNumber}</div>
            <div class="step-content">
              <h3>${escapeHtml(s.title)}</h3>
              <p>${escapeHtml(s.description)}</p>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  </section>` : ''}

  ${pricing.length > 0 ? `
  <section class="pricing">
    <div class="container">
      <div class="section-header">
        <h2>Simple Pricing</h2>
      </div>
      <div class="pricing-grid">
        ${pricing.map(p => `
          <div class="pricing-card ${p.isPopular ? 'popular' : ''}">
            <h3>${escapeHtml(p.name)}</h3>
            <div class="price">${escapeHtml(p.price)}</div>
            <ul class="features-list">
              ${p.features.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
            </ul>
            <a href="#" class="btn-primary" style="${p.isPopular ? '' : 'background: transparent; color: var(--text); border: 1px solid var(--border); box-shadow: none;'}">
              ${escapeHtml(p.ctaText)}
            </a>
          </div>
        `).join('')}
      </div>
    </div>
  </section>` : ''}

  ${faq.length > 0 ? `
  <section class="faq">
    <div class="container">
      <div class="section-header">
        <h2>Frequently Asked Questions</h2>
      </div>
      <div class="faq-grid">
        ${faq.map(f => `
          <div class="faq-item">
            <div class="faq-question">${escapeHtml(f.question)}</div>
            <div class="faq-answer">${escapeHtml(f.answer)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  </section>` : ''}
  
  ${testimonials.length > 0 ? `
  <section class="testimonials">
    <div class="container">
      <div class="section-header">
        <h2>Loved by Thousands</h2>
      </div>
      <div class="testimonials-grid">
        ${testimonials.map(t => `
          <div class="testimonial-card">
            <div class="testimonial-header">
              <img src="${t.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(t.author)}&background=random`}" class="avatar" alt="${t.author}">
              <div>
                <div class="testimonial-author">${escapeHtml(t.author)}</div>
                ${t.role ? `<div class="testimonial-role">${escapeHtml(t.role)}${t.company ? ` at ${escapeHtml(t.company)}` : ''}</div>` : ''}
              </div>
            </div>
            <p>"${escapeHtml(t.quote)}"</p>
          </div>
        `).join('')}
      </div>
    </div>
  </section>` : ''}
  
  <section class="footer-cta">
    <div class="container">
      <h2>${escapeHtml(footerCta?.headline || 'Ready to Get Started?')}</h2>
      <a href="#" class="btn-primary">${escapeHtml(footerCta?.ctaText || ctaText)}</a>
    </div>
  </section>
  
  <footer>
    <div class="container">
      <p>© ${new Date().getFullYear()} ${escapeHtml(brandName)}. All rights reserved.</p>
    </div>
  </footer>
</body>
</html>`;
}

/**
 * 📝 Utilities
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Adjust color brightness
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
