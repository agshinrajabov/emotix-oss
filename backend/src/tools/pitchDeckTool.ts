import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🎯 PITCH DECK GENERATOR TOOL
 * 
 * Creates AI-generated, fully dynamic investor pitch decks.
 * AI decides the structure, titles, and content based on the topic/company.
 */

interface PitchDeckArgs {
  // 🤖 AI Generation mode - just provide topic
  topic?: string;
  
  // Or provide specific company details
  companyName?: string;
  tagline?: string;
  problem?: string;
  solution?: string;
  
  marketSize?: {
    tam: string;
    sam: string;
    som: string;
  };
  
  businessModel?: string[];
  traction?: string[];
  
  team?: Array<{
    name: string;
    role: string;
    credential?: string;
  }>;
  
  fundingAsk?: string;
  useOfFunds?: string[];
  primaryColor?: string;
  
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

interface Slide {
  title: string;
  content: string;
  layout: 'title' | 'content' | 'stats' | 'team' | 'cta' | 'bullets';
  notes?: string;
}

/**
 * 🎯 Create Pitch Deck (Main Entry Point)
 */
export async function executeCreatePitchDeck(args: PitchDeckArgs): Promise<{
  type: 'pitch_deck';
  html: string;
  slides: { title: string; content: string; notes?: string }[];
  totalSlides: number;
}> {
  try {
    let companyName = args.companyName;
    let tagline = args.tagline;
    let slides: Slide[] = [];
    const topic = args.topic;

    // 🔧 CONTEXT ENRICHMENT: Load project context
    let pitchContext: GenericToolContext | null = null;
    if (args._workflowContext?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: args._workflowContext.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          pitchContext = ContextBuilder.forTool('create_pitch_deck', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for pitch deck', {
            projectName: pitchContext?.projectName,
            industry: pitchContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for pitch deck', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🤖 AI GENERATION MODE
    if (topic || (!args.problem && !args.solution)) {
      // 🎯 Use workflow context for dynamic topic if no explicit topic provided
      let contextTopic = topic;
      if (!contextTopic) {
        const wc = args._workflowContext;
        if (wc?.taskTitle) {
          contextTopic = wc.taskTitle;
          logger.info('🎯 Using task title as topic from workflow context', { taskTitle: wc.taskTitle });
        } else if (companyName || tagline) {
          contextTopic = `${companyName || 'Startup'} - ${tagline || 'Innovative Solution'}`;
        } else {
          contextTopic = 'Innovative Startup Pitch';
        }
      }
      
      logger.info('🤖 AI Generation Mode: Creating fully dynamic pitch deck', {
        topic: contextTopic,
        hasWorkflowContext: !!args._workflowContext,
      });

      // 📊 Emit progress: Starting AI generation (40%)
      const ctx = args._workflowContext;
      if (ctx?.workspaceId && ctx?.taskId) {
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'generating_pitch_deck',
            message: 'AI is creating investor-ready pitch deck with narrative, slides, and speaker notes...',
            percentage: 40,
            toolName: 'create_pitch_deck',
          },
        });
      }

      const aiResult = await generatePitchDeckWithAI(contextTopic, args, pitchContext);
      
      companyName = aiResult.companyName || companyName || 'Our Company';
      tagline = aiResult.tagline || tagline;
      slides = aiResult.slides || [];
    } else {
      // Traditional mode - build from provided args
      companyName = args.companyName || 'Company';
      tagline = args.tagline || '';
      slides = buildPitchSlides(args);
    }
    
    const primaryColor = args.primaryColor || '#6366F1';
    
    // Generate HTML
    const html = generatePitchDeckHTML(companyName!, tagline, slides, primaryColor);

    logger.info('✅ Pitch Deck created successfully', {
      slideCount: slides.length,
      htmlLength: html.length,
      wasAIGenerated: !!topic || (!args.problem && !args.solution),
    });

    // 📊 Emit progress: Pitch deck complete (100%)
    const ctx = args._workflowContext;
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'pitch_deck_complete',
          message: `Pitch deck created with ${slides.length} professional slides for ${companyName}`,
          percentage: 100,
          toolName: 'create_pitch_deck',
        },
      });
    }

    return {
      type: 'pitch_deck',
      html,
      slides: slides.map(s => ({ title: s.title, content: s.content, notes: s.notes, layout: s.layout || 'content' })),
      totalSlides: slides.length,
    };
  } catch (error) {
    logger.error('Failed to create Pitch Deck', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * 🤖 FULLY DYNAMIC: Generate Pitch Deck Content with AI
 */
async function generatePitchDeckWithAI(topic: string, context: PitchDeckArgs, projectContext?: GenericToolContext | null): Promise<{
  companyName: string;
  tagline: string;
  slides: Slide[];
}> {
  logger.info('🎤 DYNAMIC Pitch Deck: AI generating investor-ready presentation', { topic });
  
  // Build context from any provided args
  const contextInfo = [];
  if (context.companyName) contextInfo.push(`Company: ${context.companyName}`);
  if (context.tagline) contextInfo.push(`Tagline: ${context.tagline}`);
  if (context.problem) contextInfo.push(`Problem: ${context.problem}`);
  if (context.solution) contextInfo.push(`Solution: ${context.solution}`);
  if (context.marketSize) contextInfo.push(`Market: TAM ${context.marketSize.tam}, SAM ${context.marketSize.sam}, SOM ${context.marketSize.som}`);
  if (context.businessModel?.length) contextInfo.push(`Business Model: ${context.businessModel.join(', ')}`);
  if (context.traction?.length) contextInfo.push(`Traction: ${context.traction.join(', ')}`);
  if (context.fundingAsk) contextInfo.push(`Funding Ask: ${context.fundingAsk}`);
  
  const additionalContext = contextInfo.length > 0 
    ? `\n\nADDITIONAL CONTEXT PROVIDED:\n${contextInfo.join('\n')}`
    : '';
  
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Dynamic Pitch Deck`,
    taskDescription: `Create fully customized investor pitch for: ${topic}`,
    workspaceId: context._workflowContext?.workspaceId,
    taskId: context._workflowContext?.taskId,
    systemPrompt: `You are a world-class Pitch Deck Designer who has helped startups raise over $2B in funding.

TASK: Create a FULLY CUSTOMIZED investor pitch deck based ENTIRELY on the given topic.
You decide EVERYTHING: the narrative, slide structure, content, and flow.
There is NO pre-defined template - design the pitch that best tells this specific story.

OUTPUT FORMAT (JSON):
{
  "companyName": "Company name you determine",
  "tagline": "Compelling one-liner",
  "slides": [
    {
      "title": "Your chosen slide title",
      "layout": "title" | "content" | "stats" | "bullets" | "team" | "cta",
      "content": "Slide content (paragraph or newline-separated items for bullets/stats)",
      "notes": "Speaker notes for this slide"
    }
  ]
}

LAYOUT OPTIONS:
- "title": Opening slide with company name and tagline
- "content": Narrative paragraph (for problem, solution stories)
- "stats": Key metrics/numbers (content as newline-separated items)
- "bullets": List of key points (content as newline-separated items)
- "team": Team member profiles
- "cta": Call-to-action / ask slide

QUALITY GUIDELINES FOR PITCH DECKS:
1. Tell a compelling STORY - investors fund stories, not features
2. Lead with the pain point - make them FEEL the problem
3. Show massive market opportunity with real numbers
4. Demonstrate traction with specific metrics (users, revenue, growth %)
5. Make the business model crystal clear
6. Show competitive advantage / moat
7. End with a clear, specific ask
8. Include speaker notes that help with delivery

INVESTOR PITCH PRINCIPLES:
- First 30 seconds determines attention - start with impact
- Problem → Solution → Market → Traction → Team → Ask
- Every slide should answer "why now?" and "why us?"
- Use specific numbers: "$5.2M ARR" not "growing revenue"
- 8-12 slides is ideal for a pitch deck
- Professional tone - no emojis, no fluff
- Content should be Sequoia/a16z ready

DO NOT:
- Use generic placeholder content
- Create slides without specific data
- Make it longer than 12 slides
- Include slides that don't drive the narrative forward`,
    userPrompt: `Topic: ${topic}${additionalContext}
${projectContext?.goals?.primary ? `\nProduct Goal: ${projectContext.goals.primary}` : ''}
${projectContext?.industry ? `Industry: ${projectContext.industry}` : ''}
${projectContext?.targetAudience?.demographics ? `Target Audience: ${projectContext.targetAudience.demographics}` : ''}
${projectContext?.targetAudience?.painPoints?.length ? `Key Pain Points: ${projectContext.targetAudience.painPoints.join('; ')}` : ''}
${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}

Create a COMPELLING investor pitch deck for this.
- Design the narrative structure that works best
- Use specific metrics and data (generate realistic ones if needed)
- Include speaker notes for effective delivery
- Make it ready for a Series A pitch meeting`,
    priority: 'quality',
    temperature: 0.8,
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const data = result.data as any;
    
    logger.info('✅ Dynamic pitch deck generated', {
      companyName: data.companyName,
      slideCount: data.slides?.length || 0,
      hasNotes: data.slides?.some((s: any) => s.notes) || false,
    });
    
    return data;
  } catch (error) {
    logger.error('❌ Failed to parse dynamic pitch deck AI response', { error });
    return {
      companyName: topic,
      tagline: 'Innovative Solution',
      slides: [
        { title: topic, content: 'Revolutionary approach', layout: 'title' as const },
        { title: 'The Problem', content: 'Significant market pain point', layout: 'content' as const },
        { title: 'Our Solution', content: 'Unique approach to solving this', layout: 'content' as const },
        { title: 'The Ask', content: 'Investment opportunity', layout: 'cta' as const },
      ],
    };
  }
}

/**
 * 📊 Build Pitch Deck Slides (for non-AI mode)
 */
function buildPitchSlides(args: PitchDeckArgs): Slide[] {
  const slides: Slide[] = [];

  // 1. Title Slide
  slides.push({
    title: args.companyName || 'Company',
    content: args.tagline || '',
    layout: 'title',
  });

  // 2. Problem
  if (args.problem) {
    slides.push({
      title: 'The Problem',
      content: args.problem,
      layout: 'content',
    });
  }

  // 3. Solution
  if (args.solution) {
    slides.push({
      title: 'Our Solution',
      content: args.solution,
      layout: 'content',
    });
  }

  // 4. Market Size (if provided)
  if (args.marketSize) {
    slides.push({
      title: 'Market Opportunity',
      content: `TAM: ${args.marketSize.tam}\nSAM: ${args.marketSize.sam}\nSOM: ${args.marketSize.som}`,
      layout: 'stats',
    });
  }

  // 5. Business Model
  if (args.businessModel?.length) {
    slides.push({
      title: 'Business Model',
      content: args.businessModel.join('\n'),
      layout: 'bullets',
    });
  }

  // 6. Traction (if provided)
  if (args.traction && args.traction.length > 0) {
    slides.push({
      title: 'Traction',
      content: args.traction.join('\n'),
      layout: 'stats',
    });
  }

  // 7. Team (if provided)
  if (args.team && args.team.length > 0) {
    slides.push({
      title: 'The Team',
      content: args.team.map(t => `${t.name} - ${t.role}${t.credential ? ` (${t.credential})` : ''}`).join('\n'),
      layout: 'team',
    });
  }

  // 8. Ask (if provided)
  if (args.fundingAsk) {
    const useOfFundsText = args.useOfFunds ? '\n\n' + args.useOfFunds.join('\n') : '';
    slides.push({
      title: 'The Ask',
      content: `We're raising ${args.fundingAsk}${useOfFundsText}`,
      layout: 'cta',
    });
  }

  return slides;
}

/**
 * 🎨 Generate Pitch Deck HTML
 */
function generatePitchDeckHTML(companyName: string, tagline: string | undefined, slides: Slide[], primaryColor: string): string {
  const slidesHTML = slides.map((slide, index) => 
    generateSlideHTML(slide, index, slides.length, primaryColor)
  ).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(companyName)} - Pitch Deck</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background: #0F172A;
      color: #F8FAFC;
      line-height: 1.5;
    }
    
    .slide-container {
      max-width: 1000px;
      margin: 0 auto;
      padding: 20px;
    }
    
    .slide {
      background: linear-gradient(135deg, #1E293B 0%, #0F172A 100%);
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 60px;
      margin-bottom: 30px;
      min-height: 500px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      position: relative;
    }
    
    .slide-number {
      position: absolute;
      bottom: 20px;
      right: 30px;
      font-size: 14px;
      color: #64748B;
    }
    
    /* Title Slide */
    .slide.title-layout {
      text-align: center;
      background: linear-gradient(135deg, ${primaryColor} 0%, ${adjustColor(primaryColor, -30)} 100%);
      border: none;
    }
    
    .slide.title-layout h1 {
      font-size: 56px;
      font-weight: 800;
      margin-bottom: 20px;
    }
    
    .slide.title-layout p {
      font-size: 24px;
      opacity: 0.9;
    }
    
    /* Content Slides */
    .slide h2 {
      font-size: 36px;
      font-weight: 700;
      color: ${primaryColor};
      margin-bottom: 30px;
    }
    
    .slide-content {
      font-size: 22px;
      color: #CBD5E1;
      white-space: pre-line;
    }
    
    .slide-content ul {
      list-style: none;
      padding: 0;
    }
    
    .slide-content li {
      padding: 12px 0 12px 30px;
      position: relative;
      border-bottom: 1px solid #334155;
    }
    
    .slide-content li:last-child {
      border-bottom: none;
    }
    
    .slide-content li::before {
      content: '→';
      position: absolute;
      left: 0;
      color: ${primaryColor};
      font-weight: bold;
    }
    
    /* Stats Layout */
    .slide.stats-layout .slide-content {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    
    .stat-item {
      background: rgba(255, 255, 255, 0.05);
      padding: 20px 30px;
      border-radius: 12px;
      border-left: 4px solid ${primaryColor};
      font-size: 20px;
    }
    
    /* CTA Layout */
    .slide.cta-layout {
      text-align: center;
      background: linear-gradient(135deg, ${primaryColor}20 0%, #0F172A 100%);
    }
    
    .slide.cta-layout h2 {
      font-size: 48px;
    }
    
    /* Speaker Notes */
    .speaker-notes {
      margin-top: 30px;
      padding: 15px 20px;
      background: rgba(255, 255, 255, 0.03);
      border-radius: 8px;
      font-size: 14px;
      color: #64748B;
      border-left: 3px solid ${primaryColor}50;
    }
    
    .speaker-notes strong {
      display: block;
      margin-bottom: 5px;
      color: #94A3B8;
    }
    
    @media print {
      .slide {
        page-break-after: always;
        border: 1px solid #ccc;
      }
      .speaker-notes {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="slide-container">
    ${slidesHTML}
  </div>
</body>
</html>`;
}

/**
 * 🎨 Generate Individual Slide HTML
 */
function generateSlideHTML(slide: Slide, index: number, total: number, primaryColor: string): string {
  const layoutClass = `${slide.layout}-layout`;
  
  let contentHTML = '';
  
  const safeContent = slide.content || '';
  const safeTitle = slide.title || '';

  if (slide.layout === 'title') {
    contentHTML = `
      <h1>${escapeHtml(safeTitle)}</h1>
      <p>${escapeHtml(safeContent)}</p>
    `;
  } else if (slide.layout === 'stats') {
    const items = safeContent.split('\n').filter(Boolean);
    contentHTML = `
      <h2>${escapeHtml(safeTitle)}</h2>
      <div class="slide-content">
        ${items.map(item => `<div class="stat-item">${escapeHtml(item)}</div>`).join('')}
      </div>
    `;
  } else if (slide.layout === 'bullets') {
    const items = safeContent.split('\n').filter(Boolean);
    contentHTML = `
      <h2>${escapeHtml(safeTitle)}</h2>
      <div class="slide-content">
        <ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </div>
    `;
  } else {
    contentHTML = `
      <h2>${escapeHtml(safeTitle)}</h2>
      <div class="slide-content">${escapeHtml(safeContent)}</div>
    `;
  }
  
  const notesHTML = slide.notes 
    ? `<div class="speaker-notes"><strong>Speaker Notes:</strong>${escapeHtml(slide.notes)}</div>`
    : '';

  return `
    <div class="slide ${layoutClass}">
      ${contentHTML}
      ${notesHTML}
      <div class="slide-number">${index + 1} / ${total}</div>
    </div>
  `;
}

/**
 * 📝 Utilities
 */
function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function adjustColor(hex: string | null | undefined, amount: number): string {
  if (!hex) return '#6366F1'; // Default indigo if null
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
