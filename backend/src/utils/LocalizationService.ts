/**
 * 🌍 Localization Service for Reports
 * 
 * Provides translations for common report labels and headers.
 * 🔒 NOTE: All output is hardcoded to English - no localization
 */

export type Locale = 'en' | 'tr';

export interface Translations {
  reportTitle: string;
  executiveSummary: string;
  researchOverview: string;
  researchActivities: string;
  totalDeliverables: string;
  userInterviews: string;
  journeyMaps: string;
  designs: string; // Previously wireframes
  surveys: string;
  totalParticipants: string;
  keyFindings: string;
  userQuotes: string;
  recommendations: string;
  detailedFindings: string;
  nextSteps: string;
  nextStepsDescription: string;
  generatedOn: string;
  participants: string;
  screens: string;
  // Interview Translations
  interviewSummary: string;
  keyInsights: string;
  demographics: string;
  transcript: string;
  // Survey Translations
  surveySummary: string;
  respondents: string;
  results: string;
  // Competitor Translations
  competitorAnalysis: string;
  ourProduct: string;
  competitors: string;
  strengths: string;
  weaknesses: string;
  marketPosition: string;
  opportunities: string;
  threats: string;
  swotAnalysis: string;
  critical: string;
  high: string;
  medium: string;
  low: string;
  analyzed: string;
  identified: string;
  competitorProfiles: string;
  featureMatrix: string;
  marketOpportunities: string;
  competitiveThreats: string;
  strategicRecommendations: string;
  actions: string;
  priority: string;
  effort: string;
}

const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    reportTitle: 'Comprehensive Research Report',
    executiveSummary: 'Executive Summary',
    researchOverview: 'Research Overview',
    researchActivities: 'Research Activities',
    totalDeliverables: 'Total Deliverables',
    userInterviews: 'User Interviews',
    journeyMaps: 'Journey Maps',
    designs: 'Design Screens',
    surveys: 'Surveys',
    totalParticipants: 'Total Participants',
    keyFindings: 'Key Findings',
    userQuotes: 'Notable User Quotes',
    recommendations: 'Strategic Recommendations',
    detailedFindings: 'Detailed Findings',
    nextSteps: 'Next Steps',
    nextStepsDescription: 'This comprehensive research report provides a solid foundation for informed decision-making. We recommend reviewing the detailed findings and implementing the strategic recommendations in phases, starting with high-impact, low-effort improvements.',
    generatedOn: 'Report generated on',
    participants: 'participants',
    screens: 'Screens',
    interviewSummary: 'Interview Summary',
    keyInsights: 'Key Insights',
    demographics: 'Demographics',
    transcript: 'Interview Transcript',
    surveySummary: 'Survey Summary',
    respondents: 'Respondents',
    results: 'Survey Results',
    competitorAnalysis: 'Competitor Analysis',
    ourProduct: 'Our Product',
    competitors: 'Competitors',
    strengths: 'Strengths',
    weaknesses: 'Weaknesses',
    marketPosition: 'Market Positioning',
    opportunities: 'Opportunities',
    threats: 'Threats',
    swotAnalysis: 'SWOT Analysis',
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    analyzed: 'analyzed',
    identified: 'identified',
    competitorProfiles: 'Competitor Profiles',
    featureMatrix: 'Feature Comparison Matrix',
    marketOpportunities: 'Market Opportunities',
    competitiveThreats: 'Competitive Threats',
    strategicRecommendations: 'Strategic Recommendations',
    actions: 'actions',
    priority: 'Priority',
    effort: 'Effort',
  },
  // 🔒 TR locale also uses English (no Turkish localization)
  tr: {
    reportTitle: 'Comprehensive Research Report',
    executiveSummary: 'Executive Summary',
    researchOverview: 'Research Overview',
    researchActivities: 'Research Activities',
    totalDeliverables: 'Total Deliverables',
    userInterviews: 'User Interviews',
    journeyMaps: 'Journey Maps',
    designs: 'Design Screens',
    surveys: 'Surveys',
    totalParticipants: 'Total Participants',
    keyFindings: 'Key Findings',
    userQuotes: 'Notable User Quotes',
    recommendations: 'Strategic Recommendations',
    detailedFindings: 'Detailed Findings',
    nextSteps: 'Next Steps',
    nextStepsDescription: 'This comprehensive research report provides a solid foundation for informed decision-making. We recommend reviewing the detailed findings and implementing the strategic recommendations in phases, starting with high-impact, low-effort improvements.',
    generatedOn: 'Report generated on',
    participants: 'participants',
    screens: 'Screens',
    interviewSummary: 'Interview Summary',
    keyInsights: 'Key Insights',
    demographics: 'Demographics',
    transcript: 'Interview Transcript',
    surveySummary: 'Survey Summary',
    respondents: 'Respondents',
    results: 'Survey Results',
    competitorAnalysis: 'Competitor Analysis',
    ourProduct: 'Our Product',
    competitors: 'Competitors',
    strengths: 'Strengths',
    weaknesses: 'Weaknesses',
    marketPosition: 'Market Positioning',
    opportunities: 'Opportunities',
    threats: 'Threats',
    swotAnalysis: 'SWOT Analysis',
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    analyzed: 'analyzed',
    identified: 'identified',
    competitorProfiles: 'Competitor Profiles',
    featureMatrix: 'Feature Comparison Matrix',
    marketOpportunities: 'Market Opportunities',
    competitiveThreats: 'Competitive Threats',
    strategicRecommendations: 'Strategic Recommendations',
    actions: 'actions',
    priority: 'Priority',
    effort: 'Effort',
  },
};

export class LocalizationService {
  /**
   * Get translations for a specific locale
   */
  static getTranslations(locale: Locale = 'en'): Translations {
    // 🔒 ALWAYS use English - no localization
    return TRANSLATIONS.en;
  }

  /**
   * Detect locale from text (heuristic)
   * 🔒 DISABLED: Always return English - all output should be in English
   */
  static detectLocale(_text: string): Locale {
    // Force English for all deliverables
    return 'en';
  }
}
