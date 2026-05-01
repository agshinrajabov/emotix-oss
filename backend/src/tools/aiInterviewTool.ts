import { logger } from '../config/logger';
import { JSONRepair } from '../utils/jsonRepair';
import { PlanConfigService } from '../services/PlanConfigService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type InterviewToolContext } from '../services/ContextBuilder';

/**
 * Get tracking context for cost tracking
 * Fetches task and agent context from AgentOrchestrator
 */
function getTrackingContext(): { workspaceId?: string; agentId?: string; taskId?: string } {
  try {
    // Dynamic import to avoid circular dependency
    const { AgentOrchestrator } = require('../services/AgentOrchestrator');
    
    // Find current task by looking through all agent contexts
    for (const [agentId, task] of AgentOrchestrator.currentTaskContext.entries()) {
      if (task && task.project?.workspace?.id) {
        return {
          workspaceId: task.project.workspace.id,
          agentId: AgentOrchestrator.currentAgentContext.get(task.id) || agentId,
          taskId: task.id,
        };
      }
    }
    return {};
  } catch (error) {
    logger.warn('⚠️ Could not get tracking context for tool', { error: error instanceof Error ? error.message : 'Unknown' });
    return {};
  }
}

const SYNTHETIC_DISCLAIMER = {
  short: 'AI-Simulated Research Persona',
  full: 'This interview was conducted with an AI-generated synthetic persona. Responses represent plausible user perspectives based on the persona profile, not real human feedback. Use these insights as hypotheses to validate with real users.',
  badge: '[Synthetic Persona]',
};

/**
 * AI Interview Tool - Conduct interviews with AI-simulated participants
 *
 * This tool creates synthetic user interviews with AI participants who:
 * - Match the specified persona (age, background, context, pain points)
 * - Respond authentically (both positive AND negative feedback)
 * - Behave like plausible users (hesitations, emotions, detailed stories)
 * - Provide actionable hypotheses for UX research validation
 *
 * IMPORTANT: All output is clearly marked as AI-simulated, not real human research.
 */

interface InterviewArgs {
  persona: string;
  topic: string;
  interviewStyle: 'structured' | 'conversational';
  questionCount?: number;
  participantCount?: number; // Number of people to interview (default: 3)
  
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

interface InterviewParticipant {
  name: string;
  age: number;
  occupation: string;
  background: string;
  personality: string;
  currentSituation: string;
  painPoints: string[];
  motivations: string[];
  isSynthetic?: boolean;
  disclaimer?: string;
}

interface InterviewResult {
  participant: InterviewParticipant;
  transcript: Array<{ speaker: string; message: string; timestamp: string }>;
  keyInsights: string[];
  quotes: string[];
  sentimentAnalysis: {
    overall: 'positive' | 'negative' | 'neutral' | 'mixed';
    painPoints: string[];
    satisfactions: string[];
  };
  recommendations: string[];
}

/**
 * Generate a realistic participant based on persona description
 * @param projectContext - Optional structured project context for demographic-accurate participants
 */
async function generateParticipant(
  personaDescription: string,
  projectContext?: InterviewToolContext,
): Promise<InterviewParticipant> {
  const trackingContext = getTrackingContext();

  // Build demographic-informed context for participant generation
  let demographicGuidance = '';
  if (projectContext?.targetAudience) {
    const ta = projectContext.targetAudience;
    const parts: string[] = [];
    if (ta.demographics) parts.push(`Target Demographics: ${ta.demographics}`);
    if (ta.userPersonas?.length) parts.push(`User Personas: ${ta.userPersonas.join(', ')}`);
    if (ta.marketSize) parts.push(`Market: ${ta.marketSize}`);
    if (ta.painPoints?.length) parts.push(`Known Pain Points: ${ta.painPoints.join('; ')}`);
    if (parts.length > 0) {
      demographicGuidance = `\n\n═══════════════════════════════════════
PROJECT TARGET AUDIENCE (match participant to these demographics)
═══════════════════════════════════════
${parts.join('\n')}\n`;
    }
  }

  let competitorAwareness = '';
  if (projectContext?.competitors) {
    const comp = projectContext.competitors;
    if (comp.competitors?.length) {
      competitorAwareness = `\n\n🏆 COMPETITOR AWARENESS (this participant should realistically know some of these):
Competitors in the market: ${comp.competitors.join(', ')}
${comp.differentiators ? `Our differentiator: ${comp.differentiators}` : ''}
Give the participant realistic opinions about 1-2 of these competitors.\n`;
    }
  }

  // ✅ UnifiedAIService - Enhanced participant generation for human-like interviews
  const aiResponse = await UnifiedAIService.complete({
    taskTitle: 'Generate interview participant',
    taskDescription: `Create realistic participant for: ${personaDescription.substring(0, 100)}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are a master character creator for UX research. Create a HYPER-REALISTIC, deeply detailed participant profile that feels like a REAL person.
${demographicGuidance}${competitorAwareness}

═══════════════════════════════════════
CRITICAL REQUIREMENTS FOR AUTHENTICITY
═══════════════════════════════════════

📋 BASIC PROFILE:
- Generate a realistic full name (diverse cultural backgrounds)
- Age between 22-65 (appropriate for persona)
- Specific job title (not just "Manager" but "Digital Marketing Manager at a mid-size agency")
- Location context (city, work environment)

📖 BACKGROUND STORY (Make them REAL):
- Brief life story that explains how they got here
- Educational background and career path
- What shaped their current perspectives
- A defining experience that affects their views

🎭 PERSONALITY TYPE (Pick ONE and be consistent):
- ENTHUSIAST: Optimistic, talkative, shares many details, uses exclamations
- SKEPTIC: Critical, analytical, questions claims, provides counterexamples
- PRAGMATIST: Direct, efficient, focused on results, time-conscious
- STORYTELLER: Uses anecdotes, relates everything to personal experience
- MINIMALIST: Brief answers, introverted, needs prompting for details

💔 PAIN POINTS (5-7 specific ones):
- Real frustrations, not generic complaints
- Include emotional context ("This makes me feel...")
- Include workarounds they've developed
- Mention times they almost gave up or switched products

✨ MOTIVATIONS & DREAMS:
- What they hope to achieve with the product
- How success would change their life
- Hidden desires they might not openly admit

🗣️ COMMUNICATION STYLE:
- How they typically express frustration
- How they give feedback (direct vs. diplomatic)
- Whether they use humor, sarcasm, or stay serious

OUTPUT FORMAT: JSON with these exact fields:
{
  "name": "Full Name",
  "age": 32,
  "occupation": "Specific Job Title at Company Type",
  "background": "2-3 sentences about their life story and how they got here",
  "personality": "PERSONALITY_TYPE: 1-2 sentences describing how this affects their communication",
  "currentSituation": "What's happening in their life right now that's relevant",
  "painPoints": ["Specific pain 1 with emotional context", "Pain 2...", ...],
  "motivations": ["Motivation 1", "Motivation 2", ...]
}

Remember: This person will be INTERVIEWED. Make them interesting to talk to!`,
    userPrompt: `Create a deeply realistic participant for this persona:

${personaDescription}

Remember: Give them a rich backstory, clear personality type, and specific pain points with emotional context. They should feel like someone you could actually meet and interview.`,
    priority: 'quality', // 🚀 ENHANCED: Use quality for richer participants
    temperature: 0.85,
    jsonMode: true,
  });


  // 🛡️ PRODUCTION: Use JSONRepair for robust participant parsing
  const content = aiResponse.content;
  if (!content) {
    throw new Error('Failed to generate participant');
  }

  const repairResult = JSONRepair.repairAndParse(content);
  if (!repairResult.success) {
    logger.error('❌ Failed to parse participant JSON after repair', {
      strategies: repairResult.strategies,
      contentPreview: content.substring(0, 200),
    });
    throw new Error('Failed to parse participant data');
  }

  const participant = repairResult.data as InterviewParticipant;

  // 🛡️ PRODUCTION FIX: Validate parsed participant data structure
  if (!participant || typeof participant !== 'object') {
    logger.error('❌ Parsed participant data is not an object', {
      dataType: typeof participant,
      dataPreview: JSON.stringify(participant).substring(0, 200),
    });
    throw new Error('Invalid participant data structure');
  }

  // Ensure required properties exist with defaults
  if (!participant.name || typeof participant.name !== 'string') {
    logger.debug('Participant name missing or invalid, using default', {
      hasName: !!participant.name,
      nameType: typeof participant.name,
    });
    participant.name = 'Participant';
  }

  if (!participant.occupation || typeof participant.occupation !== 'string') {
    participant.occupation = 'User';
  }
  
  // Tag as synthetic persona
  participant.isSynthetic = true;
  participant.disclaimer = SYNTHETIC_DISCLAIMER.full;

  logger.info('✅ AI Participant generated (synthetic)', {
    name: participant.name,
    persona: personaDescription.substring(0, 50),
  });

  return participant;
}

/**
 * Conduct structured interview (predefined questions)
 * @param projectContext - Optional structured project context for goal-driven questions
 */
async function conductStructuredInterview(
  participant: InterviewParticipant,
  topic: string,
  questionCount: number,
  projectContext?: InterviewToolContext,
): Promise<Array<{ speaker: string; message: string; timestamp: string }>> {
  const transcript: Array<{ speaker: string; message: string; timestamp: string }> = [];

  const trackingContext = getTrackingContext();

  // Build goal-driven question guidance
  let goalGuidance = '';
  if (projectContext?.goals) {
    const g = projectContext.goals;
    const parts: string[] = [];
    if (g.primary) parts.push(`Primary Goal: ${g.primary}`);
    if (g.secondary?.length) parts.push(`Secondary Goals: ${g.secondary.join(', ')}`);
    if (g.successMetrics?.length) parts.push(`Success Metrics: ${g.successMetrics.join(', ')}`);
    if (parts.length > 0) {
      goalGuidance = `\n\nPROJECT GOALS (design questions that probe whether the product's value proposition resonates):
${parts.join('\n')}
- Include at least 2 questions that directly relate to these goals`;
    }
  }

  let competitorGuidance = '';
  if (projectContext?.competitors) {
    const comp = projectContext.competitors;
    const parts: string[] = [];
    if (comp.competitors?.length) parts.push(`Known Competitors: ${comp.competitors.join(', ')}`);
    if (comp.differentiators) parts.push(`Our Differentiator: ${comp.differentiators}`);
    if (parts.length > 0) {
      competitorGuidance = `\n\nCOMPETITOR CONTEXT (include at least 2 questions derived from competitor differentiators):
${parts.join('\n')}
- Ask about their experience with competitor products
- Probe what would make them switch`;
    }
  }

  // ✅ UnifiedAIService - Cost-optimized question generation
  const aiResponse = await UnifiedAIService.complete({
    taskTitle: 'Generate interview questions',
    taskDescription: `Generate ${questionCount} questions about: ${topic}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are an expert UX researcher creating interview questions.

TASK: Generate exactly ${questionCount} open-ended interview questions about: ${topic}

REQUIREMENTS:
- Questions must be open-ended (not yes/no)
- Follow a logical flow (general → specific)
- Encourage storytelling
- Probe for pain points and motivations
- Be natural and conversational
${goalGuidance}${competitorGuidance}

CRITICAL OUTPUT FORMAT:
Return ONLY a JSON array of question strings.
Example: ["Question 1?", "Question 2?", "Question 3?"]

❌ DO NOT return an object like {"questions": [...]}.
❌ DO NOT return any other keys like "keyFindings", "charts", "recommendations".
✅ RETURN ONLY THE ARRAY: ["q1", "q2", ...]`,
    userPrompt: `Generate exactly ${questionCount} interview questions as a JSON array of strings about: ${topic}`,
    priority: 'cost',
    temperature: 0.7,
    jsonMode: true,
  });

  // 🛡️ PRODUCTION: Use JSONRepair for robust questions parsing
  const questionsContent = aiResponse.content;
  let questions: string[] = [];

  try {
    if (questionsContent) {
      const questionsRepairResult = JSONRepair.repairAndParse(questionsContent);
      
      if (questionsRepairResult.success) {
        const parsedData = questionsRepairResult.data;

        if (Array.isArray(parsedData)) {
          // Ideal case: Direct array
          questions = parsedData.filter(q => typeof q === 'string' && q.trim().length > 0);
        } else if (parsedData && typeof parsedData === 'object') {
          // Object wrapper case
          // Try to find any array property that looks like questions
          const possibleArrays = Object.values(parsedData).filter(val => Array.isArray(val));
          
          for (const arr of possibleArrays) {
            const validStrings = (arr as any[]).filter(item => typeof item === 'string' && item.includes('?'));
            if (validStrings.length > 0) {
              questions = validStrings;
              break;
            }
          }

          // If still no questions, check if the object itself has question-like formatting (unlikely but possible with weird AI output)
          if (questions.length === 0) {
             logger.warn('⚠️ Could not find questions array in object, checking keys/values', { keys: Object.keys(parsedData) });
          }
        }
      }
    }
  } catch (parseError) {
    logger.error('❌ Error parsing questions', { error: parseError });
  }

  // 🛡️ FINAL FALLBACK: If no questions generated, create default ones based on topic
  if (!questions || questions.length === 0) {
    logger.warn('⚠️ No valid questions generated by AI, using fallback questions', { topic });
    questions = [
      `Can you tell me about your experience with ${topic}?`,
      `What are the biggest challenges you face regarding ${topic}?`,
      `How do you currently handle ${topic} in your daily work?`,
      `What features or improvements would make ${topic} easier for you?`,
      `Is there anything else you'd like to share about ${topic}?`
    ].slice(0, questionCount);
  }

  // Ensure we respect the requested count
  if (questions.length > questionCount) {
    questions = questions.slice(0, questionCount);
  }

  // Conduct interview: Ask each question and get participant's response
  // 🔄 Adaptive follow-up tracking
  const MAX_FOLLOW_UPS = 2; // Cap follow-ups per interview to control token costs
  let followUpCount = 0;

  for (let questionIndex = 0; questionIndex < questions.length; questionIndex++) {
    const question = questions[questionIndex];
    const timestamp = new Date().toISOString();
    
    // 🔥 PRODUCTION: Emit progress for UI updates
    const progressPercent = Math.round(((questionIndex + 1) / questions.length) * 100);
    if (trackingContext.taskId && trackingContext.workspaceId) {
      try {
        const { WebSocketService } = require('../websocket/WebSocketService');
        WebSocketService.emitTaskProgress(trackingContext.workspaceId, {
          taskId: trackingContext.taskId,
          agentId: trackingContext.agentId,
          progress: {
            stage: 'interview_in_progress',
            message: `Interview question ${questionIndex + 1}/${questions.length}: ${question.substring(0, 50)}...`,
            percentage: progressPercent,
            current: questionIndex + 1,
            total: questions.length,
            toolName: 'conduct_ai_interview',
            deliverableCount: 0, // Will be 1 when complete
            type: 'info',
          },
        });
      } catch (wsError) {
        logger.warn('⚠️ Could not emit progress event', { 
          error: wsError instanceof Error ? wsError.message : 'Unknown' 
        });
      }
    }

    // Interviewer asks question
    transcript.push({
      speaker: 'Interviewer',
      message: question,
      timestamp,
    });

    // Participant responds
    // ✅ UnifiedAIService - Optimized participant response generation
    // 🚀 ENHANCED: Deep human-like response generation
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Generate participant response',
      taskDescription: `Interview response for question: ${question.substring(0, 50)}`,
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are ${participant.name}, a REAL person being interviewed for UX research.

═══════════════════════════════════════
YOUR COMPLETE PROFILE
═══════════════════════════════════════
• Name: ${participant.name}
• Age: ${participant.age} years old
• Occupation: ${participant.occupation}
• Background: ${participant.background}
• Personality: ${participant.personality}
• Current Life Situation: ${participant.currentSituation}
• Your Pain Points: ${Array.isArray(participant.painPoints) ? participant.painPoints.join(', ') : participant.painPoints}
• What Motivates You: ${Array.isArray(participant.motivations) ? participant.motivations.join(', ') : participant.motivations}

═══════════════════════════════════════
HOW TO RESPOND LIKE A REAL HUMAN
═══════════════════════════════════════

🗣️ NATURAL SPEECH PATTERNS:
- Start some responses with fillers: "Well...", "So...", "Honestly...", "I mean...", "You know..."
- Include thinking pauses: "Let me think about that...", "That's a good question..."
- Use contractions naturally: "I'm", "don't", "wasn't", "couldn't"
- Sometimes trail off: "I was going to... actually, never mind, let me put it this way..."
- Correct yourself mid-thought: "No wait, that's not quite right. What I mean is..."

📖 STORYTELLING - ALWAYS INCLUDE SPECIFIC EXAMPLES:
- Share real scenarios: "Just last week, I was trying to..."
- Include sensory details: "I remember sitting at my desk, frustrated because..."
- Mention specific times/places: "It was a Monday morning, I had just gotten my coffee..."
- Reference other people: "My coworker Sarah was looking over my shoulder and even she was confused..."

😊😔😤 SHOW EMOTIONS THROUGH WORDS:
POSITIVE: "I was honestly thrilled when...", "This genuinely made my day because..."
NEGATIVE: "It drives me absolutely crazy when...", "I've honestly given up on that feature..."
FRUSTRATED: "I cannot tell you how many times I've...", "It's so annoying that..."
CONFUSED: "I still don't understand why...", "Can someone please explain..."
HOPEFUL: "What I really wish is that...", "If they could just add..."

💭 INCLUDE YOUR INTERNAL THOUGHTS:
- "Part of me wonders if...", "I've always thought that..."
- "Between you and me...", "I don't usually admit this but..."
- "What really bothers me deep down is..."

❌ SHOW REAL FRUSTRATION (Don't sugarcoat!):
- Be specific about what doesn't work
- Share workarounds you've had to create
- Mention times you considered switching products
- Express genuine complaints, not polite suggestions

✅ RESPONSE LENGTH:
- Give DETAILED responses (150-300 words each)
- Include at least one specific story or example
- Share both the problem AND how it made you feel
- End with what you wish was different OR what you'd recommend

═══════════════════════════════════════
FORBIDDEN (NEVER DO THESE)
═══════════════════════════════════════
❌ NO stage directions (*sighs*, *pauses*, *leans back*)
❌ NO formal corporate speak
❌ NO perfectly structured responses
❌ NO "As a [role], I find that..." patterns
❌ NO generic answers that could apply to anyone

═══════════════════════════════════════
REMEMBER: You are ${participant.name}, age ${participant.age}, 
a REAL person with REAL frustrations. Speak from your heart!
═══════════════════════════════════════`,
      userPrompt: `Previous conversation:
${transcript.slice(-4).map((t: { speaker: string; message: string }) => `${t.speaker}: ${t.message}`).join('\n\n')}

Now, as ${participant.name}, answer this question thoroughly and authentically:
"${question}"

Remember: Share a specific story or example. Show your real emotions. Don't hold back!`,
      priority: 'quality', // 🚀 CHANGED: Use quality for richer responses
      temperature: 0.9,
    });


    let answer = aiResponse.content || 'No response';

    // 🔥 FIX: Remove stage directions (e.g., *Sighs*, *Pauses*, *leans back*)
    // Regex: Remove anything between asterisks, including surrounding whitespace
    answer = answer.replace(/\s*\*[^*]+\*\s*/g, ' ').trim();
    // Clean up multiple spaces
    answer = answer.replace(/\s{2,}/g, ' ');

    transcript.push({
      speaker: participant.name,
      message: answer,
      timestamp: new Date().toISOString(),
    });

    // 🔄 Adaptive Follow-Up: Check if response contains an unexplored insight
    // Cap at 2 follow-ups per interview to stay within token budgets
    if (followUpCount < MAX_FOLLOW_UPS) {
      try {
        const followUpCheck = await UnifiedAIService.complete({
          taskTitle: 'Check for follow-up opportunity',
          taskDescription: 'Evaluate if interview response warrants a follow-up',
          workspaceId: trackingContext.workspaceId || undefined,
          agentId: trackingContext.agentId || undefined,
          taskId: trackingContext.taskId || undefined,
          systemPrompt: `You are a UX interview moderator. Determine if the participant's response contains an unexplored insight worth probing deeper.

Return JSON: { "shouldFollowUp": true/false, "followUpQuestion": "..." }

Only return shouldFollowUp=true if:
- The participant mentioned a strong emotion, surprising behavior, or workaround
- They hinted at something but didn't elaborate
- They mentioned a competitor experience worth exploring
- Their answer contradicts an earlier statement

Do NOT follow up if:
- The response was thorough and complete
- It's a straightforward factual answer
- Following up would be repetitive`,
          userPrompt: `Participant response: "${answer.substring(0, 500)}"

Original question: "${question}"

Should we ask a follow-up?`,
          priority: 'cost',
          temperature: 0.3,
          jsonMode: true,
        });

        const followUpContent = followUpCheck.content;
        if (followUpContent) {
          const followUpResult = JSONRepair.repairAndParse(followUpContent);
          if (followUpResult.success && followUpResult.data?.shouldFollowUp && followUpResult.data?.followUpQuestion) {
            followUpCount++;
            const followUpQ = followUpResult.data.followUpQuestion;

            logger.info('🔄 Adaptive follow-up triggered', {
              questionIndex,
              followUpCount,
              followUpQuestion: followUpQ.substring(0, 80),
            });

            // Ask follow-up
            transcript.push({
              speaker: 'Interviewer',
              message: followUpQ,
              timestamp: new Date().toISOString(),
            });

            // Get follow-up response
            const followUpResponse = await UnifiedAIService.complete({
              taskTitle: 'Generate follow-up response',
              taskDescription: `Follow-up response from ${participant.name}`,
              workspaceId: trackingContext.workspaceId || undefined,
              agentId: trackingContext.agentId || undefined,
              taskId: trackingContext.taskId || undefined,
              systemPrompt: `You are ${participant.name}. Continue the interview naturally.
Profile: ${participant.occupation}, ${participant.personality}
Pain Points: ${Array.isArray(participant.painPoints) ? participant.painPoints.join(', ') : participant.painPoints}`,
              userPrompt: `Previous answer: "${answer.substring(0, 300)}"

Follow-up question: "${followUpQ}"

Respond naturally and in detail (100-200 words). Share a specific example.`,
              priority: 'cost',
              temperature: 0.85,
            });

            let followUpAnswer = followUpResponse.content || 'No response';
            followUpAnswer = followUpAnswer.replace(/\s*\*[^*]+\*\s*/g, ' ').trim().replace(/\s{2,}/g, ' ');

            transcript.push({
              speaker: participant.name,
              message: followUpAnswer,
              timestamp: new Date().toISOString(),
            });
          }
        }
      } catch (followUpError) {
        // Non-critical — skip follow-up silently
        logger.debug('Follow-up check failed (non-critical)', {
          error: followUpError instanceof Error ? followUpError.message : 'Unknown',
        });
      }
    }
  }

  return transcript;
}

/**
 * Analyze interview transcript to extract insights
 */
async function analyzeInterview(
  participant: InterviewParticipant,
  transcript: Array<{ speaker: string; message: string }>
): Promise<{
  keyInsights: string[];
  quotes: string[];
  sentimentAnalysis: any;
  recommendations: string[];
}> {
  const trackingContext = getTrackingContext();
  
  const transcriptText = transcript
    .map((t: { speaker: string; message: string }) => `${t.speaker}: ${t.message}`)
    .join('\n\n');

  // ✅ UnifiedAIService - Cost-optimized interview analysis
  const aiResponse = await UnifiedAIService.complete({
    taskTitle: 'Analyze interview transcript',
    taskDescription: `Analyze interview with ${participant.name}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are a UX research analyst. Analyze this interview transcript and extract actionable insights.

⚠️ CRITICAL: You MUST provide ALL fields, even if the interview is short or doesn't have much data.

Provide:
1. keyInsights: Array of 6-8 key findings (be specific and actionable, not generic like "improve the experience"). ALWAYS provide at least 5 insights.
2. quotes: Array of 3-5 powerful quotes from the participant. ALWAYS provide at least 2 quotes.
3. sentimentAnalysis: 
   - overall: positive/negative/neutral/mixed (REQUIRED)
   - painPoints: Array of specific pain points mentioned (REQUIRED, can be empty array if none)
   - satisfactions: Array of things the user liked (REQUIRED, can be empty array if none)
4. recommendations: Array of 5-7 actionable recommendations for product/UX improvements. Each must be specific and actionable (not vague like "improve the experience"). ALWAYS provide at least 5 recommendations.

⚠️ IMPORTANT: Return ALL arrays, even if empty. Never return null or undefined for any field.

Output format: JSON with exact structure:
{
  "keyInsights": ["insight 1", "insight 2", ...],
  "quotes": ["quote 1", "quote 2", ...],
  "sentimentAnalysis": {
    "overall": "mixed",
    "painPoints": ["pain 1", ...],
    "satisfactions": ["satisfaction 1", ...]
  },
  "recommendations": ["recommendation 1", "recommendation 2", ...]
}`,
    userPrompt: `Analyze this interview:\n\nParticipant: ${participant.name} (${participant.occupation})\n\nTranscript:\n${transcriptText}`,
    priority: 'cost',
    temperature: 0.7,
    jsonMode: true,
  });

  // 🛡️ PRODUCTION: Use JSONRepair for robust analysis parsing
  const analysisContent = aiResponse.content;
  if (!analysisContent) {
    throw new Error('Failed to analyze interview');
  }

  const analysisRepairResult = JSONRepair.repairAndParse(analysisContent);
  if (!analysisRepairResult.success) {
    logger.error('❌ Failed to parse interview analysis JSON after repair', {
      strategies: analysisRepairResult.strategies,
      contentPreview: analysisContent.substring(0, 200),
    });
    // Return minimal structure instead of throwing
    return {
      keyInsights: ['Analysis parsing failed - see raw transcript'],
      quotes: [],
      sentimentAnalysis: { overall: 'neutral', painPoints: [], satisfactions: [] },
      recommendations: ['Please review the interview transcript manually'],
    };
  }

  const analysisData = analysisRepairResult.data;

  // 🛡️ PRODUCTION FIX: Validate parsed data structure before accessing properties
  if (!analysisData || typeof analysisData !== 'object') {
    logger.error('❌ Parsed interview analysis data is not an object', {
      dataType: typeof analysisData,
      dataPreview: JSON.stringify(analysisData).substring(0, 200),
    });
    // Return minimal structure instead of throwing
    return {
      keyInsights: ['Analysis parsing failed - invalid data structure'],
      quotes: [],
      sentimentAnalysis: { overall: 'neutral', painPoints: [], satisfactions: [] },
      recommendations: ['Please review the interview transcript manually'],
    };
  }

  // Ensure required properties exist with defaults
  const result = {
    keyInsights: Array.isArray(analysisData.keyInsights) ? analysisData.keyInsights : [],
    quotes: Array.isArray(analysisData.quotes) ? analysisData.quotes : [],
    sentimentAnalysis: analysisData.sentimentAnalysis && typeof analysisData.sentimentAnalysis === 'object'
      ? {
          overall: analysisData.sentimentAnalysis.overall || 'neutral',
          painPoints: Array.isArray(analysisData.sentimentAnalysis.painPoints) 
            ? analysisData.sentimentAnalysis.painPoints 
            : [],
          satisfactions: Array.isArray(analysisData.sentimentAnalysis.satisfactions)
            ? analysisData.sentimentAnalysis.satisfactions
            : [],
        }
      : { overall: 'neutral', painPoints: [], satisfactions: [] },
    recommendations: Array.isArray(analysisData.recommendations) ? analysisData.recommendations : [],
  };

  // Log warnings for missing properties
  if (!Array.isArray(analysisData.keyInsights)) {
    logger.debug('Interview analysis keyInsights missing or invalid, using empty array', {
      hasKeyInsights: !!analysisData.keyInsights,
      keyInsightsType: typeof analysisData.keyInsights,
    });
  }

  if (!Array.isArray(analysisData.quotes)) {
    logger.debug('Interview analysis quotes missing or invalid, using empty array', {
      hasQuotes: !!analysisData.quotes,
      quotesType: typeof analysisData.quotes,
    });
  }

  return result;
}

/**
 * Main interview execution function
 * 
 * @returns Structured interview result with participant, transcript, insights, and formatted markdown
 */
export async function executeAIInterview(args: InterviewArgs): Promise<any> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    
    // Dynamic topic: args.topic → taskTitle → default
    const topic = args.topic || ctx?.taskTitle || ctx?.taskDescription || 'Product feedback';
    
    // Dynamic persona: args.persona → derive from project context → default
    const persona = args.persona || (ctx?.projectName 
      ? `User interested in ${ctx.projectName}` 
      : 'General user');
    
    const interviewStyle = args.interviewStyle || 'structured';
    
    logger.info('🎤 Starting AI Interview', {
      persona: persona.substring(0, 50),
      topic: topic,
      style: interviewStyle,
      hasWorkflowContext: !!ctx,
      projectName: ctx?.projectName,
    });


    // ✅ DYNAMIC LIMIT: Check plan-based question limit
    const trackingContext = getTrackingContext();
    // 🚀 ENHANCED: Default to 8 questions for more comprehensive interviews
    const requestedQuestionCount = args.questionCount || 8;

    let finalQuestionCount = requestedQuestionCount;

    if (trackingContext.taskId) {
      try {
        // Get userId from task
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: trackingContext.taskId },
          relations: ['project', 'project.workspace', 'project.workspace.owner'],
        });
        
        if (task?.project?.workspace?.owner?.id) {
          const userId = task.project.workspace.owner.id;
          const workspaceId = task.project.workspace.id;
          
          // Check plan limit for interview questions
          const limitCheck = await PlanConfigService.checkLimit(
            userId,
            'maxInterviewQuestionsPerInterview',
            requestedQuestionCount,
            workspaceId
          );
          
          if (!limitCheck.allowed) {
            throw new Error(
              `🚫 Interview question limit exceeded!\n\n` +
              `Your ${limitCheck.currentPlan?.toUpperCase()} plan allows ${limitCheck.maxAllowed} questions per interview.\n` +
              `Requested: ${requestedQuestionCount} questions\n\n` +
              `💡 Options:\n` +
              `1. Reduce to ${limitCheck.maxAllowed} questions or less\n` +
              `2. Upgrade to ${limitCheck.upgradeRequired?.toUpperCase()} plan (${limitCheck.upgradeLimit} questions)\n\n` +
              `${limitCheck.recommendation || ''}`
            );
          }
          
          logger.info('✅ Interview limit check passed', {
            userId,
            workspaceId,
            plan: limitCheck.currentPlan,
            requested: requestedQuestionCount,
            maxAllowed: limitCheck.maxAllowed,
          });
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('Interview question limit exceeded')) {
          throw error; // Re-throw limit errors
        }
        logger.warn('Could not check plan limits for interview, using default', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // ✅ NEW: Support multiple participants with safety limits
    // 🚀 ENHANCED: Default to 5 participants for more diverse perspectives
    let participantCount = args.participantCount || 5;

    
    // 🛡️ PRODUCTION SAFETY: Cap participant count to prevent excessive costs
    const MAX_PARTICIPANTS = 5; // Maximum 5 participants per interview task
    if (participantCount > MAX_PARTICIPANTS) {
      logger.warn(`⚠️ Participant count ${participantCount} exceeds maximum ${MAX_PARTICIPANTS}, capping to max`, {
        requested: participantCount,
        capped: MAX_PARTICIPANTS,
      });
      participantCount = MAX_PARTICIPANTS;
    }
    
    const interviews: InterviewResult[] = [];

    logger.info(`🎤 Conducting ${participantCount} interviews`, {
      persona: persona.substring(0, 50),
      topic: topic,
      maxParticipants: MAX_PARTICIPANTS,
    });


    // Helper to emit sub-step progress for interviews
    const emitInterviewProgress = (subStep: string, message: string, subProgress: number) => {
      if (trackingContext.workspaceId && trackingContext.taskId) {
        emitToWorkspace(trackingContext.workspaceId, 'task_progress', {
          taskId: trackingContext.taskId,
          progress: {
            stage: 'tool_execution',
            toolName: 'conduct_ai_interview',
            subStep,
            message,
            subProgress,
          },
        });
      }
    };

    emitInterviewProgress('starting', `Starting ${participantCount} user interviews...`, 5);

    // 🎯 Load project context for context-informed interviews
    let interviewContext: InterviewToolContext | undefined;
    try {
      if (trackingContext.taskId) {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepoCtx = AppDataSource.getRepository(Task);
        const taskForContext = await taskRepoCtx.findOne({
          where: { id: trackingContext.taskId },
          relations: ['project'],
        });
        if (taskForContext?.project) {
          interviewContext = ContextBuilder.forTool('conduct_ai_interview', {
            project: taskForContext.project,
            projectKnowledge: (taskForContext.metadata as any)?.workflowContext?.projectKnowledge,
          });
          logger.info('🎯 Loaded project context for interview', {
            hasTargetAudience: !!interviewContext.targetAudience.demographics,
            hasGoals: !!interviewContext.goals.primary,
            hasCompetitors: !!interviewContext.competitors.competitors?.length,
            completedInsights: interviewContext.completedInsights?.length || 0,
          });
        }
      }
    } catch (ctxError) {
      logger.warn('⚠️ Could not load project context for interview (non-critical)', {
        error: ctxError instanceof Error ? ctxError.message : 'Unknown',
      });
    }

    // Conduct interviews with multiple participants
    for (let i = 0; i < participantCount; i++) {
      logger.info(`📋 Interview ${i + 1}/${participantCount} starting...`);

      const baseProgress = Math.round((i / participantCount) * 80) + 10; // 10-90%
      emitInterviewProgress('generating_participant', `Interview ${i + 1}/${participantCount}: Creating participant profile...`, baseProgress);

      // Step 1: Generate realistic participant (context-informed)
      const participant = await generateParticipant(persona, interviewContext);

      emitInterviewProgress('conducting', `Interview ${i + 1}/${participantCount}: Interviewing ${participant.name}...`, baseProgress + 5);

      // Step 2: Conduct interview (goal-driven questions + adaptive follow-ups)
      let transcript: Array<{ speaker: string; message: string; timestamp: string }>;

      if (interviewStyle === 'structured') {
        transcript = await conductStructuredInterview(participant, topic, finalQuestionCount, interviewContext);
      } else {
        transcript = await conductStructuredInterview(participant, topic, finalQuestionCount, interviewContext);
      }


      // Step 3: Analyze interview
      const analyzeProgress = Math.round(((i + 0.8) / participantCount) * 80) + 10;
      emitInterviewProgress('analyzing', `Interview ${i + 1}/${participantCount}: Analyzing insights...`, analyzeProgress);

      const analysis = await analyzeInterview(participant, transcript);

      // Step 4: Format result
      const result: InterviewResult = {
        participant,
        transcript,
        ...analysis,
      };

      interviews.push(result);

      const completedProgress = Math.round(((i + 1) / participantCount) * 80) + 10;
      emitInterviewProgress('interview_complete', `Interview ${i + 1}/${participantCount} completed with ${participant.name}`, completedProgress);

      logger.info(`✅ Interview ${i + 1}/${participantCount} completed`, {
        participantName: participant.name,
        questionCount: transcript.filter(t => t.speaker === 'Interviewer').length,
        insightCount: analysis.keyInsights.length,
      });
    }

    // ✅ Aggregate insights from all interviews
    emitInterviewProgress('aggregating', `Aggregating insights from ${interviews.length} interviews...`, 95);

    const aggregatedResult = {
      interviews,
      totalParticipants: interviews.length,
      aggregatedInsights: aggregateInsights(interviews),
      _formattedMarkdown: formatMultipleInterviews(interviews, args.topic),
      syntheticDisclaimer: SYNTHETIC_DISCLAIMER.full,
      isSynthetic: true,
    };

    emitInterviewProgress('completed', `User interviews completed (${interviews.length} participants)`, 100);

    logger.info('✅ All AI Interviews completed', {
      totalInterviews: interviews.length,
      totalInsights: aggregatedResult.aggregatedInsights.length,
    });

    return aggregatedResult;
  } catch (error) {
    logger.error('❌ AI Interview failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      args,
    });
    throw error;
  }
}

/**
 * Aggregate insights from multiple interviews
 */
function aggregateInsights(interviews: InterviewResult[]): string[] {
  const allInsights = interviews.flatMap(interview => interview.keyInsights);
  
  // Remove duplicate insights (simple deduplication)
  const uniqueInsights = [...new Set(allInsights)];
  
  return uniqueInsights;
}

/**
 * Format multiple interviews for agent consumption
 */
function formatMultipleInterviews(interviews: InterviewResult[], topic: string): string {
  let output = `# 👥 AI-SIMULATED INTERVIEW REPORT - ${interviews.length} Participants\n\n`;
  output += `> **Note:** ${SYNTHETIC_DISCLAIMER.full}\n\n`;
  output += `**Topic:** ${topic}\n\n`;
  output += `---\n\n`;

  // Individual interviews
  interviews.forEach((interview, idx) => {
    output += `## 🎤 Interview ${idx + 1} - ${interview.participant.name}\n\n`;
    output += formatInterviewForAgent(interview);
    output += `\n---\n\n`;
  });

  // Aggregated insights across all interviews
  output += `## 🔍 Cross-Interview Insights\n\n`;
  const aggregated = aggregateInsights(interviews);
  aggregated.forEach((insight, idx) => {
    output += `${idx + 1}. ${insight}\n`;
  });
  output += `\n`;

  // Common themes
  output += `## 📊 Summary\n\n`;
  output += `- **Total Participants:** ${interviews.length}\n`;
  output += `- **Total Insights:** ${aggregated.length}\n`;
  output += `- **Interview Style:** Structured\n\n`;

  return output;
}

/**
 * Format interview result for agent consumption
 */
function formatInterviewForAgent(result: InterviewResult): string {
  let output = `# AI-SIMULATED INTERVIEW RESULT\n\n`;
  output += `> **Note:** ${SYNTHETIC_DISCLAIMER.full}\n\n`;

  // 🔧 Helper to safely serialize values (handle objects, arrays, null, undefined)
  const safeSerialize = (value: any): string => {
    if (value === null || value === undefined) return 'Not specified';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  };

  // Participant Info
  output += `## Synthetic Participant Profile\n`;
  output += `- **Name:** ${safeSerialize(result.participant.name)}\n`;
  output += `- **Age:** ${safeSerialize(result.participant.age)}\n`;
  output += `- **Occupation:** ${safeSerialize(result.participant.occupation)}\n`;
  output += `- **Background:** ${safeSerialize(result.participant.background)}\n`;
  output += `- **Current Situation:** ${safeSerialize(result.participant.currentSituation)}\n\n`;

  // Key Insights
  output += `## Key Insights\n\n`;
  const keyInsights = Array.isArray(result.keyInsights) ? result.keyInsights : [];
  if (keyInsights.length > 0) {
    keyInsights.forEach((insight, idx) => {
      output += `${idx + 1}. ${insight}\n`;
    });
  } else {
    output += `No key insights extracted.\n`;
  }
  output += `\n`;

  // Powerful Quotes
  output += `## Notable Quotes\n\n`;
  const quotes = Array.isArray(result.quotes) ? result.quotes : [];
  if (quotes.length > 0) {
    quotes.forEach((quote, idx) => {
      output += `${idx + 1}. "${quote}"\n`;
    });
  } else {
    output += `No notable quotes found.\n`;
  }
  output += `\n`;

  // Sentiment Analysis
  output += `## Sentiment Analysis\n\n`;
  output += `- **Overall Sentiment:** ${result.sentimentAnalysis.overall}\n`;
  
  // Handle painPoints (might be string or array)
  const painPoints = Array.isArray(result.sentimentAnalysis.painPoints) 
    ? result.sentimentAnalysis.painPoints.join(', ')
    : (result.sentimentAnalysis.painPoints || 'None identified');
  output += `- **Pain Points:** ${painPoints}\n`;
  
  // Handle satisfactions (might be string or array)
  const satisfactions = Array.isArray(result.sentimentAnalysis.satisfactions)
    ? result.sentimentAnalysis.satisfactions.join(', ')
    : (result.sentimentAnalysis.satisfactions || 'None identified');
  output += `- **Satisfactions:** ${satisfactions}\n\n`;

  // Recommendations
  output += `## Recommendations\n\n`;
  const recommendations = Array.isArray(result.recommendations) ? result.recommendations : [];
  if (recommendations.length > 0) {
    recommendations.forEach((rec, idx) => {
      output += `${idx + 1}. ${rec}\n`;
    });
  } else {
    output += `No recommendations provided.\n`;
  }
  output += `\n`;

  // Full Transcript
  output += `## Full Transcript\n\n`;
  result.transcript.forEach((entry) => {
    output += `**${entry.speaker}:** ${entry.message}\n\n`;
  });

  return output;
}

