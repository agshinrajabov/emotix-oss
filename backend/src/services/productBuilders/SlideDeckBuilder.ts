import { Deliverable } from '../../models/Deliverable';
import { logger } from '../../config/logger';

export interface SlideData {
  title: string;
  content: string;
  notes?: string;
  layout?: 'title' | 'content' | 'comparison' | 'image' | 'closing';
  visualDescription?: string;
}

export interface SlideDeckProduct {
  type: 'slide_deck';
  data: {
    title: string;
    subtitle?: string;
    author?: string;
    theme: string;
    slides: SlideData[];
    totalSlides: number;
  };
  downloadFormats: string[];
}

/**
 * SlideDeckBuilder
 * 
 * Builds a slide deck product from slide_deck deliverables.
 * The output is the PRIMARY PRODUCT - an interactive presentation.
 */
export class SlideDeckBuilder {
  
  /**
   * Build a slide deck product from deliverables
   */
  static build(deliverables: Deliverable[]): SlideDeckProduct | null {
    // Find slide deck deliverables
    const slideDeliverables = deliverables.filter(d => 
      d.type === 'slide_deck' || d.type === 'pitch_deck'
    );

    if (slideDeliverables.length === 0) {
      logger.debug('SlideDeckBuilder: No slide deliverables found');
      return null;
    }

    // Get the most recent/complete slide deck
    const primarySlideDeliverable = slideDeliverables[slideDeliverables.length - 1];
    const content = primarySlideDeliverable.content as any;

    // Extract slides from the deliverable content
    let slides: SlideData[] = [];
    let title = primarySlideDeliverable.title || 'Presentation';
    let subtitle = '';
    let theme = 'professional';

    // Handle different content structures
    if (content?.data?.slides) {
      // Standard structure from slideDeckTool
      slides = content.data.slides;
      title = content.data.title || title;
      theme = content.data.theme || theme;
    } else if (content?.slides) {
      // Direct slides array
      slides = content.slides;
      title = content.title || title;
      theme = content.theme || theme;
    } else if (Array.isArray(content)) {
      // Array of slides directly
      slides = content;
    }

    // Ensure slides have proper structure
    const normalizedSlides: SlideData[] = slides.map((slide: any, index: number) => ({
      title: slide.title || `Slide ${index + 1}`,
      content: typeof slide.content === 'string' 
        ? slide.content 
        : Array.isArray(slide.content) 
          ? slide.content.join('\n') 
          : '',
      notes: slide.notes || slide.speakerNotes || '',
      layout: slide.layout || (index === 0 ? 'title' : 'content'),
      visualDescription: slide.visualDescription || slide.imageUrl || '',
    }));

    logger.info('SlideDeckBuilder: Built slide deck product', {
      title,
      slideCount: normalizedSlides.length,
      theme,
    });

    return {
      type: 'slide_deck',
      data: {
        title,
        subtitle,
        author: undefined,
        theme,
        slides: normalizedSlides,
        totalSlides: normalizedSlides.length,
      },
      downloadFormats: ['pptx', 'pdf'],
    };
  }

  /**
   * Extract supporting resources from non-slide deliverables
   */
  static extractSupportingContent(deliverables: Deliverable[]): {
    resources: { title: string; url?: string; type: string; }[];
    methodology?: string;
    analysis: { title: string; content: string; }[];
  } {
    const resources: { title: string; url?: string; type: string; }[] = [];
    const analysis: { title: string; content: string; }[] = [];
    let methodology = '';

    // Find research and analysis deliverables for supporting content
    const supportingDeliverables = deliverables.filter(d => 
      !['slide_deck', 'pitch_deck'].includes(d.type)
    );

    for (const d of supportingDeliverables) {
      // Web research becomes resources
      if (d.type === 'web_research') {
        const content = d.content as any;
        if (content?.data?.sources) {
          content.data.sources.forEach((source: any) => {
            resources.push({
              title: source.title || source.url,
              url: source.url,
              type: 'web_source',
            });
          });
        }
        if (content?.data?.summary) {
          analysis.push({
            title: 'Research Summary',
            content: content.data.summary,
          });
        }
      }

      // Competitor analysis becomes analysis
      if (d.type === 'competitor_analysis') {
        const content = d.content as any;
        analysis.push({
          title: d.title || 'Competitor Analysis',
          content: content?.data?.summary || JSON.stringify(content?.data || {}),
        });
      }

      // Interview/Survey becomes methodology + analysis
      if (d.type === 'user_interview' || d.type === 'survey_results') {
        methodology = `Conducted ${d.type.replace('_', ' ')} to gather insights.`;
        const content = d.content as any;
        if (content?.data?.keyFindings) {
          analysis.push({
            title: `${d.title} - Key Findings`,
            content: Array.isArray(content.data.keyFindings) 
              ? content.data.keyFindings.join('\n') 
              : content.data.keyFindings,
          });
        }
      }
    }

    return { resources, methodology, analysis };
  }
}
