import { BaseReportTemplate, ReportContext } from '../reportTemplates/BaseReportTemplate';
import { SoftwareProductTemplate } from './SoftwareProductTemplate';
import { logger } from '../../config/logger';

export class ProductTemplateFactory {
  static createTemplate(
    productType: 'software' | 'design' | 'presentation' | 'report' | 'campaign',
    context: ReportContext
  ): BaseReportTemplate | null {
    
    logger.info('🏭 Creating product template', {
      productType,
      taskId: context.task.id
    });

    switch (productType) {
      case 'software':
        return new SoftwareProductTemplate(context);
      
      // TODO: Implement other templates
      case 'design':
        // return new DesignProductTemplate(context);
        return null; // Fallback to ReportTemplateFactory
      
      case 'presentation':
        // return new PresentationProductTemplate(context);
        return null; // Fallback to ReportTemplateFactory
        
      case 'campaign':
        // return new CampaignProductTemplate(context);
        return null; // Fallback to ReportTemplateFactory

      default:
        return null; // Fallback to standard report
    }
  }
}
