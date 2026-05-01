import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
import { Agent } from '../models/Agent';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { qualityGateService } from './quality'; // 🎯 Rule-based quality pre-check

/**
 * 🚦 LIGHTWEIGHT QUALITY GATE
 * 
 * Single cheap LLM call to validate deliverable quality after task completion.
 * Determines if human review is needed without triggering expensive AI approval workflows.
 * 
 * Cost: ~$0.001 per validation (using cheapest model)
 * Purpose: Flag low-quality work for human review, auto-approve high-quality work
 */

export interface QualityGateResult {
  score: number;           // 0-100
  level: 'excellent' | 'good' | 'fair' | 'poor';
  needsHumanReview: boolean;
  reasoning: string;
  strengths: string[];
  improvements: string[];
  autoApproved: boolean;
}

export class LightweightQualityGate {
  // Threshold for auto-approval (configurable)
  private static AUTO_APPROVE_THRESHOLD = 75;
  private static HUMAN_REVIEW_THRESHOLD = 60;

  /**
   * Validate a delivery package with a single cheap LLM call
   */
  static async validatePackage(
    packageId: string,
    options?: {
      autoApproveThreshold?: number;
      humanReviewThreshold?: number;
    }
  ): Promise<QualityGateResult> {
    const autoApproveThreshold = options?.autoApproveThreshold ?? this.AUTO_APPROVE_THRESHOLD;
    const humanReviewThreshold = options?.humanReviewThreshold ?? this.HUMAN_REVIEW_THRESHOLD;

    try {
      logger.info('🚦 Running lightweight quality gate', { packageId });

      const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
      const pkg = await packageRepo.findOne({
        where: { id: packageId },
        relations: ['task', 'deliveredBy', 'task.project'],
      });

      if (!pkg) {
        throw new Error(`Package ${packageId} not found`);
      }

      // 🎯 PHASE 1: Rule-based pre-check (FREE, instant)
      // This can short-circuit expensive AI validation for obvious cases
      const deliverableType = (pkg.reportType || 'document') as any;
      const contentData = {
        title: pkg.title,
        summary: pkg.executiveSummary,
        methodology: pkg.methodology,
        keyFindings: pkg.keyFindings,
        insights: pkg.insights,
        recommendations: pkg.recommendations,
      };
      const formatData = {
        html: pkg.executiveSummary || '',
        markdown: pkg.methodology || '',
      };

      const ruleBasedResult = await qualityGateService.evaluateContent(
        deliverableType,
        contentData,
        formatData
      );

      logger.info('🧪 Rule-based pre-check completed', {
        packageId,
        ruleScore: ruleBasedResult.score,
        ruleLevel: ruleBasedResult.level,
        passesGate: ruleBasedResult.passesGate,
      });

      // 🚀 OPTIMIZATION: Skip AI call for very clear cases
      // - Score >= 85: Clearly high quality, auto-approve
      // - Score < 40: Clearly low quality, flag for review
      if (ruleBasedResult.score >= 85) {
        logger.info('✅ Rule-based auto-approval (high quality)', { packageId, score: ruleBasedResult.score });
        const gateResult: QualityGateResult = {
          score: ruleBasedResult.score,
          level: ruleBasedResult.level as any,
          needsHumanReview: false,
          reasoning: 'High-quality deliverable based on structural analysis.',
          strengths: ruleBasedResult.suggestions.filter(s => s.includes('✓') || s.includes('good')),
          improvements: ruleBasedResult.suggestions.filter(s => !s.includes('✓')),
          autoApproved: true,
        };
        await this.updatePackageWithResult(packageId, gateResult);
        return gateResult;
      }

      if (ruleBasedResult.score < 40) {
        logger.warn('⚠️ Rule-based flagging (low quality)', { packageId, score: ruleBasedResult.score });
        const gateResult: QualityGateResult = {
          score: ruleBasedResult.score,
          level: 'poor',
          needsHumanReview: true,
          reasoning: 'Deliverable lacks required structure and content.',
          strengths: [],
          improvements: ruleBasedResult.suggestions.slice(0, 5),
          autoApproved: false,
        };
        await this.updatePackageWithResult(packageId, gateResult);
        return gateResult;
      }

      // 🤖 PHASE 2: AI validation for borderline cases (40-84)
      // Build validation prompt with key package info
      const validationPrompt = this.buildValidationPrompt(pkg);

      // Single cheap AI call
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Quality Gate Validation',
        taskDescription: 'Validate deliverable quality',
        workspaceId: pkg.workspaceId,
        systemPrompt: `You are a quality validator for UX research deliverables. 
Evaluate the work quality quickly and provide a score from 0-100.
Be fair but rigorous. Only score above 75 if work is genuinely high quality.
Respond in JSON format only.`,
        userPrompt: validationPrompt,
        priority: 'cost', // Forces cheapest model (Gemini Flash / DeepSeek)
        temperature: 0.2,
        maxTokens: 400, // Keep response short
        jsonMode: true,
      });

      // Parse AI response
      let result: any;
      try {
        result = JSON.parse(aiResponse.content);
      } catch {
        // If JSON parsing fails, use default values
        result = {
          score: 50,
          reasoning: 'Unable to parse quality assessment.',
          strengths: [],
          improvements: ['Review needed due to parsing error'],
        };
      }

      const score = Math.min(Math.max(Number(result.score) || 50, 0), 100);
      const level = this.getLevel(score);
      const needsHumanReview = score < humanReviewThreshold;
      const autoApproved = score >= autoApproveThreshold;

      const gateResult: QualityGateResult = {
        score,
        level,
        needsHumanReview,
        reasoning: result.reasoning || 'Quality assessment completed.',
        strengths: Array.isArray(result.strengths) ? result.strengths : [],
        improvements: Array.isArray(result.improvements) ? result.improvements : [],
        autoApproved,
      };

      // Update package with quality gate results
      await this.updatePackageWithResult(packageId, gateResult);

      logger.info('✅ Quality gate completed', {
        packageId,
        score,
        level,
        needsHumanReview,
        autoApproved,
      });

      // Emit WebSocket event if package needs human review
      if (needsHumanReview && pkg.workspaceId) {
        try {
          const { emitToWorkspace } = await import('../websocket/WebSocketService');
          emitToWorkspace(pkg.workspaceId, 'package_needs_review', {
            packageId,
            title: pkg.title,
            score,
            level,
            reasoning: gateResult.reasoning,
          });
        } catch (wsError) {
          logger.warn('⚠️ Failed to emit WebSocket event', { 
            error: wsError instanceof Error ? wsError.message : 'Unknown' 
          });
        }
      }

      return gateResult;
    } catch (error) {
      logger.error('❌ Quality gate failed', {
        packageId,
        error: error instanceof Error ? error.message : 'Unknown',
      });

      // Return conservative result on error
      return {
        score: 50,
        level: 'fair',
        needsHumanReview: true,
        reasoning: 'Quality gate encountered an error. Manual review recommended.',
        strengths: [],
        improvements: ['Review required due to validation error'],
        autoApproved: false,
      };
    }
  }

  /**
   * Build a concise validation prompt
   */
  private static buildValidationPrompt(pkg: TaskDeliveryPackage): string {
    const artifactSummary = pkg.artifacts?.map(a => `- ${a.type}: ${a.title}`).join('\n') || 'No artifacts';
    
    return `**Validate this UX deliverable:**

**Task:** ${pkg.task?.title || 'Unknown'}
**Type:** ${pkg.reportType || 'General Report'}
**Agent:** ${pkg.deliveredBy?.name || 'Unknown'} (${pkg.deliveredBy?.seniorityLevel || 'unknown'} level)

**Executive Summary (first 500 chars):**
${(pkg.executiveSummary || '').substring(0, 500)}

**Methodology (first 300 chars):**
${(pkg.methodology || '').substring(0, 300)}

**Artifacts:**
${artifactSummary}

**Key Findings:** ${pkg.keyFindings?.length || 0} items
**Insights:** ${pkg.insights?.length || 0} items
**Recommendations:** ${pkg.recommendations?.length || 0} items

**Evaluate and respond with:**
{
  "score": 0-100,
  "reasoning": "1-2 sentence explanation",
  "strengths": ["up to 3 strengths"],
  "improvements": ["up to 3 areas for improvement"]
}`;
  }

  /**
   * Get quality level from score
   */
  private static getLevel(score: number): 'excellent' | 'good' | 'fair' | 'poor' {
    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'fair';
    return 'poor';
  }

  /**
   * Update package with quality gate results
   */
  private static async updatePackageWithResult(
    packageId: string,
    result: QualityGateResult
  ): Promise<void> {
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    
    // Get existing package to preserve customSections
    const existingPkg = await packageRepo.findOne({ where: { id: packageId } });
    if (!existingPkg) return;
    
    const existingCustomSections = existingPkg.customSections || {};
    
    // Update package directly (better for JSONB fields)
    existingPkg.customSections = {
      ...existingCustomSections,
      qualityGate: {
        score: result.score,
        level: result.level,
        needsHumanReview: result.needsHumanReview,
        autoApproved: result.autoApproved,
        reasoning: result.reasoning,
        strengths: result.strengths,
        improvements: result.improvements,
        validatedAt: new Date().toISOString(),
      },
    };
    existingPkg.status = result.autoApproved ? 'completed' : 'draft';
    
    await packageRepo.save(existingPkg);
  }

  /**
   * Get packages that need human review
   */
  static async getPackagesNeedingReview(workspaceId: string): Promise<TaskDeliveryPackage[]> {
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    
    // Query packages where qualityGate.needsHumanReview is true
    const packages = await packageRepo
      .createQueryBuilder('pkg')
      .leftJoinAndSelect('pkg.task', 'task')
      .leftJoinAndSelect('pkg.deliveredBy', 'deliveredBy')
      .where('pkg.workspaceId = :workspaceId', { workspaceId })
      .andWhere('pkg.status != :status', { status: 'reviewed' })
      .andWhere(`pkg."customSections"::jsonb->'qualityGate'->>'needsHumanReview' = 'true'`)
      .orderBy('pkg.createdAt', 'DESC')
      .getMany();

    return packages;
  }

  /**
   * Human reviews and approves/rejects a package
   */
  static async humanReview(
    packageId: string,
    reviewerId: string,
    action: 'approve' | 'request_changes' | 'reject',
    notes?: string,
    qualityOverride?: number
  ): Promise<TaskDeliveryPackage> {
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const agentRepo = AppDataSource.getRepository(Agent);

    const pkg = await packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'deliveredBy'],
    });

    if (!pkg) {
      throw new Error(`Package ${packageId} not found`);
    }

    // Get reviewer agent if exists (optional - could be user ID in future)
    const reviewer = await agentRepo.findOne({ where: { id: reviewerId } });

    // Update package with human review
    const now = new Date();
    const updateData: Partial<TaskDeliveryPackage> = {
      reviewedAt: now,
      reviewNotes: notes,
    };

    if (reviewer) {
      updateData.reviewedById = reviewer.id;
    }

    // Update status based on action
    switch (action) {
      case 'approve':
        updateData.status = 'reviewed';
        break;
      case 'request_changes':
        updateData.status = 'draft'; // Back to draft for revision
        break;
      case 'reject':
        updateData.status = 'draft';
        break;
    }

    // Update customSections with human review data
    const existingCustomSections = pkg.customSections || {};
    updateData.customSections = {
      ...existingCustomSections,
      humanReview: {
        action,
        reviewerId,
        reviewerName: reviewer?.name || 'User',
        notes,
        qualityOverride,
        reviewedAt: now.toISOString(),
      },
      // Override quality gate score if provided
      ...(qualityOverride !== undefined && {
        qualityGate: {
          ...existingCustomSections.qualityGate,
          score: qualityOverride,
          level: this.getLevel(qualityOverride),
          humanOverride: true,
        },
      }),
    };

    await packageRepo.update(packageId, updateData);

    logger.info('✅ Human review completed', {
      packageId,
      action,
      reviewerId,
      notes: notes?.substring(0, 100),
    });

    // Return updated package
    return packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'deliveredBy', 'reviewedBy'],
    }) as Promise<TaskDeliveryPackage>;
  }
}

