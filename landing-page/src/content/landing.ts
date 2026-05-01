import { LandingPageContent } from '@/types/content';

export const content: LandingPageContent = {
  meta: {
    title: 'Emotix — Your AI Market Research Team',
    description: 'Ask your AI research team anything about your market. Competitors, pricing, audience, trends — get evidence-backed research cards in minutes.',
    keywords: ['market research', 'competitive intelligence', 'competitor analysis', 'AI research', 'market analysis', 'startup research'],
    ogImage: '/og-image.png',
    twitterHandle: '@emotix',
  },

  navigation: {
    logo: {
      text: 'EMOTIX',
      href: '/',
    },
    links: [
      { label: 'Product', href: '#deliverables' },
      { label: 'Pricing', href: '#economics' },
      { label: 'Blog', href: '/blog' },
      { label: 'Roast My Startup', href: '/roast' },
    ],
    cta: {
      label: 'Start Researching',
      href: 'https://app.emotix.co/register',
      variant: 'primary',
    },
  },

  hero: {
    headline: {
      lines: [
        'ASK YOUR AI',
        'RESEARCH TEAM',
        'ANYTHING.',
      ],
    },
    subheadline: 'Ask anything about your market — competitors, pricing, audience, trends. AI agents search real sources and deliver structured research cards in minutes.',
    cta: {
      primary: {
        label: 'Start Researching',
        href: 'https://app.emotix.co/start',
        variant: 'primary',
      },
      secondary: {
        label: 'Watch it work',
        href: '#how-it-works',
        duration: '2 min',
      },
    },
  },

  antiStatusQuo: {
    sectionLabel: 'THE OLD WAY',
    quote: {
      text: 'We spent 3 months on market research before realizing our assumptions were completely wrong. By then, we\'d burned through half our runway.',
      attribution: '— A founder who wishes they\'d known better',
    },
    statistics: [
      {
        value: '6 WEEKS',
        label: 'Average time',
        sublabel: 'for market research',
      },
      {
        value: '$15,000+',
        label: 'Cost of hiring',
        sublabel: 'a research consultant',
      },
      {
        value: '10+',
        label: 'TOOLS',
        sublabel: 'Required for proper market research',
      },
    ],
  },

  deliverables: {
    headline: 'WHAT YOUR AI TEAM DELIVERS',
    deliverables: [
      {
        id: 'market-research',
        title: 'Market Research',
        description: 'TAM/SAM/SOM analysis, market trends, growth projections',
        previewImage: '/images/deliverables/market-research.svg',
        previewAlt: 'Market research report preview showing TAM analysis',
      },
      {
        id: 'competitor-analysis',
        title: 'Competitor Analysis',
        description: 'Competitive landscape matrix, feature comparison, positioning',
        previewImage: '/images/deliverables/competitor-analysis.svg',
        previewAlt: 'Competitor analysis matrix preview',
      },
      {
        id: 'user-personas',
        title: 'User Personas',
        description: 'Detailed personas with demographics, pain points, goals',
        previewImage: '/images/deliverables/user-personas.svg',
        previewAlt: 'User persona card preview',
      },
      {
        id: 'journey-maps',
        title: 'Journey Maps',
        description: 'User journey visualization from awareness to advocacy',
        previewImage: '/images/deliverables/journey-maps.svg',
        previewAlt: 'User journey map preview',
      },
      {
        id: 'product-brief',
        title: 'Product Brief',
        description: 'Complete PRD with features, requirements, success metrics',
        previewImage: '/images/deliverables/product-brief.svg',
        previewAlt: 'Product brief document preview',
      },
      {
        id: 'gtm-strategy',
        title: 'GTM Strategy',
        description: 'Go-to-market plan with channels, messaging, launch phases',
        previewImage: '/images/deliverables/gtm-strategy.svg',
        previewAlt: 'GTM strategy document preview',
      },
    ],
    cta: {
      label: 'See example results',
      href: 'https://app.emotix.co/start',
      variant: 'secondary',
    },
  },

  howItWorks: {
    steps: [
      {
        number: '01',
        title: 'ASK A RESEARCH QUESTION',
        description: 'No forms. No templates. Just ask: "Who are my competitors?" "What\'s the market size?" "How should I price this?"',
        example: {
          type: 'input',
          content: 'Who are the top competitors to Calendly and what are their pricing strategies?',
        },
      },
      {
        number: '02',
        title: 'AI AGENTS GO TO WORK',
        description: 'Watch your research happen live.',
        example: {
          type: 'progress',
          content: [
            'Researching market size...',
            'Analyzing 12 competitors...',
            'Generating user personas...',
            'Drafting product requirements...',
          ],
        },
        note: 'Average time: 8-15 minutes.',
      },
      {
        number: '03',
        title: 'GET STRUCTURED RESEARCH CARDS',
        description: 'Watch as result cards — competitor profiles, market data, user personas — appear directly in your conversation. Ask follow-up questions anytime.',
      },
    ],
  },

  testimonials: {
    featured: {
      id: 'testimonial-1',
      quote: 'I asked about my market and got a competitor analysis in minutes — more thorough than the $8,000 report we got from a consultant. And I could dig deeper with follow-ups right in the chat.',
      author: {
        name: 'Marcus Johnson',
        title: 'CEO',
        company: 'InnovateCo',
        fundingStage: 'Series A • Fintech',
      },
    },
    secondary: [
      {
        id: 'testimonial-2',
        quote: 'This is what I needed 6 months ago. Would\'ve saved us $40k in bad assumptions.',
        author: {
          name: 'Sarah Chen',
          title: 'Founder',
          company: 'TechStartup',
          fundingStage: 'Seed',
        },
      },
      {
        id: 'testimonial-3',
        quote: 'Finally, a tool that understands what founders actually need.',
        author: {
          name: 'Priya Patel',
          title: 'Solo Founder',
          company: 'DesignFlow',
          fundingStage: 'Pre-seed',
        },
      },
    ],
  },

  economics: {
    headline: 'THE MATH IS SIMPLE',
    comparison: {
      traditional: {
        label: 'TRADITIONAL APPROACH',
        items: [
          { label: 'Market Research', value: '$3,000' },
          { label: 'Competitor Analysis', value: '$2,500' },
          { label: 'User Interviews', value: '$4,000' },
          { label: 'Persona Development', value: '$2,000' },
          { label: 'Product Requirements', value: '$3,500' },
        ],
        total: {
          label: 'TOTAL',
          value: '$15,000+',
        },
        timeNote: '+ 6-8 weeks waiting',
      },
      emotix: {
        label: 'EMOTIX',
        items: [
          { label: 'Starter: 30 queries/month', value: '$19/month' },
          { label: 'Pro: Unlimited queries', value: '$49/month' },
          { label: 'Annual Pro (save 20%)', value: '$39/month' },
        ],
        total: {
          label: '14-day free trial',
          value: '$0 to start',
        },
        timeNote: '+ Ready in minutes',
      },
    },
    cta: {
      label: 'Start 14-Day Free Trial — No credit card required',
      href: 'https://app.emotix.co/start',
      variant: 'primary',
    },
  },

  finalCTA: {
    headline: {
      lines: [
        'STOP GUESSING.',
        'START KNOWING.',
      ],
    },
    subheadline: '14-day free trial. No credit card required.',
    cta: {
      label: 'Start Researching',
      href: 'https://app.emotix.co/start',
      variant: 'primary',
    },
  },

  footer: {
    logo: 'EMOTIX',
    columns: [
      {
        title: 'Product',
        links: [
          { label: 'Features', href: '#deliverables' },
          { label: 'Pricing', href: '#economics' },
        ],
      },
      {
        title: 'Resources',
        links: [
          { label: 'Blog', href: '/blog' },
          { label: 'Docs', href: '/docs' },
        ],
      },
      {
        title: 'Company',
        links: [
          { label: 'About', href: '/about' },
          { label: 'Careers', href: '/careers' },
          { label: 'Contact', href: '/contact' },
        ],
      },
    ],
    legal: {
      copyright: '© 2026 PxHurts OÜ. All rights reserved.',
      links: [
        { label: 'Privacy', href: '/privacy' },
        { label: 'Terms', href: '/terms' },
      ],
    },
  },
};
