/**
 * Persona Creation Tool
 *
 * Creates professional UX personas based on user research data.
 * Generates structured persona documents with demographics, goals, behaviors, and pain points.
 *
 * NEW: If minimal input provided (no goals/frustrations/behaviors), uses AI to generate realistic persona.
 *
 * Output: Structured JSON with complete persona profile.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';


interface PersonaGoal {
  goal: string;
  priority: 'high' | 'medium' | 'low';
  motivation: string;
}

interface PersonaFrustration {
  frustration: string;
  severity: 'critical' | 'major' | 'minor';
  context: string;
}

interface PersonaBehavior {
  behavior: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'occasionally';
  context: string;
}

interface PersonaQuote {
  quote: string;
  context: string;
}

interface PersonaArgs {
  name: string;
  age: number;
  occupation: string;
  location: string;
  bio: string;
  avatar?: string;
  demographics: {
    education: string;
    income: string;
    familyStatus: string;
    techSavviness: 'low' | 'medium' | 'high' | 'expert';
  };
  goals: PersonaGoal[];
  frustrations: PersonaFrustration[];
  behaviors: PersonaBehavior[];
  quotes: PersonaQuote[];
  brands?: string[];
  tools?: string[];
  personalityTraits?: string[];
  dayInLife?: string;
  scenario?: string;
  // Emotional depth
  fears?: string[];
  aspirations?: string[];
  petPeeves?: string[];
  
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

export interface PersonaResult {
  type: 'persona';
  persona: {
    // Basic Info
    name: string;
    age: number;
    occupation: string;
    location: string;
    bio: string;
    avatar: string;
    
    // Demographics
    demographics: {
      education: string;
      income: string;
      familyStatus: string;
      techSavviness: string;
      techSavvinessLevel: number; // 1-4
    };
    
    // Goals & Motivations
    goals: Array<{
      goal: string;
      priority: string;
      priorityLevel: number; // 1-3
      motivation: string;
    }>;
    
    // Pain Points & Frustrations
    frustrations: Array<{
      frustration: string;
      severity: string;
      severityLevel: number; // 1-3
      context: string;
    }>;
    
    // Behaviors & Habits
    behaviors: Array<{
      behavior: string;
      frequency: string;
      frequencyLevel: number; // 1-4
      context: string;
    }>;
    
    // Quotes & Voice
    quotes: Array<{
      quote: string;
      context: string;
    }>;
    
    // Brand & Tool Affinities
    brands: string[];
    tools: string[];
    
    // Personality
    personalityTraits: string[];
    
    // Scenarios
    dayInLife: string;
    scenario: string;
    
    // Emotional Depth
    fears: string[];
    aspirations: string[];
    petPeeves: string[];
  };
  
  // Summary Statistics
  statistics: {
    totalGoals: number;
    highPriorityGoals: number;
    totalFrustrations: number;
    criticalFrustrations: number;
    totalBehaviors: number;
    dailyBehaviors: number;
  };
}

const TECH_SAVVINESS_LEVELS: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
  expert: 4,
};

const PRIORITY_LEVELS: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const SEVERITY_LEVELS: Record<string, number> = {
  minor: 1,
  major: 2,
  critical: 3,
};

const FREQUENCY_LEVELS: Record<string, number> = {
  occasionally: 1,
  monthly: 2,
  weekly: 3,
  daily: 4,
};

/**
 * Generate a placeholder avatar URL based on persona characteristics
 */
function generateAvatarUrl(name: string, age: number): string {
  // Use DiceBear API for consistent, professional avatars
  const seed = `${name}-${age}`;
  return `https://api.dicebear.com/7.x/personas/svg?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`;
}

/**
 * Execute persona creation
 */
export async function executeCreatePersona(args: PersonaArgs): Promise<PersonaResult> {
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;

  // 🔧 CONTEXT ENRICHMENT: Load project context for persona-aware generation
  let personaContext: GenericToolContext | null = null;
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
        personaContext = ContextBuilder.forTool('create_persona', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for persona', {
          projectName: personaContext?.projectName,
          industry: personaContext?.industry,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for persona', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  // 🛡️ PRODUCTION FIX: Validate required args with defaults
  let name = args.name || 'Anonymous User';
  let age = args.age || 30;
  let occupation = args.occupation || 'Professional';
  let location = args.location || 'Unknown';
  let bio = args.bio || 'User persona description not provided';
  let goals = args.goals || [];
  let frustrations = args.frustrations || [];
  let behaviors = args.behaviors || [];
  let quotes = args.quotes || [];
  let demographics = args.demographics || {
    education: 'Not specified',
    income: 'Not specified',
    familyStatus: 'Not specified',
    techSavviness: 'medium' as const,
  };

  // 🤖 AI GENERATION MODE: If minimal input provided, generate persona with AI
  const needsAIGeneration = goals.length < 2 || frustrations.length < 2 || behaviors.length < 2;
  
  if (needsAIGeneration) {
    logger.info('🤖 AI Generation Mode: Generating persona with AI', {
      hasGoals: goals.length,
      hasFrustrations: frustrations.length,
      hasBehaviors: behaviors.length,
      productDescription: (args as any).productDescription?.substring(0, 50) || 'Not provided',
      hasWorkflowContext: !!ctx,
    });

    // 🎯 DYNAMIC: Use workflow context for product context
    const productContext = (args as any).productDescription ||
      (args as any).productContext ||
      ctx?.taskTitle ||
      ctx?.projectName ||
      'a digital product';

    // 📊 Emit progress: Starting AI generation
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'generating_persona',
          message: 'AI is crafting a realistic user persona...',
          percentage: 40,
          toolName: 'create_persona',
        },
      });
    }

    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Generate User Persona',
      taskDescription: `Create a detailed user persona for ${productContext}`,
      workspaceId: ctx?.workspaceId,
      taskId: ctx?.taskId,
      systemPrompt: `You are a master UX researcher and character creator. Generate a HYPER-REALISTIC user persona that feels like a REAL person you could meet.

═══════════════════════════════════════
PERSONA CREATION REQUIREMENTS
═══════════════════════════════════════

📋 BASIC PROFILE:
- Full name (diverse cultural backgrounds - not just Western names)
- Age: 22-58 (realistic for the product)
- Specific job title at a specific type of company
- Location with context (city + environment)

📖 BIO:
- 1 sentence (max 20 words) — role, age, key context

🎯 GOALS (3-4 goals, concise items max 10 words each):
- Mix of high/medium/low priority
- Include both professional AND personal goals
- Each with genuine motivation ("Why this matters to me")

💔 FRUSTRATIONS (3-4 pain points, concise items max 10 words each):
- Mix of critical/major/minor severity
- Include emotional context ("This makes me feel...")
- Be SPECIFIC, not generic

📅 BEHAVIORS (3-4 behaviors with metrics, 1 line each, max 15 words):
- Mix of frequencies (daily/weekly/monthly/occasionally)
- Each behavior MUST have a measurable metric (hours, frequency, amount, percentage)

💬 QUOTES (2-3 quotes max):
- Keep most impactful emotional tones
- Natural speech (contractions, fillers)

🌟 DAY IN THE LIFE:
- 2-3 key timestamps only (time + activity, max 5 words each)
- Example: "6:30 AM - Quick gym session", "9:00 AM - Team standup", "10:00 PM - Reading in bed"

🏷️ BRAND & TOOL PREFERENCES:
- brands: 3-5 brands they use/trust (Apple, Nike, Spotify, etc.)
- tools: 3-5 software/apps they use daily (Slack, Notion, etc.)

💭 EMOTIONAL DEPTH:
- Include their fears and anxieties
- Hidden aspirations they might not openly admit
- Pet peeves that trigger frustration
- What genuinely makes them happy

OUTPUT FORMAT (JSON):
{
  "name": "Full Name",
  "age": 32,
  "occupation": "Specific Job Title at Company Type",
  "location": "City, Country",
  "bio": "1 sentence (max 20 words) — role, age, key context",
  "demographics": {
    "education": "Degree + field",
    "income": "$X,XXX - $X,XXX annually",
    "familyStatus": "Married/Single + context",
    "techSavviness": "low|medium|high|expert"
  },
  "goals": [
    {"goal": "Specific goal", "priority": "high|medium|low", "motivation": "Why this matters deeply to me"}
  ],
  "frustrations": [
    {"frustration": "Specific pain point", "severity": "critical|major|minor", "context": "When this happens and how it feels"}
  ],
  "behaviors": [
    {"behavior": "What I do", "frequency": "daily|weekly|monthly|occasionally", "context": "Where and why"}
  ],
  "quotes": [
    {"quote": "Natural speech with personality", "context": "Situation"}
  ],
  "personalityTraits": ["trait1", "trait2", "trait3", "trait4"],
  "brands": ["Brand1", "Brand2", "Brand3"],
  "tools": ["Tool1", "Tool2", "Tool3"],
  "dayInLife": "2-3 key timestamps: '6:30 AM - Quick gym session', '9:00 AM - Team standup'",
  "fears": ["Specific fear 1", "Fear 2"],
  "aspirations": ["Dream 1", "Dream 2"],
  "petPeeves": ["Annoyance 1", "Annoyance 2"]
}

REMEMBER: This is a REAL person with real depth. Make them interesting and relatable!

═══════════════════════════════════════
EXCELLENCE CHECKLIST (all items REQUIRED for quality output):
═══════════════════════════════════════
✅ ALL demographics with SPECIFIC values (income as dollar range like "$65,000-$80,000", NOT "middle income")
✅ 3-4 goals (concise, max 10 words each) with a mix of high/medium/low priorities
✅ 3-4 frustrations (concise, max 10 words each) with emotional context
✅ 3-4 behaviors EACH with a measurable metric (1 line, max 15 words)
✅ 2-3 quotes with most impactful emotional tones
✅ dayInLife: 2-3 key timestamps only (time + activity, max 5 words each)
✅ bio: 1 sentence, max 20 words
✅ 2+ fears, 2+ aspirations, 2+ petPeeves — all populated, never empty
✅ personalityTraits: exactly 4 traits
✅ brands: 3-5 specific brands, tools: 3-5 specific tools`,
      userPrompt: `Create a deeply realistic user persona for: ${productContext}

🎲 UNIQUENESS REQUIREMENTS (CRITICAL):
- Generate a UNIQUE name from diverse cultural backgrounds (Asian, Latin American, Eastern European, African, Middle Eastern names - NOT just Western)
- Random age between 22-58 (use variety, seed hint: ${Date.now() % 100})
- Avoid generic names like "Maya", "Sarah", "John", "Michael" or placeholder-sounding names
- Avoid generic occupations like "Marketing Manager" - be SPECIFIC (e.g., "Senior Growth Lead at Series B Fintech", "Freelance Motion Designer", "Operations Coordinator at Healthcare Startup")

Task Context: ${ctx?.taskTitle || 'General product design'}
Project: ${ctx?.projectName || productContext}
${personaContext?.industry ? `Industry: ${personaContext.industry}` : ''}
${personaContext?.targetAudience?.demographics ? `Target Demographics: ${personaContext.targetAudience.demographics}` : ''}
${personaContext?.targetAudience?.painPoints?.length ? `Known Pain Points: ${personaContext.targetAudience.painPoints.join('; ')}` : ''}
${personaContext?.goals?.primary ? `Product Goal: ${personaContext.goals.primary}` : ''}
${personaContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(personaContext.completedInsights) : ''}

Additional context:
- Name hint: ${name !== 'Anonymous User' ? name : 'Generate a diverse, realistic name - DO NOT use common placeholder names'}
- Occupation hint: ${occupation !== 'Professional' ? occupation : 'Generate a SPECIFIC occupation relevant to this product'}
- Create someone who would genuinely USE and CARE about this product
- Include both their positive experiences AND frustrations

Generate a complete, humanized persona in JSON format.`,

      jsonMode: true,
      priority: 'quality',
      temperature: 0.85,
    });


    try {
      const repairResult = JSONRepair.repairAndParse(aiResponse.content);
      if (repairResult.success && repairResult.data) {
        const generated = repairResult.data;
        
        // Merge AI-generated data with any provided data
        name = generated.name || name;
        age = generated.age || age;
        occupation = generated.occupation || occupation;
        location = generated.location || location;
        bio = generated.bio || bio;
        goals = generated.goals || goals;
        frustrations = generated.frustrations || frustrations;
        behaviors = generated.behaviors || behaviors;
        quotes = generated.quotes || quotes;
        
        if (generated.demographics) {
          demographics = {
            education: generated.demographics.education || demographics.education,
            income: generated.demographics.income || demographics.income,
            familyStatus: generated.demographics.familyStatus || demographics.familyStatus,
            techSavviness: generated.demographics.techSavviness || demographics.techSavviness,
          };
        }

        // 🚀 ENHANCED: Capture all new AI-generated fields
        if (generated.personalityTraits) {
          (args as any).personalityTraits = generated.personalityTraits;
        }
        if (generated.brands) {
          (args as any).brands = generated.brands;
        }
        if (generated.tools) {
          (args as any).tools = generated.tools;
        }
        if (generated.dayInLife) {
          (args as any).dayInLife = generated.dayInLife;
        }
        if (generated.scenario || generated.dayInLife) {
          (args as any).scenario = generated.scenario || generated.dayInLife;
        }
        // 🚀 NEW: Capture emotional depth fields
        if (generated.fears) {
          (args as any).fears = generated.fears;
        }
        if (generated.aspirations) {
          (args as any).aspirations = generated.aspirations;
        }
        if (generated.petPeeves) {
          (args as any).petPeeves = generated.petPeeves;
        }

        logger.info('✅ AI Generated persona data', {
          name,
          goalsCount: goals.length,
          frustrationsCount: frustrations.length,
          behaviorsCount: behaviors.length,
          hasBrands: !!(generated.brands),
          hasTools: !!(generated.tools),
          hasDayInLife: !!(generated.dayInLife),
        });

        // 📊 Emit progress: Persona generated
        if (ctx?.workspaceId && ctx?.taskId) {
          emitToWorkspace(ctx.workspaceId, 'task_progress', {
            taskId: ctx.taskId,
            progress: {
              stage: 'persona_generated',
              message: `Persona "${name}" created with ${goals.length} goals and ${frustrations.length} pain points`,
              percentage: 90,
              toolName: 'create_persona',
            },
          });
        }
      }

    } catch (parseError) {
      logger.error('❌ Failed to parse AI-generated persona', {
        error: parseError instanceof Error ? parseError.message : 'Unknown',
        content: aiResponse.content?.substring(0, 200),
      });
      throw new Error('Failed to generate persona with AI. Please provide complete persona data manually.');
    }
  }

  logger.info('👤 Creating User Persona', {
    name: name,
    occupation: occupation,
    goalsCount: goals.length,
    frustrationsCount: frustrations.length,
    aiGenerated: needsAIGeneration,
  });

  // Validate minimum requirements (should now pass after AI generation)
  if (goals.length < 2) {
    throw new Error('Persona requires at least 2 goals to be meaningful.');
  }
  if (frustrations.length < 2) {
    throw new Error('Persona requires at least 2 frustrations/pain points.');
  }
  if (behaviors.length < 2) {
    throw new Error('Persona requires at least 2 behaviors.');
  }


  // Build enriched goals
  const enrichedGoals = goals.map((g) => ({
    goal: g.goal,
    priority: g.priority,
    priorityLevel: PRIORITY_LEVELS[g.priority] || 2,
    motivation: g.motivation,
  }));


  // Build enriched frustrations
  const enrichedFrustrations = frustrations.map((f) => ({

    frustration: f.frustration,
    severity: f.severity,
    severityLevel: SEVERITY_LEVELS[f.severity] || 2,
    context: f.context,
  }));

  // Build enriched behaviors
  const enrichedBehaviors = behaviors.map((b) => ({

    behavior: b.behavior,
    frequency: b.frequency,
    frequencyLevel: FREQUENCY_LEVELS[b.frequency] || 2,
    context: b.context,
  }));

  // Calculate statistics
  const statistics = {
    totalGoals: enrichedGoals.length,
    highPriorityGoals: enrichedGoals.filter((g) => g.priority === 'high').length,
    totalFrustrations: enrichedFrustrations.length,
    criticalFrustrations: enrichedFrustrations.filter((f) => f.severity === 'critical').length,
    totalBehaviors: enrichedBehaviors.length,
    dailyBehaviors: enrichedBehaviors.filter((b) => b.frequency === 'daily').length,
  };

  const result: PersonaResult = {
    type: 'persona',
    persona: {
      name: name,
      age: age,
      occupation: occupation,
      location: location,
      bio: bio,
      avatar: args.avatar || generateAvatarUrl(name, age),
      demographics: {
        education: demographics.education,
        income: demographics.income,
        familyStatus: demographics.familyStatus,
        techSavviness: demographics.techSavviness,
        techSavvinessLevel: TECH_SAVVINESS_LEVELS[demographics.techSavviness] || 2,
      },
      goals: enrichedGoals,
      frustrations: enrichedFrustrations,
      behaviors: enrichedBehaviors,
      quotes: quotes,
      brands: args.brands || [],
      tools: args.tools || [],
      personalityTraits: args.personalityTraits || [],
      dayInLife: args.dayInLife || '',
      scenario: args.scenario || '',
      // 🚀 NEW: Emotional depth fields
      fears: args.fears || [],
      aspirations: args.aspirations || [],
      petPeeves: args.petPeeves || [],
    },

    statistics,
  };


  logger.info('✅ User Persona created successfully', {
    name: name,

    totalGoals: statistics.totalGoals,
    totalFrustrations: statistics.totalFrustrations,
    totalBehaviors: statistics.totalBehaviors,
  });

  return result;
}

