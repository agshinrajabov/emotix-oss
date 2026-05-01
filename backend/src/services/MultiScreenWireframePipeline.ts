/**
 * Multi-Screen Wireframe Pipeline Service
 * 
 * Detects when a task requires multiple wireframe screens (flows, journeys)
 * and executes create_wireframe multiple times to generate a complete flow.
 * 
 * This solves the architectural limitation where tool_choice: function forces
 * exactly ONE tool call per API request.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { ToolExecutionService } from './ToolExecutionService';
import { AdaptiveTimeoutService } from './AdaptiveTimeoutService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { logger } from '../config/logger';

interface ScreenPlan {
  pageName: string;
  components: string[];
  layoutDescription: string;
}

export class MultiScreenWireframePipeline {
  
  // 🔍 Patterns that indicate multi-screen requirements
  private static MULTI_SCREEN_INDICATORS = [
    'user flow',
    'user journey',
    'workflow',
    'onboarding flow',
    'checkout flow',
    'registration flow',
    'login flow',
    'screens for',
    'multiple screens',
    'app flow',
    'navigation flow',
  ];

  // 🎯 Product-level keywords that indicate multi-screen requirements
  private static PRODUCT_LEVEL_KEYWORDS = [
    'app',
    'application',
    'platform',
    'website',
    'portal',
    'dashboard',
    'marketplace',
    'mobile',
    'web app',
    'saas',
    'product',
  ];

  // Regex for comma-separated actions (e.g., "add items, track usage, generate orders")
  private static ACTION_LIST_PATTERN = /\b(add|create|design|build|make)\b.*,.*,/i;

  /**
   * Detect if a task requires multiple wireframe screens
   */
  static isMultiScreenTask(taskTitle: string, taskDescription: string, projectContext?: any, parentTask?: { title: string; description?: string | null }): boolean {
    const text = `${taskTitle} ${taskDescription}`.toLowerCase();

    // Check for explicit multi-screen indicators
    const hasIndicator = this.MULTI_SCREEN_INDICATORS.some(indicator =>
      text.includes(indicator)
    );

    // Check for comma-separated action lists
    const hasActionList = this.ACTION_LIST_PATTERN.test(text);

    // Check for "and" separated items (e.g., "login and dashboard")
    const andSeparatedItems = text.split(' and ').length >= 2 && /\b(screen|page|flow|view|section)\b/.test(text);

    // 🎯 NEW: Check for product-level keywords in task (word-boundary match)
    const hasProductKeyword = this.PRODUCT_LEVEL_KEYWORDS.some(keyword => {
      const pattern = new RegExp(`\\b${keyword.replace(/\s+/g, '\\s+')}\\b`, 'i');
      return pattern.test(text);
    });

    // 🎯 NEW: Check parent/project context for product-level keywords
    let hasProductContext = false;
    if (projectContext) {
      const projectText = [
        projectContext.title,
        projectContext.description,
        projectContext.projectType,
        projectContext.technicalContext?.platform?.join(' '),
      ].filter(Boolean).join(' ').toLowerCase();

      hasProductContext = this.PRODUCT_LEVEL_KEYWORDS.some(keyword => {
        const pattern = new RegExp(`\\b${keyword.replace(/\s+/g, '\\s+')}\\b`, 'i');
        return pattern.test(projectText);
      });
    }

    // 🎯 FIX: Check parent task title/description for product-level keywords
    // Subtasks like "Design Onboarding Welcome Screen" don't match, but their
    // parent "Freelancers Mobile App" does
    let hasParentContext = false;
    if (parentTask) {
      const parentText = `${parentTask.title} ${parentTask.description || ''}`.toLowerCase();
      hasParentContext = this.PRODUCT_LEVEL_KEYWORDS.some(keyword => {
        const pattern = new RegExp(`\\b${keyword.replace(/\s+/g, '\\s+')}\\b`, 'i');
        return pattern.test(parentText);
      });
    }

    // 🎯 NEW: If the project type is explicitly mobile_app or web_app, ALWAYS multi-screen
    const projectType = projectContext?.projectType?.toLowerCase() || '';
    const isAppProject = ['mobile_app', 'web_app', 'mobile', 'webapp'].includes(projectType) ||
      /\bmobile\b/.test(projectType) || /\bapp\b/.test(projectType);

    const result = isAppProject || hasIndicator || hasActionList || andSeparatedItems || hasProductKeyword || hasProductContext || hasParentContext;

    logger.info('🔍 Multi-screen detection result', {
      taskTitle,
      hasIndicator,
      hasActionList,
      andSeparatedItems,
      hasProductKeyword,
      hasProductContext,
      hasParentContext,
      isAppProject,
      projectType: projectType || 'none',
      isMultiScreen: result,
    });

    return result;
  }

  /**
   * Use AI to plan multiple screens for a flow
   */
  static async planScreens(taskTitle: string, taskDescription: string, projectContext?: any, workspaceId?: string): Promise<ScreenPlan[]> {
    logger.info('📋 Planning wireframe screens with AI', { taskTitle });

    // Build rich project context for the AI to determine appropriate screen count
    const projectName = projectContext?.title || projectContext?.name || '';
    const projectDesc = projectContext?.description || '';
    const projectType = projectContext?.projectType || '';
    const features = projectContext?.features || projectContext?.technicalContext?.features || [];
    const platforms = projectContext?.technicalContext?.platform || [];

    // Dynamic token budget: ~200 tokens per screen, estimate screen count from features
    // Per-model limits handled by UnifiedAIService.clampMaxTokens()
    const featureCount = Array.isArray(features) ? features.length : 0;
    const estimatedScreens = Math.max(4, featureCount * 2 + 3);
    const estimatedTokens = Math.max(4096, Math.min(16384, estimatedScreens * 200 + 1024));

    logger.info('📋 Screen plan token budget', { estimatedTokens, featureCount, estimatedScreens });

    const response = await UnifiedAIService.complete({
      taskTitle: 'Plan Wireframe Screens',
      taskDescription: `Analyze this task and identify individual screens needed`,
      workspaceId,
      systemPrompt: `You are a UX architect. Given a project and task, identify ALL individual screens required for a complete user experience.

YOUR JOB: Determine the RIGHT number of screens based on the project's actual scope and complexity. Do NOT use a fixed number — analyze the features, user flows, and product requirements to decide.

GUIDELINES:
- A simple single-feature tool might need 3-4 screens (e.g., a calculator app: input, result, history)
- A medium product might need 6-10 screens (e.g., a task tracker: login, dashboard, task list, task detail, create task, settings, profile)
- A complex platform might need 12-20+ screens (e.g., a marketplace: onboarding, browse, search, product detail, cart, checkout, payment, order confirmation, seller dashboard, analytics, messaging, profile, settings)
- Think about EVERY screen a real user would encounter: onboarding, main flows, settings, error states, empty states
- Each screen must have a unique, clear purpose
- Include logical transitions between screens

Return a JSON array:
[
  {
    "pageName": "Screen Name",
    "components": ["component1", "component2", "component3"],
    "layoutDescription": "Brief description of what this screen shows and its purpose"
  }
]

Be thorough — it's better to have MORE screens that cover the full experience than too few that leave gaps.`,
      userPrompt: `Task: ${taskTitle}

Description: ${taskDescription || 'N/A'}

${projectName ? `Project: ${projectName}` : ''}
${projectDesc ? `Project Description: ${projectDesc}` : ''}
${projectType ? `Project Type: ${projectType}` : ''}
${features.length > 0 ? `Features: ${Array.isArray(features) ? features.join(', ') : features}` : ''}
${platforms.length > 0 ? `Platforms: ${platforms.join(', ')}` : ''}
${projectContext ? `Full Context: ${JSON.stringify(projectContext)}` : ''}

Analyze this project's scope carefully and list EVERY screen needed for the complete user experience. The number of screens should match the project's complexity — don't pad with unnecessary screens, but don't leave gaps either.`,
      jsonMode: true,
      temperature: 0.5,
      priority: 'quality',
      maxTokens: estimatedTokens,
    });

    try {
      let content = (response.content || '').trim();

      // Strip markdown code blocks if present
      content = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

      // Handle truncated JSON: find the last complete object in the array
      if (content.startsWith('[') && !content.endsWith(']')) {
        const lastCloseBrace = content.lastIndexOf('}');
        if (lastCloseBrace > 0) {
          content = content.substring(0, lastCloseBrace + 1) + ']';
          logger.warn('⚠️ Screen plan JSON was truncated, auto-closed array', {
            originalLength: response.content?.length,
            tokensUsed: estimatedTokens,
          });
        }
      }

      const parsed = JSON.parse(content);
      const screens = Array.isArray(parsed) ? parsed : parsed.screens || [];

      logger.info('✅ Screen planning complete', {
        screenCount: screens.length,
        screenNames: screens.map((s: ScreenPlan) => s.pageName),
      });

      // Safety: AI must return at least 2 screens for multi-screen pipeline to be worthwhile
      if (screens.length < 2) {
        logger.warn('⚠️ AI returned fewer than 2 screens, this should not go through multi-screen pipeline');
      }

      return screens;
    } catch (parseError) {
      logger.error('❌ Failed to parse screen plan', {
        error: parseError instanceof Error ? parseError.message : 'Unknown',
        responsePreview: response.content?.substring(0, 200),
        tokensUsed: estimatedTokens,
      });

      // Fallback: single screen from task
      return [{
        pageName: taskTitle,
        components: ['header', 'main content', 'action button', 'navigation'],
        layoutDescription: taskDescription || 'Main screen layout',
      }];
    }
  }

  /**
   * Execute wireframe creation for each planned screen - PARALLEL with progress events
   * 
   * Generates up to CONCURRENCY_LIMIT wireframes simultaneously for faster execution.
   * Emits WebSocket progress events so frontend can show real-time updates.
   */
  static async executeMultiScreen(
    screens: ScreenPlan[],
    task: any,
    agent: any,
    deviceType: 'mobile' | 'desktop' | 'tablet' = 'mobile',
    userId?: string,
    workspaceId?: string
  ): Promise<any[]> {
    const CONCURRENCY_LIMIT = 3; // Generate 3 wireframes at a time (balances speed vs API load)
    const results: any[] = [];
    let completedCount = 0;
    
    logger.info('🎨 Starting PARALLEL multi-screen wireframe generation', {
      taskId: task?.id,
      screenCount: screens.length,
      deviceType,
      concurrencyLimit: CONCURRENCY_LIMIT,
    });

    // Emit initial progress event
    const wsWorkspaceId = task?.project?.workspace?.id || workspaceId;
    if (wsWorkspaceId) {
      emitToWorkspace(wsWorkspaceId, 'wireframe_batch_started', {
        taskId: task?.id,
        totalScreens: screens.length,
        deviceType,
      });
    }

    /**
     * Process a single screen and return result
     */
    const processScreen = async (screen: ScreenPlan, index: number): Promise<any> => {
      logger.info(`🎨 [Parallel] Creating wireframe ${index + 1}/${screens.length}: ${screen.pageName}`, {
        taskId: task?.id,
      });

      try {
        const toolArgs = {
          pageName: screen.pageName,
          deviceType,
          components: screen.components,
          layoutDescription: screen.layoutDescription,
          variationLabel: screens.length > 1 ? `Screen ${index + 1} of ${screens.length}` : '',
          _injectedTask: task,
          _injectedAgent: agent,
        };
        
        // Calculate adaptive timeout
        const timeoutCalc = await AdaptiveTimeoutService.calculateTimeout(
          userId,
          'create_wireframe',
          toolArgs,
          workspaceId
        );
        
        logger.info(`⏱️ Wireframe ${index + 1} timeout: ${Math.round(timeoutCalc.finalTimeout / 1000)}s`, {
          pageName: screen.pageName,
        });

        const result = await ToolExecutionService.executeTool(
          'create_wireframe',
          toolArgs,
          { 
            timeout: timeoutCalc.finalTimeout,
            validateInput: true,
            sanitizeOutput: true,
            enableRetry: true,
            userId,
            workspaceId,
          }
        );

        // Record execution time for learning
        if (result.executionTime && userId) {
          await AdaptiveTimeoutService.recordExecution(
            userId,
            'create_wireframe',
            result.executionTime,
            result.success
          );
        }

        // Update completed count and emit progress
        completedCount++;
        
        if (wsWorkspaceId) {
          emitToWorkspace(wsWorkspaceId, 'wireframe_progress', {
            taskId: task?.id,
            completed: completedCount,
            total: screens.length,
            lastCompleted: screen.pageName,
            success: result.success,
            percentComplete: Math.round((completedCount / screens.length) * 100),
          });
        }

        if (result.success) {
          logger.info(`✅ Wireframe ${index + 1}/${screens.length} created (${completedCount}/${screens.length} done)`, {
            pageName: screen.pageName,
            executionTime: `${Math.round((result.executionTime || 0) / 1000)}s`,
          });
          
          return {
            screenName: screen.pageName,
            screenIndex: index + 1,
            totalScreens: screens.length,
            result: result.data,
            success: true,
          };
        } else {
          logger.error(`❌ Wireframe ${index + 1}/${screens.length} failed`, {
            pageName: screen.pageName,
            error: result.error,
          });
          
          return {
            screenName: screen.pageName,
            screenIndex: index + 1,
            totalScreens: screens.length,
            error: result.error,
            success: false,
          };
        }
      } catch (error) {
        completedCount++;
        logger.error(`❌ Exception creating wireframe ${index + 1}`, {
          pageName: screen.pageName,
          error: error instanceof Error ? error.message : 'Unknown',
        });
        
        return {
          screenName: screen.pageName,
          screenIndex: index + 1,
          totalScreens: screens.length,
          error: error instanceof Error ? error.message : 'Unknown',
          success: false,
        };
      }
    };

    // 🔥 PARALLEL: Process screens in batches with concurrency limit
    const screenWithIndex = screens.map((screen, index) => ({ screen, index }));
    
    for (let i = 0; i < screenWithIndex.length; i += CONCURRENCY_LIMIT) {
      const batch = screenWithIndex.slice(i, i + CONCURRENCY_LIMIT);
      
      logger.info(`🔄 Processing batch ${Math.floor(i / CONCURRENCY_LIMIT) + 1}/${Math.ceil(screens.length / CONCURRENCY_LIMIT)}`, {
        batchSize: batch.length,
        startIndex: i,
      });
      
      // Process batch in parallel, wait for all to complete
      const batchResults = await Promise.allSettled(
        batch.map(({ screen, index }) => processScreen(screen, index))
      );
      
      // Collect successful results
      for (const result of batchResults) {
        if (result.status === 'fulfilled' && result.value?.success) {
          results.push(result.value);
        }
      }
    }

    // Emit completion event
    if (wsWorkspaceId) {
      emitToWorkspace(wsWorkspaceId, 'wireframe_batch_completed', {
        taskId: task?.id,
        totalScreens: screens.length,
        successfulScreens: results.length,
        failedScreens: screens.length - results.length,
      });
    }

    logger.info('✅ Parallel multi-screen wireframe pipeline complete', {
      taskId: task?.id,
      requestedScreens: screens.length,
      successfulScreens: results.length,
      failedScreens: screens.length - results.length,
    });

    return results;
  }

  /**
   * Get device type from project settings
   */
  static getDeviceTypeFromProject(project: any): 'mobile' | 'desktop' | 'tablet' {
    if (!project) return 'mobile';
    
    const projectType = project.projectType?.toLowerCase() || '';
    
    if (projectType.includes('mobile') || projectType.includes('app')) {
      return 'mobile';
    }
    if (projectType.includes('tablet') || projectType.includes('ipad')) {
      return 'tablet';
    }
    if (projectType.includes('web') || projectType.includes('desktop') || projectType.includes('website')) {
      return 'desktop';
    }
    
    // Check platforms
    const platforms = project.technicalContext?.platform || [];
    if (platforms.some((p: string) => p.toLowerCase().includes('ios') || p.toLowerCase().includes('android'))) {
      return 'mobile';
    }
    
    return 'mobile'; // Default
  }
}
