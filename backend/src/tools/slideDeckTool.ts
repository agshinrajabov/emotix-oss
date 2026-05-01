import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🎤 SLIDE DECK GENERATOR TOOL
 */

interface Slide {
  title: string;
  content: string | string[];
  notes?: string;
  layout?: 'title' | 'content' | 'two-column' | 'image' | 'bullets';
  imageUrl?: string;
}

interface SlideDeckArgs {
  topic?: string; // 🤖 AI Generation mode
  
  title?: string;
  subtitle?: string;
  author?: string;
  date?: string;
  theme?: 'professional' | 'modern' | 'minimal' | 'dark' | 'corporate';
  slides?: Slide[];
  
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

// Color themes
const THEMES = {
  professional: {
    primary: '#2563EB',
    secondary: '#1E40AF',
    background: '#FFFFFF',
    text: '#1F2937',
    accent: '#3B82F6',
  },
  modern: {
    primary: '#6366F1',
    secondary: '#4F46E5',
    background: '#FFFFFF',
    text: '#111827',
    accent: '#818CF8',
  },
  minimal: {
    primary: '#374151',
    secondary: '#1F2937',
    background: '#FFFFFF',
    text: '#374151',
    accent: '#6B7280',
  },
  dark: {
    primary: '#3B82F6',
    secondary: '#2563EB',
    background: '#0F172A',
    text: '#F8FAFC',
    accent: '#60A5FA',
  },
  corporate: {
    primary: '#1E3A5F',
    secondary: '#0D2137',
    background: '#FFFFFF',
    text: '#1E3A5F',
    accent: '#3B82F6',
  },
};

/**
 * 🎯 Create Slide Deck (Main Entry Point)
 */
export async function executeCreateSlideDeck(args: SlideDeckArgs): Promise<{
  type: 'slide_deck';
  html: string;
  slides: {
    title: string;
    content: string;
    notes?: string;
    layout?: string;
  }[];
  totalSlides: number;
  theme: string;
}> {
  try {
    let title = args.title;
    let subtitle = args.subtitle;
    let slides = args.slides;
    const topic = args.topic;
    const wctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for slide deck
    let slideContext: GenericToolContext | null = null;
    if (wctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: wctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          slideContext = ContextBuilder.forTool('create_slide_deck', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for slide deck', {
            projectName: slideContext?.projectName,
            industry: slideContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for slide deck', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🤖 AI GENERATION MODE
    // 🎯 Use workflow context for dynamic topic if no explicit topic/slides provided
    let effectiveTopic = topic;
    if (!effectiveTopic && (!slides || slides.length === 0)) {
      const wc = args._workflowContext;
      if (wc?.taskTitle) {
        effectiveTopic = wc.taskTitle;
        logger.info('🎯 Using task title as topic from workflow context', { taskTitle: wc.taskTitle });
      }
    }
    
    if (effectiveTopic && (!slides || slides.length === 0)) {
      logger.info('🤖 AI Generation Mode: Generating slide deck from topic', { 
        topic: effectiveTopic,
        hasWorkflowContext: !!args._workflowContext,
      });
      const aiResult = await generateSlideDeckWithAI(effectiveTopic, slideContext, wctx);
      
      title = aiResult.title || effectiveTopic;
      subtitle = aiResult.subtitle;
      slides = aiResult.slides;
    }
    
    // 🛡️ Fallback defaults
    if (!slides || slides.length === 0) {
      slides = [
        { title: 'Introduction', content: ['Welcome to the presentation', 'Key topics to cover'] },
        { title: 'Main Content', content: 'This is the main content of the presentation.' },
        { title: 'Conclusion', content: ['Key takeaways', 'Next steps', 'Questions?'] },
      ];
    }
    
    title = title || 'Presentation';
    
    logger.info('🎤 Creating Slide Deck', {
      title,
      slideCount: slides.length,
      theme: args.theme || 'professional',
    });

    const theme = THEMES[args.theme || 'professional'];
    
    // Generate HTML presentation
    const html = generateSlideDeckHTML({
      title: title,
      subtitle: subtitle,
      author: args.author,
      date: args.date || new Date().toLocaleDateString(),
      theme,
      slides: slides,
    });

    // Format slides for storage
    const formattedSlides = slides.map(slide => ({
      title: slide.title,
      content: Array.isArray(slide.content) ? slide.content.join('\n') : slide.content,
      notes: slide.notes,
      layout: slide.layout || 'content',
    }));

    logger.info('✅ Slide Deck created successfully', {
      slideCount: slides.length,
      htmlLength: html.length,
    });

    return {
      type: 'slide_deck',
      html,
      slides: formattedSlides,
      totalSlides: slides.length,
      theme: args.theme || 'professional',
    };
  } catch (error) {
    logger.error('Failed to create slide deck', {
      error: error instanceof Error ? error.message : 'Unknown error',
      title: args.title || args.topic,
    });
    throw error;
  }
}

/**
 * 🤖 FULLY DYNAMIC: Generate Slide Deck Content with AI
 * AI decides everything: titles, structure, content, layout based on topic
 */
async function generateSlideDeckWithAI(topic: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<{
  title: string;
  subtitle?: string;
  author?: string;
  slides: Slide[];
}> {
  logger.info('🎤 DYNAMIC Slide Deck: AI generating fully autonomous presentation', { topic });
  
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Dynamic Slide Deck`,
    taskDescription: `Create fully customized presentation for: ${topic}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are a world-class Presentation Designer and Content Strategist.

TASK: Create a FULLY CUSTOMIZED slide deck based ENTIRELY on the given topic.
You decide EVERYTHING: the number of slides, their titles, structure, content flow, and layout.
There is NO pre-defined template - design the presentation that best suits this specific topic.

OUTPUT FORMAT (JSON):
{
  "title": "Your chosen main title",
  "subtitle": "Your chosen subtitle/tagline",
  "author": "Presentation author",
  "slides": [
    {
      "title": "Slide title you decide",
      "layout": "bullets" | "content" | "two-column",
      "content": ["Point 1", "Point 2"] OR "Paragraph text for content layout",
      "notes": "Speaker notes for presenter guidance"
    }
  ]
}

LAYOUT OPTIONS:
- "bullets": For lists of key points (content as array of strings)
- "content": For narrative paragraphs (content as single string)
- "two-column": For comparisons (use "LEFT:" and "RIGHT:" prefixes in array)

QUALITY GUIDELINES:
1. Analyze the topic deeply - what story does it need to tell?
2. Create a logical narrative flow that builds to a conclusion
3. Choose slide count based on topic complexity (typically 6-12 slides)
4. Use specific metrics, data, and examples when relevant
5. Include speaker notes that help the presenter deliver effectively
6. Vary layouts based on content type - don't use same layout repeatedly
7. Start with impact, build momentum, end with clear takeaway
8. Professional tone - no emojis in slide content
9. Each bullet point should be substantive, not generic filler
10. Content should be ready for C-suite presentation

DO NOT:
- Follow any pre-defined template
- Use generic placeholder content
- Make assumptions about company/product details unless specified in topic
- Create more slides than the topic actually needs`,
    userPrompt: `Topic: ${topic}
${projectContext?.projectName ? `Product: ${projectContext.projectName}` : ''}
${projectContext?.industry ? `Industry: ${projectContext.industry}` : ''}
${projectContext?.goals?.primary ? `Goal: ${projectContext.goals.primary}` : ''}
${projectContext?.targetAudience?.demographics ? `Audience: ${projectContext.targetAudience.demographics}` : ''}
${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}

Analyze this topic and create the IDEAL presentation for it.
- Decide the best structure and number of slides
- Choose titles that resonate with the subject matter
- Create content that tells a compelling story
- Include speaker notes for effective delivery

Make every creative decision based on what THIS topic needs.`,
    priority: 'quality',
    temperature: 0.8, // Higher for more creative freedom
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const data = result.data as any;
    
    logger.info('✅ Dynamic slide deck generated', {
      title: data.title,
      slideCount: data.slides?.length || 0,
      hasNotes: data.slides?.some((s: any) => s.notes) || false,
    });
    
    return data;
  } catch (error) {
    logger.error('❌ Failed to parse dynamic slide deck AI response', { error });
    return {
      title: topic,
      slides: [
        { title: 'Overview', content: ['Key aspects of ' + topic], notes: 'Introduce the main topic.' },
        { title: 'Details', content: 'Detailed exploration of the subject matter.', notes: 'Dive deeper into specifics.' },
        { title: 'Summary', content: ['Key takeaways', 'Next steps'], notes: 'Conclude with actionable insights.' },
      ],
    };
  }
}

/**
 * 🎨 Generate HTML Slide Deck
 */
function generateSlideDeckHTML(params: {
  title: string;
  subtitle?: string;
  author?: string;
  date: string;
  theme: typeof THEMES.professional;
  slides: Slide[];
}): string {
  const { title, subtitle, author, date, theme, slides } = params;

  // Generate each slide
  const slidesHTML = slides.map((slide, index) => 
    generateSlideHTML(slide, index, slides.length)
  ).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: ${theme.background};
      color: ${theme.text};
      line-height: 1.6;
    }
    
    .slide-container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 20px;
    }
    
    .slide {
      background: ${theme.background};
      border: 1px solid #E5E7EB;
      border-radius: 12px;
      padding: 60px;
      margin-bottom: 40px;
      min-height: 600px;
      display: flex;
      flex-direction: column;
      box-shadow: 0 4px 20px rgba(0,0,0,0.08);
      position: relative;
    }
    
    .slide-number {
      position: absolute;
      bottom: 20px;
      right: 30px;
      font-size: 14px;
      color: #9CA3AF;
    }
    
    /* Title Slide */
    .slide.title-slide {
      justify-content: center;
      align-items: center;
      text-align: center;
      background: linear-gradient(135deg, ${theme.primary} 0%, ${theme.secondary} 100%);
      color: white;
    }
    
    .slide.title-slide h1 {
      font-size: 48px;
      font-weight: 800;
      margin-bottom: 20px;
      line-height: 1.2;
    }
    
    .slide.title-slide .subtitle {
      font-size: 24px;
      opacity: 0.9;
      margin-bottom: 40px;
    }
    
    .slide.title-slide .meta {
      font-size: 16px;
      opacity: 0.8;
    }
    
    /* Content Slides */
    .slide h2 {
      font-size: 36px;
      font-weight: 700;
      color: ${theme.primary};
      margin-bottom: 40px;
      border-bottom: 3px solid ${theme.accent};
      padding-bottom: 15px;
    }
    
    .slide-content {
      flex: 1;
      font-size: 22px;
    }
    
    .slide-content p {
      margin-bottom: 20px;
    }
    
    .slide-content ul {
      list-style: none;
      padding: 0;
    }
    
    .slide-content li {
      padding: 15px 0 15px 40px;
      position: relative;
      font-size: 22px;
    }
    
    .slide-content li::before {
      content: '→';
      position: absolute;
      left: 0;
      color: ${theme.accent};
      font-weight: bold;
    }
    
    /* Two Column Layout */
    .two-column {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
    }
    
    /* Speaker Notes */
    .speaker-notes {
      margin-top: 20px;
      padding: 15px 20px;
      background: #F3F4F6;
      border-radius: 8px;
      font-size: 14px;
      color: #6B7280;
      border-left: 4px solid ${theme.accent};
    }
    
    .speaker-notes strong {
      display: block;
      margin-bottom: 8px;
      color: #374151;
    }
    
    /* Print styles */
    @media print {
      .slide {
        page-break-after: always;
        box-shadow: none;
        border: 1px solid #ddd;
      }
      .speaker-notes {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="slide-container">
    <!-- Title Slide -->
    <div class="slide title-slide">
      <h1>${escapeHtml(title)}</h1>
      ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ''}
      <p class="meta">${author ? `${escapeHtml(author)} · ` : ''}${escapeHtml(date)}</p>
    </div>
    
    <!-- Content Slides -->
    ${slidesHTML}
  </div>
</body>
</html>`;
}

/**
 * 🎨 Generate Individual Slide HTML
 */
function generateSlideHTML(
  slide: Slide, 
  index: number, 
  total: number
): string {
  const slideNumber = index + 2; // +2 because title slide is 1
  const layout = slide.layout || 'content';
  
  let contentHTML = '';
  
  if (Array.isArray(slide.content)) {
    // Bullet points
    contentHTML = `<ul>${slide.content.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  } else if (slide.content) {
    // Paragraph content or manual bullets
    const lines = slide.content.split('\n').filter(l => l.trim().length > 0);
    const hasBullets = lines.some(l => l.trim().startsWith('- ') || l.trim().startsWith('* '));
    
    if (hasBullets) {
      contentHTML = `<ul>${lines.map(l => `<li>${escapeHtml(l.trim().replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    } else {
      contentHTML = lines.map(p => `<p>${escapeHtml(p)}</p>`).join('');
    }
  } else {
    // Fallback for missing content
    contentHTML = '<p>No content provided</p>';
  }
  
  const notesHTML = slide.notes 
    ? `<div class="speaker-notes"><strong>🎯 Speaker Notes:</strong>${escapeHtml(slide.notes)}</div>` 
    : '';

  return `
    <div class="slide" data-layout="${layout}">
      <h2>${escapeHtml(slide.title)}</h2>
      <div class="slide-content ${layout === 'two-column' ? 'two-column' : ''}">
        ${contentHTML}
      </div>
      ${notesHTML}
      <div class="slide-number">${slideNumber} / ${total + 1}</div>
    </div>`;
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
