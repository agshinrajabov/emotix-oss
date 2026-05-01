import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 📧 PREMIUM EMAIL TEMPLATE GENERATOR
 * 
 * Creates professional, rich HTML email templates with:
 * - Hero images
 * - Feature highlights
 * - Social proof badges
 * - Testimonial quotes
 */

interface EmailFeature {
  title: string;
  description: string;
}

interface EmailTestimonial {
  quote: string;
  author: string;
  role?: string;
}

interface SocialProofItem {
  stat: string;
  label: string;
}

interface EmailTemplateArgs {
  topic?: string;

  type: 'marketing' | 'transactional' | 'newsletter' | 'announcement';
  subject?: string;
  preheader?: string;
  
  // Branding
  brandName?: string;
  brandColor?: string;
  logoUrl?: string;
  
  // 🆕 Hero Section
  heroImageUrl?: string;
  
  // Content
  headline?: string;
  body?: string | string[];
  ctaText?: string;
  ctaUrl?: string;
  
  // 🆕 Rich Content Sections
  features?: EmailFeature[];
  socialProof?: SocialProofItem[];
  testimonial?: EmailTestimonial;
  
  // Footer
  companyAddress?: string;
  unsubscribeText?: string;
  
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
 * 🎯 Create Email Template (Main Entry Point)
 */
export async function executeCreateEmailTemplate(args: EmailTemplateArgs): Promise<{
  type: 'email_template';
  html: string;
  subject: string;
  preheader: string;
}> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for email
    let emailContext: GenericToolContext | null = null;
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
          emailContext = ContextBuilder.forTool('create_email_template', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for email template', {
            projectName: emailContext?.projectName,
            industry: emailContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for email', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    let {
      headline, body, subject,
      brandName = ctx?.projectName || 'Brand'
    } = args;

    // Dynamic topic: args → taskTitle → taskDescription
    const topic = args.topic || ctx?.taskTitle || ctx?.taskDescription;

    // 🤖 AI GENERATION MODE
    if (topic && (!headline || !body)) {
      logger.info('🤖 AI Generation Mode: Generating PREMIUM Email Content from topic', { topic });
      const aiResult = await generateEmailWithAI(topic, args.type || 'marketing', brandName, emailContext, ctx);
      
      headline = aiResult.headline;
      body = aiResult.body;
      subject = aiResult.subject;
      
      // Merge all AI results
      Object.assign(args, aiResult);
    }

    // Defaults
    headline = headline || 'Welcome';
    body = body || 'Content goes here.';
    subject = subject || 'Updates for you';

    logger.info('📧 Creating Premium Email Template', {
      type: args.type,
      subject,
      brand: brandName,
      hasHeroImage: !!args.heroImageUrl,
      featureCount: args.features?.length || 0,
    });

    const brandColor = args.brandColor || '#6172f3';
    
    // Generate HTML
    const html = generateEmailHTML({
      ...args,
      headline,
      body,
      subject,
      brandName,
      brandColor,
      type: args.type || 'marketing'
    });

    const preheader = args.preheader || headline.substring(0, 100);

    return {
      type: 'email_template',
      html,
      subject,
      preheader,
    };
  } catch (error) {
    logger.error('Failed to create Email Template', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * 🤖 Generate PREMIUM Email Content with AI
 */
async function generateEmailWithAI(topic: string, type: string, existingBrand?: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<EmailTemplateArgs> {
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Premium Email Content`,
    taskDescription: `Create rich content for a ${type} email about: ${topic}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are a World-Class Email Designer and Copywriter specialized in High-Converting Premium Emails.
    
TASK: Create a **Rich, Premium Email** with visual elements and persuasive copy.

CRITICAL RULES:
1.  **NO Generic Clichés:** Avoid "Unlock your potential", "We are excited to announce". Be specific.
2.  **Focus on Pain & Dream:** Address the specific problem and the desired outcome.
3.  **Tone:** Personal, human, and engaging.
4.  **Rich Content:** Include hero image, features, social proof, and testimonial.

FORMAT: Return ONLY valid JSON:
{
  "brandName": "CloudScale",
  "brandColor": "#0EA5E9",
  "heroImageUrl": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&h=400&fit=crop",
  "subject": "Your infrastructure just got smarter",
  "preheader": "Say goodbye to downtime anxiety.",
  "headline": "Sleep well. We're watching your servers.",
  "body": [
    "Remember the last time your site went down at 3 AM?",
    "That panic-inducing alert that ruined your weekend?",
    "Those days are over."
  ],
  "ctaText": "Start Your Free Trial",
  "features": [
    { "title": "99.99% Uptime", "description": "SLA-backed reliability you can count on." },
    { "title": "24/7 Support", "description": "Real humans, not bots, at any hour." },
    { "title": "Bank-Grade Security", "description": "SOC2 compliant with end-to-end encryption." }
  ],
  "socialProof": [
    { "stat": "10,000+", "label": "Companies Trust Us" },
    { "stat": "99.99%", "label": "Uptime Guarantee" },
    { "stat": "< 5min", "label": "Avg Response Time" }
  ],
  "testimonial": {
    "quote": "CloudScale cut our infrastructure costs by 40% while improving performance. Best decision we made.",
    "author": "Sarah Chen",
    "role": "CTO at Fintech Co"
  }
}

IMPORTANT:
- heroImageUrl: Use a real Unsplash URL relevant to the topic.
- features: Always provide exactly 3 features.
- socialProof: Always provide exactly 3 stats.
- testimonial: Make it sound real and specific.`,
    userPrompt: `Topic: ${topic}\nType: ${type}\nBrand Name: ${existingBrand || 'Suggest one'}${projectContext?.goals?.primary ? `\nProduct Goal: ${projectContext.goals.primary}` : ''}${projectContext?.targetAudience?.demographics ? `\nTarget Audience: ${projectContext.targetAudience.demographics}` : ''}${projectContext?.targetAudience?.painPoints?.length ? `\nPain Points: ${projectContext.targetAudience.painPoints.join('; ')}` : ''}${projectContext?.industry ? `\nIndustry: ${projectContext.industry}` : ''}\n\nGenerate JSON content.`,
    priority: 'quality',
    temperature: 0.7,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    return result.data as EmailTemplateArgs;
  } catch (error) {
    logger.error('❌ Failed to parse Email AI response', { error });
    return {
      type: 'marketing',
      headline: 'Error Generating Content',
      body: 'Please try again.',
      subject: 'Error',
      brandName: 'Error',
      topic
    };
  }
}

/**
 * 🎨 Generate PREMIUM Email HTML
 */
function generateEmailHTML(args: EmailTemplateArgs & { brandColor: string }): string {
  const { 
    subject = '', preheader = '', brandName = 'Brand', brandColor, 
    headline = '', body = '', ctaText = '', ctaUrl = '#', companyAddress,
    heroImageUrl, features = [], socialProof = [], testimonial
  } = args;

  // Normalize body
  const normalizedBody = Array.isArray(body) ? body.join('\n\n') : body;
  const bodyContent = (normalizedBody || '').split(/\n\n+/).map(p => 
    `<p style="margin: 0 0 16px; font-size: 16px; line-height: 1.7; color: #374151;">${escapeHtml(p)}</p>`
  ).join('');

  // CTA Button
  const ctaButton = ctaText ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 30px auto;">
      <tr>
        <td style="border-radius: 50px; background: ${brandColor};">
          <a href="${ctaUrl}" 
             style="display: inline-block; padding: 16px 48px; font-size: 16px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 50px;">
            ${escapeHtml(ctaText)}
          </a>
        </td>
      </tr>
    </table>
  ` : '';

  // Hero Image Section
  const heroSection = heroImageUrl ? `
    <tr>
      <td style="padding: 0;">
        <img src="${heroImageUrl}" alt="Hero" width="600" style="display: block; width: 100%; height: auto; border-radius: 12px 12px 0 0;">
      </td>
    </tr>
  ` : '';

  // Features Section
  const featuresSection = features.length > 0 ? `
    <tr>
      <td style="padding: 30px 40px; background-color: #F8FAFC;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            ${features.map(f => `
              <td style="width: 33.33%; padding: 12px; text-align: center; vertical-align: top;">
                <div style="font-size: 18px; font-weight: 700; color: ${brandColor}; margin-bottom: 8px;">
                  ${escapeHtml(f.title)}
                </div>
                <div style="font-size: 13px; color: #6B7280; line-height: 1.5;">
                  ${escapeHtml(f.description)}
                </div>
              </td>
            `).join('')}
          </tr>
        </table>
      </td>
    </tr>
  ` : '';

  // Social Proof Section
  const socialProofSection = socialProof.length > 0 ? `
    <tr>
      <td style="padding: 24px 40px; background: linear-gradient(135deg, ${brandColor} 0%, ${adjustColor(brandColor, -30)} 100%);">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            ${socialProof.map(s => `
              <td style="width: 33.33%; text-align: center; padding: 8px;">
                <div style="font-size: 28px; font-weight: 800; color: #ffffff;">
                  ${escapeHtml(s.stat)}
                </div>
                <div style="font-size: 12px; color: rgba(255,255,255,0.8); text-transform: uppercase; letter-spacing: 0.5px;">
                  ${escapeHtml(s.label)}
                </div>
              </td>
            `).join('')}
          </tr>
        </table>
      </td>
    </tr>
  ` : '';

  // Testimonial Section
  const testimonialSection = testimonial ? `
    <tr>
      <td style="padding: 40px; background-color: #F8FAFC; border-top: 1px solid #E5E7EB;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td style="text-align: center;">
              <div style="font-size: 18px; font-style: italic; color: #374151; line-height: 1.6; margin-bottom: 16px;">
                "${escapeHtml(testimonial.quote)}"
              </div>
              <div style="font-size: 14px; font-weight: 700; color: #111827;">
                ${escapeHtml(testimonial.author)}
              </div>
              ${testimonial.role ? `
              <div style="font-size: 13px; color: #6B7280;">
                ${escapeHtml(testimonial.role)}
              </div>
              ` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  ` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${escapeHtml(subject)}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style>
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; padding: 20px !important; }
      .content { padding: 30px 20px !important; }
      .features td { display: block !important; width: 100% !important; padding: 16px 0 !important; }
      .stats td { display: block !important; width: 100% !important; padding: 12px 0 !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f4; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  
  <!-- Preheader (hidden preview text) -->
  <div style="display: none; max-height: 0; overflow: hidden;">
    ${escapeHtml(preheader || headline)}
    &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  
  <!-- Email Container -->
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f5f5f4;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        
        <!-- Main Content Card -->
        <table role="presentation" class="container" cellpadding="0" cellspacing="0" width="600" style="background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 24px rgba(0,0,0,0.08); overflow: hidden;">
          
          <!-- Header/Logo -->
          <tr>
            <td align="center" style="padding: 24px 40px; border-bottom: 1px solid #E5E7EB;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: ${brandColor}; letter-spacing: -0.5px;">
                ${escapeHtml(brandName)}
              </h1>
            </td>
          </tr>
          
          <!-- Hero Image -->
          ${heroSection}
          
          <!-- Main Content -->
          <tr>
            <td class="content" style="padding: 40px;">
              <h2 style="margin: 0 0 24px; font-size: 28px; font-weight: 800; color: #111827; line-height: 1.25; letter-spacing: -0.5px;">
                ${escapeHtml(headline)}
              </h2>
              
              ${bodyContent}
              
              ${ctaButton}
            </td>
          </tr>
          
          <!-- Features Section -->
          ${featuresSection}
          
          <!-- Social Proof Section -->
          ${socialProofSection}
          
          <!-- Testimonial Section -->
          ${testimonialSection}
          
          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #f5f5f4; border-top: 1px solid #e7e5e4; border-radius: 0 0 12px 12px;">
              <p style="margin: 0 0 12px; font-size: 14px; color: #a8a29e; text-align: center;">
                © ${new Date().getFullYear()} ${escapeHtml(brandName)}. All rights reserved.
              </p>
              ${companyAddress ? `
              <p style="margin: 0 0 12px; font-size: 12px; color: #a8a29e; text-align: center;">
                ${escapeHtml(companyAddress)}
              </p>` : ''}
              <p style="margin: 0; font-size: 12px; color: #a8a29e; text-align: center;">
                <a href="#" style="color: #6172f3; text-decoration: underline;">Unsubscribe</a>
                &nbsp;|&nbsp;
                <a href="#" style="color: #6172f3; text-decoration: underline;">View in browser</a>
              </p>
            </td>
          </tr>
          
        </table>
        
      </td>
    </tr>
  </table>
  
</body>
</html>`;
}

/**
 * 🎨 Adjust Color (Darken/Lighten)
 */
function adjustColor(hex: string, amount: number): string {
  let color = hex.replace('#', '');
  if (color.length === 3) {
    color = color.split('').map(c => c + c).join('');
  }
  const num = parseInt(color, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amount));
  const b = Math.min(255, Math.max(0, (num & 0x0000FF) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * 📝 HTML Escape
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
