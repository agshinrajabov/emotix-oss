import { Deliverable } from '../../models/Deliverable';
import { SlideDeckBuilder, SlideDeckProduct } from './SlideDeckBuilder';
import { logger } from '../../config/logger';

export type ProductType = 'software' | 'design' | 'presentation' | 'report' | 'campaign' | 'research' | 'academic';

export type PrimaryProductType = 'slide_deck' | 'code_repository' | 'design_gallery' | 'dashboard' | 'campaign_kit' | 'document';

export interface ProductBuildResult {
  productType: ProductType;
  primaryProduct: {
    type: PrimaryProductType;
    data: any;
    downloadFormats?: string[];
  } | null;
  supportingContent: {
    resources?: { title: string; url?: string; type: string; }[];
    methodology?: string;
    analysis?: { title: string; content: string; }[];
  };
}

/**
 * ProductBuilderFactory
 * 
 * Determines product type and builds the appropriate primary product.
 * Philosophy: "Product, Not Report" - output the ACTUAL deliverable, not a report ABOUT it.
 */
export class ProductBuilderFactory {
  
  /**
   * Detect the product type based on deliverables
   */
  static detectProductType(deliverables: Deliverable[]): ProductType {
    const types = deliverables.map(d => d.type);
    
    // Priority-based detection (most specific first)
    
    // 1. Presentation: Contains slide decks
    if (types.some(t => ['slide_deck', 'pitch_deck'].includes(t))) {
      return 'presentation';
    }

    // 2. Software: Contains code artifacts
    if (types.some(t => ['code_component', 'code_module', 'api_documentation', 'database_schema'].includes(t))) {
      return 'software';
    }

    // 3. Design: Contains UI/UX artifacts
    if (types.some(t => ['ui_design', 'wireframe', 'mobile_app_design', 'user_flow'].includes(t))) {
      return 'design';
    }

    // 4. Marketing Campaign: Contains marketing assets
    if (types.some(t => ['social_media_content', 'email_template', 'ad_copy', 'landing_page'].includes(t))) {
      return 'campaign';
    }

    // 5. Research: Contains research artifacts
    if (types.some(t => ['competitor_analysis', 'user_interview', 'survey', 'persona', 'journey_map'].includes(t))) {
      return 'research';
    }

    // 6. Default: Standard report
    return 'report';
  }

  /**
   * Build product from deliverables
   */
  static build(deliverables: Deliverable[]): ProductBuildResult {
    const productType = this.detectProductType(deliverables);
    
    logger.info('ProductBuilderFactory: Building product', {
      productType,
      deliverableCount: deliverables.length,
      deliverableTypes: deliverables.map(d => d.type),
    });

    switch (productType) {
      case 'presentation':
        return this.buildPresentation(deliverables);
      
      case 'software':
        return this.buildSoftware(deliverables);
      
      case 'design':
        return this.buildDesign(deliverables);
      
      case 'campaign':
        return this.buildCampaign(deliverables);
      
      case 'research':
        return this.buildResearch(deliverables);
      
      default:
        return this.buildReport(deliverables);
    }
  }

  /**
   * Build product based on PROJECT CATEGORY (source of truth)
   * This is the preferred method for workflow completion
   */
  static buildFromProjectCategory(
    projectCategory: string,
    deliverables: Deliverable[]
  ): ProductBuildResult {
    // Map projectCategory to productType
    const categoryToProductType: Record<string, ProductType> = {
      'academic_research': 'presentation',   // → slide_deck
      'business_strategy': 'presentation',   // → pitch_deck / slide_deck
      'software_development': 'software',    // → code_repository
      'design_product': 'design',            // → design_gallery
      'marketing_campaign': 'campaign',      // → campaign_kit
      'data_analysis': 'research',           // → dashboard
      'content_creation': 'report',          // → document
      'general': 'report',                   // → document
    };

    const productType = categoryToProductType[projectCategory] || 'report';
    
    logger.info('ProductBuilderFactory: Building from project category', {
      projectCategory,
      mappedProductType: productType,
      deliverableCount: deliverables.length,
    });

    switch (productType) {
      case 'presentation':
        return this.buildPresentation(deliverables);
      
      case 'software':
        return this.buildSoftware(deliverables);
      
      case 'design':
        return this.buildDesign(deliverables);
      
      case 'campaign':
        return this.buildCampaign(deliverables);
      
      case 'research':
        return this.buildResearch(deliverables);
      
      default:
        return this.buildReport(deliverables);
    }
  }

  /**
   * Build presentation product
   */
  private static buildPresentation(deliverables: Deliverable[]): ProductBuildResult {
    const slideProduct = SlideDeckBuilder.build(deliverables);
    const supporting = SlideDeckBuilder.extractSupportingContent(deliverables);

    return {
      productType: 'presentation',
      primaryProduct: slideProduct,
      supportingContent: supporting,
    };
  }

  /**
   * Build software product (placeholder - to be implemented)
   */
  private static buildSoftware(deliverables: Deliverable[]): ProductBuildResult {
    // TODO: Implement CodeRepositoryBuilder
    const codeDeliverables = deliverables.filter(d => 
      ['code_component', 'code_module', 'api_documentation', 'database_schema'].includes(d.type)
    );

    const files = codeDeliverables.map(d => ({
      name: d.title || 'file.ts',
      content: (d.content as any)?.data?.code || (d.content as any)?.code || '',
      language: (d.content as any)?.data?.language || 'typescript',
    }));

    return {
      productType: 'software',
      primaryProduct: {
        type: 'code_repository',
        data: { files },
        downloadFormats: ['zip'],
      },
      supportingContent: {
        resources: [],
        analysis: [],
      },
    };
  }

  /**
   * Build design product (placeholder - to be implemented)
   */
  private static buildDesign(deliverables: Deliverable[]): ProductBuildResult {
    const designDeliverables = deliverables.filter(d => 
      ['ui_design', 'wireframe', 'mobile_app_design', 'user_flow'].includes(d.type)
    );

    const designs = designDeliverables.map(d => ({
      title: d.title,
      type: d.type,
      content: d.content,
      thumbnail: d.thumbnail,
    }));

    return {
      productType: 'design',
      primaryProduct: {
        type: 'design_gallery',
        data: { designs },
        downloadFormats: ['png', 'svg', 'pdf'],
      },
      supportingContent: {
        resources: [],
        analysis: [],
      },
    };
  }

  /**
   * Build campaign product (placeholder - to be implemented)
   */
  private static buildCampaign(deliverables: Deliverable[]): ProductBuildResult {
    const campaignDeliverables = deliverables.filter(d => 
      ['social_media_content', 'email_template', 'ad_copy', 'landing_page'].includes(d.type)
    );

    const assets = campaignDeliverables.map(d => ({
      title: d.title,
      type: d.type,
      content: d.content,
    }));

    return {
      productType: 'campaign',
      primaryProduct: {
        type: 'campaign_kit',
        data: { assets },
        downloadFormats: ['zip'],
      },
      supportingContent: {
        resources: [],
        analysis: [],
      },
    };
  }

  /**
   * Build research product
   */
  private static buildResearch(deliverables: Deliverable[]): ProductBuildResult {
    // Research becomes a dashboard with insights
    const insights: { title: string; content: string; }[] = [];
    const resources: { title: string; url?: string; type: string; }[] = [];

    for (const d of deliverables) {
      const content = d.content as any;
      if (content?.data?.keyFindings) {
        insights.push({
          title: d.title,
          content: Array.isArray(content.data.keyFindings) 
            ? content.data.keyFindings.join('\n') 
            : content.data.keyFindings,
        });
      }
      if (content?.data?.sources) {
        content.data.sources.forEach((s: any) => {
          resources.push({ title: s.title || s.url, url: s.url, type: 'source' });
        });
      }
    }

    return {
      productType: 'research',
      primaryProduct: {
        type: 'dashboard',
        data: { 
          insights,
          charts: [], // Could be populated from data_visualization deliverables
        },
        downloadFormats: ['pdf'],
      },
      supportingContent: {
        resources,
        methodology: 'Research conducted using AI-powered analysis tools.',
        analysis: insights,
      },
    };
  }

  /**
   * Build standard report (fallback)
   */
  private static buildReport(deliverables: Deliverable[]): ProductBuildResult {
    return {
      productType: 'report',
      primaryProduct: {
        type: 'document',
        data: { artifacts: deliverables.map(d => d.id) },
        downloadFormats: ['pdf'],
      },
      supportingContent: {
        resources: [],
        analysis: [],
      },
    };
  }
}
