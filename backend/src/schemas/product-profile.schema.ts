/**
 * Zod schemas for ProductProfile validation.
 * Used to validate AI-extracted product data before injection into prompts.
 */
import { z } from 'zod';

export const pricingTierSchema = z.object({
  name: z.string().max(100),
  price: z.string().max(50),
  features: z.array(z.string().max(200)).max(5).default([]),
});

export const appStoreMetadataSchema = z.object({
  appId: z.string().max(50),
  appName: z.string().max(200),
  developer: z.string().max(200),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().min(0),
  category: z.string().max(100),
  description: z.string().max(500),
  topReviews: z.array(z.string().max(500)).max(5).default([]),
  lastUpdated: z.string().nullable().default(null),
});

export const playStoreMetadataSchema = z.object({
  packageId: z.string().max(200),
  appName: z.string().max(200),
  developer: z.string().max(200),
  rating: z.number().min(0).max(5),
  installCount: z.string().max(50),
  category: z.string().max(100),
  description: z.string().max(500),
  topReviews: z.array(z.string().max(500)).max(5).default([]),
  lastUpdated: z.string().nullable().default(null),
});

export const reviewSummarySchema = z.object({
  averageRating: z.number().min(0).max(5).nullable().default(null),
  totalReviews: z.number().min(0).nullable().default(null),
  topPositive: z.array(z.string().max(200)).max(3).default([]),
  topNegative: z.array(z.string().max(200)).max(3).default([]),
  source: z.string().max(50),
});

export const extractionSourceSchema = z.object({
  type: z.enum(['website', 'app_store', 'play_store', 'web_search', 'review_site']),
  url: z.string().max(2000),
  extractedAt: z.string(),
  dataQuality: z.enum(['strong', 'moderate', 'weak']),
  summary: z.string().max(100),
});

export const siteSectionSchema = z.object({
  name: z.string().max(100),
  type: z.string().max(50),
  hasImage: z.boolean(),
  contentSummary: z.string().max(300),
});

export const siteStructureSchema = z.object({
  pages: z.array(z.string().max(100)).max(20).default([]),
  navigationItems: z.array(z.string().max(100)).max(30).default([]),
  sections: z.array(siteSectionSchema).max(20).default([]),
  platformType: z.string().max(50).default('website'),
});

export const productProfileSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).default(''),
  url: z.string().max(2000).nullable().default(null),
  domain: z.string().max(200).nullable().default(null),
  category: z.string().max(100).nullable().default(null),
  features: z.array(z.string().max(200)).max(10).default([]),
  pricingTiers: z.array(pricingTierSchema).max(5).default([]),
  appStoreData: appStoreMetadataSchema.nullable().default(null),
  playStoreData: playStoreMetadataSchema.nullable().default(null),
  reviews: reviewSummarySchema.nullable().default(null),
  sources: z.array(extractionSourceSchema).max(5).default([]),
  extractedAt: z.string(),
  confidence: z.number().min(0).max(1),
  targetCountry: z.string().max(100).nullable().default(null),
  targetMarket: z.string().max(100).nullable().default(null),
  siteStructure: siteStructureSchema.nullable().default(null),
});

export type ProductProfileDto = z.infer<typeof productProfileSchema>;
