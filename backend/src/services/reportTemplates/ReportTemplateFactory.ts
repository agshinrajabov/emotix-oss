/**
 * ReportTemplateFactory - Creates report templates using centralized configuration
 * 
 * This factory uses ReportConfigService as the SINGLE SOURCE OF TRUTH
 * for all tool → report type mappings. No hardcoded keywords here!
 * 
 * @author Emotix Team
 * @version 2.0.0 - Professional Architecture Refactor
 */

import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { InterviewReportTemplate } from './InterviewReportTemplate';
import { CompetitorReportTemplate } from './CompetitorReportTemplate';
import { JourneyMapReportTemplate } from './JourneyMapReportTemplate';
import { SurveyReportTemplate } from './SurveyReportTemplate';
import { WireframeReportTemplate } from './WireframeReportTemplate';
import { StrategicVisionReportTemplate } from './StrategicVisionReportTemplate';
import { ComprehensiveReportTemplate } from './ComprehensiveReportTemplate';
import { ReportType } from '../../types/ReportLayout';
import { ReportConfigService } from '../ReportConfigService';
import { logger } from '../../config/logger';

/**
 * Factory for creating appropriate report templates based on deliverable types
 */
export class ReportTemplateFactory {
  /**
   * Create the appropriate report template based on context
   * Uses ReportConfigService for all type determination
   */
  static createTemplate(context: ReportContext): BaseReportTemplate {
    // Use centralized service to determine report type from deliverables
    // 🔧 FIX: Pass task info for fallback inference when no deliverables exist
    // ✅ NEW: Pass hasSubtasks to ensure parent tasks get comprehensive reports
    const reportType = ReportConfigService.getReportTypeForDeliverables(
      context.deliverables,
      {
        parentTaskId: context.task.parentTaskId,
        title: context.task.title,
        requiredTool: context.task.requiredTool,
        hasSubtasks: context.hasSubtasks, // ✅ NEW: Flag for parent task detection
      }
    );
    const templateCategory = ReportConfigService.getTemplateCategoryForReportType(reportType);
    
    logger.info('📝 Creating report template (via ReportConfigService)', {
      reportType,
      templateCategory,
      taskId: context.task.id,
      deliverableCount: context.deliverables.length,
      deliverableTypes: context.deliverables.map(d => d.type),
      hasSubtasks: context.hasSubtasks, // ✅ Log for debugging
    });

    // Create the appropriate template based on category
    // Pass reportType to template so it knows what it's rendering
    return this.createTemplateByCategory(templateCategory, reportType, context);
  }

  /**
   * Create template instance by category
   * Each template receives the actual reportType for proper rendering
   */
  private static createTemplateByCategory(
    category: 'interview' | 'journey' | 'competitor' | 'survey' | 'wireframe' | 'strategic',
    reportType: ReportType,
    context: ReportContext
  ): BaseReportTemplate {
    // 🎯 SPECIAL CASE: Comprehensive reports for multi-tool tasks
    if (reportType === 'comprehensive') {
      logger.info('📊 Creating ComprehensiveReportTemplate for multi-tool task', {
        deliverableCount: context.deliverables.length,
        deliverableTypes: context.deliverables.map(d => d.type),
      });
      return new ComprehensiveReportTemplate(reportType, context);
    }

    switch (category) {
      case 'interview':
        // Interview template handles: interview, persona, heuristic_evaluation
        return new InterviewReportTemplate(reportType, context);
      
      case 'journey':
        // Journey template handles: journey, mind_map, chart, information_architecture, flowchart
        return new JourneyMapReportTemplate(reportType, context);
      
      case 'competitor':
        return new CompetitorReportTemplate(reportType, context);
      
      case 'survey':
        return new SurveyReportTemplate(reportType, context);
      
      case 'wireframe':
        return new WireframeReportTemplate(reportType, context);

      case 'strategic':
        return new StrategicVisionReportTemplate(reportType, context);
      
      default:
        // Fallback to interview template
        logger.warn('⚠️ Unknown template category, falling back to interview', { category, reportType });
        return new InterviewReportTemplate(reportType, context);
    }
  }

  /**
   * Get recommended report type based on task description
   * 
   * @deprecated This method is deprecated. Report type should come from deliverables
   * via ReportConfigService. Use createTemplate() instead.
   */
  static getRecommendedReportType(_taskTitle: string, _taskDescription?: string): ReportType {
    // This method is kept for backwards compatibility but should be deprecated
    // in favor of letting the tool execution determine the deliverable type,
    // which then determines the report type via ReportConfigService
    
    logger.warn('⚠️ getRecommendedReportType is deprecated - report type should come from deliverables');
    
    // Return a generic type - actual type will be determined from deliverables
    return 'research';
  }
}
