import { logger } from '../config/logger';

export type DeviceType = 'mobile' | 'desktop' | 'tablet';

/**
 * Platform Context Utility
 * 
 * Centralized logic for determining target platforms and device types
 * across all AI tools (Wireframes, Design, Code Generation).
 * 
 * Future-proofs the system by abstracting platform detection logic.
 */
export class PlatformContext {
  
  /**
   * Resolve the best device type for a given task/project context
   * @param task The task object containing project context
   * @param requestedType Optional requested device type from the prompt
   */
  static resolveDeviceType(task: any, requestedType?: string): DeviceType {
    const project = task?.project;
    
    logger.debug('🔍 PlatformContext resolving device type', {
      taskId: task?.id,
      projectType: project?.projectType,
      requestedType
    });

    // 1. Explicit Project Type (Highest Priority)
    if (project?.projectType) {
      const type = project.projectType.toLowerCase();
      if (['mobile_app', 'mobile', 'ios', 'android'].includes(type)) return 'mobile';
      if (['web_app', 'website', 'webapp', 'platform'].includes(type)) return 'desktop';
    }

    // 2. Technical Context Platforms (The "Professional" Source)
    // This data comes from ProjectIntentAnalyzer -> TechnicalSpecs
    const platforms = Array.isArray(project?.technicalContext?.platform) 
      ? project.technicalContext.platform 
      : [];
      
    const hasWeb = platforms.some((p: string) => ['web', 'website', 'webapp', 'browser'].includes(p.toLowerCase()));
    const hasMobile = platforms.some((p: string) => ['mobile', 'ios', 'android', 'flutter', 'react-native'].includes(p.toLowerCase()));

    if (hasWeb && !hasMobile) return 'desktop';
    if (hasMobile && !hasWeb) return 'mobile';

    // 3. Semantic Analysis Fallback (The "Smart" Source)
    // Catches generic project types (Analysis, Strategy) that target specific platforms
    const textContext = `${project?.name || ''} ${project?.description || ''} ${task?.title || ''} ${task?.description || ''}`.toLowerCase();
    
    if (textContext.includes('website') || textContext.includes('desktop') || textContext.includes('web app') || textContext.includes('dashboard') || textContext.includes('portal')) {
      logger.info('🖥️ PlatformContext: Detected web keywords, forcing Desktop', { context: textContext.slice(0, 50) });
      return 'desktop';
    }
    
    if (textContext.includes('mobile app') || textContext.includes('ios') || textContext.includes('android') || textContext.includes('phone')) {
      logger.info('📱 PlatformContext: Detected mobile keywords, forcing Mobile', { context: textContext.slice(0, 50) });
      return 'mobile';
    }

    // 4. Default to requested type or fallback to Desktop (standard for business/strategy)
    // If requestedType is provided and valid, use it. Otherwise Desktop.
    if (requestedType && ['mobile', 'desktop', 'tablet'].includes(requestedType)) {
      return requestedType as DeviceType;
    }

    return 'desktop';
  }
}
