/**
 * 🔍 DeliverableIntentValidator
 * 
 * Validates that deliverable output semantically matches the declared task intent.
 * Prevents mislabeling (e.g., "test strategy" task producing a user workflow diagram).
 * 
 * Integration points:
 * - Called after tool execution in AgentOrchestrator.runTask()
 * - Results stored in Deliverable.metadata
 * - Warnings surfaced in delivery package UI
 */

import { DeliverableType } from '../../models/Deliverable';
import { logger } from '../../config/logger';

/**
 * Intent validation result
 */
export interface IntentValidation {
  taskTitle: string;
  taskDescription: string;
  expectedOutputTypes: DeliverableType[];
  actualOutputType: DeliverableType;
  contentAnalysis: {
    detectedIntent: string;      // AI-analyzed: "user workflow diagram"
    declaredIntent: string;      // Task says: "test strategy"
    matchScore: number;          // 0.0 - 1.0
    mismatchReason?: string;
  };
  verdict: 'valid' | 'mismatch_warning' | 'mismatch_block';
  validatedAt: string;
}

/**
 * 📋 Task Intent to Expected Output Type Mapping
 * Maps common task intents to their expected deliverable types
 */
const INTENT_TO_OUTPUT_MAP: Record<string, DeliverableType[]> = {
  // Testing-related intents
  'test': ['professional_document'],
  'testing': ['professional_document'],
  'test_strategy': ['professional_document'],
  'test_plan': ['professional_document', 'test_plan'],
  'qa': ['professional_document', 'test_plan'],
  'quality_assurance': ['professional_document', 'test_plan'],
  
  // Design-related intents
  'wireframe': ['wireframe', 'ui_design'],
  'ui_design': ['wireframe', 'ui_design'],
  'mockup': ['wireframe', 'ui_design', 'mockup'],
  'design': ['wireframe', 'ui_design', 'user_flow'],
  
  // Flow-related intents
  'user_flow': ['user_flow', 'flowchart'],
  'user_journey': ['journey_map', 'user_flow'],
  'journey': ['journey_map'],
  'process_flow': ['flowchart', 'user_flow'],
  'workflow': ['flowchart', 'user_flow'],
  
  // Research-related intents
  'survey': ['survey_results'],
  'interview': ['user_interview', 'professional_document'],
  'research': ['professional_document', 'user_interview', 'survey_results'],
  'competitor': ['competitor_analysis', 'professional_document'],
  'analysis': ['professional_document', 'competitor_analysis'],
  
  // Marketing-related intents
  'campaign': ['professional_document', 'slide_deck'],
  'marketing': ['professional_document', 'slide_deck'],
  'ads': ['professional_document'],
  'meta_ads': ['professional_document'],
  
  // Documentation-related intents
  'document': ['professional_document'],
  'plan': ['professional_document'],
  'strategy': ['professional_document'],
  'metrics': ['professional_document', 'chart'],
  
  // Data-related intents
  'erd': ['erd'],
  'database': ['erd', 'professional_document'],
  'schema': ['erd'],
  'chart': ['chart'],
  'diagram': ['flowchart', 'erd', 'mind_map'],
  
  // Presentation-related intents
  'presentation': ['slide_deck'],
  'pitch': ['slide_deck', 'pitch_deck'],
  'slides': ['slide_deck'],
};

/**
 * 🔍 Content patterns to detect output intent
 */
const CONTENT_INTENT_PATTERNS: Record<string, RegExp[]> = {
  user_workflow: [
    /user opens/i,
    /user logs in/i,
    /user navigates/i,
    /user selects/i,
    /user clicks/i,
    /dashboard.*display/i,
    /home.*screen/i,
  ],
  test_strategy: [
    /test case/i,
    /test scenario/i,
    /test plan/i,
    /unit test/i,
    /integration test/i,
    /acceptance criteria/i,
    /pass.*fail/i,
    /bug.*tracking/i,
    /regression/i,
  ],
  marketing_campaign: [
    /target audience/i,
    /ad copy/i,
    /cpc.*cpm/i,
    /conversion rate/i,
    /roi/i,
    /campaign objective/i,
    /meta ads/i,
    /google ads/i,
  ],
};

export class DeliverableIntentValidator {
  
  /**
   * Validate that output matches declared intent
   */
  async validate(
    taskTitle: string,
    taskDescription: string,
    actualOutputType: DeliverableType,
    outputContent: any
  ): Promise<IntentValidation> {
    const validatedAt = new Date().toISOString();
    
    // 1. Extract expected output types from task title/description
    const expectedOutputTypes = this.inferExpectedOutputTypes(taskTitle, taskDescription);
    
    // 2. Detect intent from actual content
    const detectedIntent = this.detectContentIntent(outputContent);
    const declaredIntent = this.extractDeclaredIntent(taskTitle, taskDescription);
    
    // 3. Calculate match score
    const matchScore = this.calculateMatchScore(
      expectedOutputTypes,
      actualOutputType,
      declaredIntent,
      detectedIntent
    );
    
    // 4. Determine verdict
    let verdict: IntentValidation['verdict'] = 'valid';
    let mismatchReason: string | undefined;
    
    if (matchScore < 0.3) {
      verdict = 'mismatch_block';
      mismatchReason = `Output type '${actualOutputType}' does not match task intent '${declaredIntent}'. Detected content intent: '${detectedIntent}'`;
    } else if (matchScore < 0.7) {
      verdict = 'mismatch_warning';
      mismatchReason = `Possible mismatch: Task intended '${declaredIntent}' but got '${detectedIntent}'`;
    }
    
    const result: IntentValidation = {
      taskTitle,
      taskDescription,
      expectedOutputTypes,
      actualOutputType,
      contentAnalysis: {
        detectedIntent,
        declaredIntent,
        matchScore,
        mismatchReason,
      },
      verdict,
      validatedAt,
    };
    
    // Log for audit
    if (verdict !== 'valid') {
      logger.warn('⚠️ Intent Validation Warning', {
        taskTitle,
        declaredIntent,
        detectedIntent,
        matchScore,
        verdict,
      });
    }
    
    return result;
  }
  
  /**
   * Infer expected output types from task title and description
   */
  private inferExpectedOutputTypes(title: string, description: string): DeliverableType[] {
    const text = `${title} ${description}`.toLowerCase();
    const expectedTypes = new Set<DeliverableType>();
    
    // Check each intent mapping
    for (const [intent, types] of Object.entries(INTENT_TO_OUTPUT_MAP)) {
      // Normalize intent (replace underscore with space for matching)
      const intentPatterns = [intent, intent.replace(/_/g, ' ')];
      
      for (const pattern of intentPatterns) {
        if (text.includes(pattern)) {
          types.forEach(type => expectedTypes.add(type));
        }
      }
    }
    
    // If no matches found, return generic types
    if (expectedTypes.size === 0) {
      return ['professional_document'];
    }
    
    return Array.from(expectedTypes);
  }
  
  /**
   * Detect content intent by analyzing the actual output
   */
  private detectContentIntent(content: any): string {
    if (!content) return 'unknown';
    
    // Stringify content for pattern matching
    const contentStr = typeof content === 'string' 
      ? content 
      : JSON.stringify(content);
    
    // Check each pattern set
    for (const [intent, patterns] of Object.entries(CONTENT_INTENT_PATTERNS)) {
      const matchCount = patterns.filter(p => p.test(contentStr)).length;
      const matchRatio = matchCount / patterns.length;
      
      if (matchRatio >= 0.3) { // At least 30% of patterns match
        return intent;
      }
    }
    
    // Fallback: try to infer from structure
    if (content?.data?.stages || content?.data?.touchpoints) {
      return 'user_journey';
    }
    if (content?.data?.nodes || content?.data?.edges) {
      return 'workflow_diagram';
    }
    if (content?.svg || content?.html?.includes('<svg')) {
      return 'visual_diagram';
    }
    
    return 'document';
  }
  
  /**
   * Extract declared intent from task title/description
   */
  private extractDeclaredIntent(title: string, description: string): string {
    const text = `${title} ${description}`.toLowerCase();
    
    // Priority order of intent keywords
    const intents = [
      'test_strategy', 'test_plan', 'testing',
      'wireframe', 'ui_design', 'mockup',
      'user_flow', 'user_journey', 'journey_map',
      'survey', 'interview', 'research',
      'competitor', 'analysis',
      'campaign', 'marketing', 'meta_ads', 'ads',
      'erd', 'database', 'schema',
      'presentation', 'pitch', 'slides',
      'document', 'plan', 'strategy',
    ];
    
    for (const intent of intents) {
      const patterns = [intent, intent.replace(/_/g, ' ')];
      
      for (const pattern of patterns) {
        if (text.includes(pattern)) {
          return intent;
        }
      }
    }
    
    return 'general';
  }
  
  /**
   * Calculate match score between expected and actual output
   */
  private calculateMatchScore(
    expectedTypes: DeliverableType[],
    actualType: DeliverableType,
    declaredIntent: string,
    detectedIntent: string
  ): number {
    let score = 0;
    
    // 1. Type match (40% weight)
    if (expectedTypes.includes(actualType)) {
      score += 0.4;
    } else {
      // Partial credit for related types
      const relatedTypes: Record<string, DeliverableType[]> = {
        'flowchart': ['user_flow', 'journey_map'],
        'user_flow': ['flowchart', 'journey_map'],
        'journey_map': ['user_flow', 'flowchart'],
        'professional_document': ['research_report', 'design_brief'],
      };
      
      const related = relatedTypes[actualType] || [];
      if (expectedTypes.some(t => related.includes(t))) {
        score += 0.2; // Partial credit
      }
    }
    
    // 2. Intent match (60% weight)
    if (declaredIntent === detectedIntent) {
      score += 0.6;
    } else {
      // Check if intents are semantically related
      const intentGroups: string[][] = [
        ['test_strategy', 'test_plan', 'testing', 'qa'],
        ['wireframe', 'ui_design', 'mockup', 'design'],
        ['user_flow', 'user_journey', 'journey_map', 'workflow_diagram'],
        ['campaign', 'marketing', 'ads', 'meta_ads'],
        ['document', 'plan', 'strategy', 'analysis'],
      ];
      
      for (const group of intentGroups) {
        if (group.includes(declaredIntent) && group.includes(detectedIntent)) {
          score += 0.4; // Related intent
          break;
        }
      }
    }
    
    return Math.min(1, score); // Cap at 1.0
  }
}

// Export singleton
export const deliverableIntentValidator = new DeliverableIntentValidator();
