import { z } from 'zod';
import { isBlockedDomain } from '../config/roast-blocklist';

// --- Request Schemas ---

export const RoastRequestSchema = z.object({
  url: z.string()
    .url('Please enter a valid URL')
    .refine(url => /^https?:\/\//.test(url), 'URL must start with http:// or https://')
    .refine(url => {
      try {
        const hostname = new URL(url).hostname;
        return !/(localhost|127\.0\.0\.1|0\.0\.0\.0|::1)/.test(hostname);
      } catch { return false; }
    }, 'Cannot roast localhost')
    .refine(url => {
      try {
        const hostname = new URL(url).hostname;
        return !/^\d+\.\d+\.\d+\.\d+$/.test(hostname);
      } catch { return false; }
    }, 'Cannot roast IP addresses'),
});

export type RoastRequest = z.infer<typeof RoastRequestSchema>;

// --- Response Schemas ---

export const RoastCategoryNameSchema = z.enum(['clarity', 'trust', 'cta', 'design', 'mobile', 'pricing']);

export type RoastCategoryName = z.infer<typeof RoastCategoryNameSchema>;

export const RoastCategorySchema = z.object({
  name: RoastCategoryNameSchema,
  score: z.number().int().min(1).max(10),
  weight: z.number().int(),
  comment: z.string().max(200),
});

export type RoastCategory = z.infer<typeof RoastCategorySchema>;

export const RoastAIOutputSchema = z.object({
  overallScore: z.number().int().min(0).max(100),
  verdict: z.string().max(150),
  categories: z.array(RoastCategorySchema).length(6),
  topFixes: z.array(z.string().max(200)).length(3),
});

export type RoastAIOutput = z.infer<typeof RoastAIOutputSchema>;

// --- Data Model Interfaces ---

export interface LighthouseScores {
  performance: number;
  seo: number;
  accessibility: number;
  bestPractices: number;
}

export interface PageData {
  title: string;
  metaDescription: string | null;
  ogTags: { title?: string; description?: string; image?: string };
  h1: string[];
  h2: string[];
  ctaButtons: string[];
  imageCount: number;
  hasPricingPage: boolean;
  hasMobileViewport: boolean;
  techStack: string[];
  wordCount: number;
  loadTimeMs: number;
}

export interface RoastResult {
  id: string;
  url: string;
  normalizedUrl: string;
  screenshotPath: string;
  lighthouse: LighthouseScores;
  pageData: PageData;
  roast: RoastAIOutput;
  createdAt: string;
  roastCount: number;
}

// --- Weights ---

export const CATEGORY_WEIGHTS: Record<RoastCategoryName, number> = {
  clarity: 25,
  trust: 20,
  cta: 20,
  design: 15,
  mobile: 10,
  pricing: 10,
};
