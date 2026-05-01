// TypeScript Interfaces for Landing Page Content
// Based on data-model.md

export interface LandingPageContent {
  meta: PageMeta;
  navigation: NavigationContent;
  hero: HeroContent;
  antiStatusQuo: AntiStatusQuoContent;
  deliverables: DeliverablesContent;
  howItWorks: HowItWorksContent;
  testimonials: TestimonialsContent;
  economics: EconomicsContent;
  finalCTA: FinalCTAContent;
  footer: FooterContent;
}

export interface PageMeta {
  title: string;
  description: string;
  keywords: string[];
  ogImage: string;
  twitterHandle: string;
}

export interface NavigationContent {
  logo: {
    text: string;
    href: string;
  };
  links: NavLink[];
  cta: CTAButton;
}

export interface NavLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface CTAButton {
  label: string;
  href: string;
  variant: 'primary' | 'secondary' | 'ghost';
}

export interface HeroContent {
  headline: {
    lines: string[];
  };
  subheadline: string;
  cta: {
    primary: CTAButton;
    secondary?: {
      label: string;
      href: string;
      duration?: string;
    };
  };
  visual?: {
    type: 'abstract' | 'mini-demo';
    src?: string;
    alt?: string;
  };
}

export interface AntiStatusQuoContent {
  sectionLabel: string;
  quote: {
    text: string;
    attribution: string;
  };
  statistics: Statistic[];
}

export interface Statistic {
  value: string;
  label: string;
  sublabel?: string;
}

export interface DeliverablesContent {
  headline: string;
  deliverables: Deliverable[];
  cta: CTAButton;
}

export interface Deliverable {
  id: string;
  title: string;
  description: string;
  previewImage: string;
  previewAlt: string;
}

export interface HowItWorksContent {
  steps: ProcessStep[];
}

export interface ProcessStep {
  number: string;
  title: string;
  description: string;
  example?: {
    type: 'input' | 'progress' | 'output';
    content: string | string[];
  };
  note?: string;
}

export interface TestimonialsContent {
  featured: Testimonial;
  secondary: Testimonial[];
}

export interface Testimonial {
  id: string;
  quote: string;
  author: {
    name: string;
    title: string;
    company: string;
    fundingStage: string;
  };
}

export interface EconomicsContent {
  headline: string;
  comparison: {
    traditional: ComparisonColumn;
    emotix: ComparisonColumn;
  };
  cta: CTAButton;
}

export interface ComparisonColumn {
  label: string;
  items: ComparisonItem[];
  total?: {
    label: string;
    value: string;
  };
  timeNote?: string;
}

export interface ComparisonItem {
  label: string;
  value: string;
}

export interface FinalCTAContent {
  headline: {
    lines: string[];
  };
  subheadline: string;
  cta: CTAButton;
}

export interface FooterContent {
  logo: string;
  columns: FooterColumn[];
  legal: {
    copyright: string;
    links: NavLink[];
  };
}

export interface FooterColumn {
  title: string;
  links: NavLink[];
}
