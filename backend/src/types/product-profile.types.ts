/**
 * Product Profile Types
 *
 * In-memory data structures for representing extracted product data
 * from URLs, app store listings, and web search results.
 * Used by ProductExtractionService to pass context to IntentClassifier and agents.
 */

export type ExtractionSourceType = 'website' | 'app_store' | 'play_store' | 'web_search' | 'review_site';
export type DataQuality = 'strong' | 'moderate' | 'weak';
export type UrlType = 'website' | 'app_store' | 'play_store' | 'other';
export type SessionMode = 'new_idea' | 'existing_product' | 'hybrid';

export interface PricingTier {
  name: string;
  price: string;
  features: string[];
}

export interface AppStoreMetadata {
  appId: string;
  appName: string;
  developer: string;
  rating: number;
  reviewCount: number;
  category: string;
  description: string;
  topReviews: string[];
  lastUpdated: string | null;
}

export interface PlayStoreMetadata {
  packageId: string;
  appName: string;
  developer: string;
  rating: number;
  installCount: string;
  category: string;
  description: string;
  topReviews: string[];
  lastUpdated: string | null;
}

export interface ReviewSummary {
  averageRating: number | null;
  totalReviews: number | null;
  topPositive: string[];
  topNegative: string[];
  source: string;
}

export interface ExtractionSource {
  type: ExtractionSourceType;
  url: string;
  extractedAt: string;
  dataQuality: DataQuality;
  summary: string;
}

export interface SiteSection {
  name: string;            // e.g., "Hero", "Features Grid"
  type: string;            // hero, features, pricing, testimonials, footer, form
  hasImage: boolean;
  contentSummary: string;
}

export interface SiteStructure {
  pages: string[];           // Detected page names from navigation
  navigationItems: string[]; // Menu items found
  sections: SiteSection[];
  platformType: string;      // web_app, dashboard, mobile_app
}

export interface ProductProfile {
  name: string;
  description: string;
  url: string | null;
  domain: string | null;
  category: string | null;
  features: string[];
  pricingTiers: PricingTier[];
  appStoreData: AppStoreMetadata | null;
  playStoreData: PlayStoreMetadata | null;
  reviews: ReviewSummary | null;
  sources: ExtractionSource[];
  extractedAt: string;
  confidence: number;
  targetCountry: string | null;
  targetMarket: string | null;
  siteStructure: SiteStructure | null;
}

export interface UrlExtractionResult {
  success: boolean;
  rawContent: string | null;
  structuredData: Partial<ProductProfile> | null;
  source: ExtractionSource;
  error?: string;
}

export interface ProductContext {
  productName: string;
  productCategory: string;
  analysisAngle: string;
}
