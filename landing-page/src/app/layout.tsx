import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Script from 'next/script';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Emotix — Your AI Market Research Team',
  description: 'Ask your AI research team anything about your market. Competitors, pricing, audience, trends — get evidence-backed research cards in minutes.',
  keywords: ['market research', 'competitive intelligence', 'competitor analysis', 'AI research', 'market analysis', 'audience research', 'startup research'],
  authors: [{ name: 'Emotix' }],
  metadataBase: new URL('https://emotix.co'),
  alternates: {
    canonical: '/',
  },
  icons: {
    icon: '/favicon.ico',
  },
  openGraph: {
    title: 'Emotix — Your AI Market Research Team',
    description: 'Conversational AI agents that research your market, analyze competitors, and stream results back to you in real time.',
    url: 'https://emotix.ai',
    siteName: 'Emotix',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Emotix — Your AI Market Research Team',
    description: 'Conversational AI agents that research your market and stream results in real time.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-6K679W2TH8"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-6K679W2TH8');
          `}
        </Script>
      </head>
      <body>
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>
        {children}

        {/* Schema 1: SoftwareApplication (existing) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              "name": "Emotix",
              "url": "https://emotix.co",
              "applicationCategory": "BusinessApplication",
              "description": "Conversational AI agents that research your market, analyze competitors, and stream results back to you in real time.",
              "operatingSystem": "WebBrowser",
              "datePublished": "2026-01-15",
              "dateModified": "2026-03-30",
              "offers": {
                "@type": "Offer",
                "price": "29.00",
                "priceCurrency": "USD"
              },
              "publisher": {
                "@type": "Organization",
                "name": "PxHurts OÜ",
                "logo": "https://emotix.co/logo.svg"
              }
            })
          }}
        />

        {/* Schema 2: Article — GEO best practice for AI search citation */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              "headline": "Emotix — Your AI Market Research Team",
              "description": "Ask your AI research team anything about your market. Get structured competitor analysis, market data, and audience insights backed by real evidence.",
              "author": { "@type": "Organization", "name": "PxHurts OÜ", "url": "https://emotix.co" },
              "publisher": { "@type": "Organization", "name": "PxHurts OÜ", "logo": { "@type": "ImageObject", "url": "https://emotix.co/logo.svg" } },
              "datePublished": "2026-01-15",
              "dateModified": "2026-03-30",
              "mainEntityOfPage": "https://emotix.co",
              "image": "https://emotix.co/images/og-image.png"
            })
          }}
        />

        {/* Schema 3: ItemList — deliverables catalog for AI search */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ItemList",
              "name": "Emotix AI Research Deliverables",
              "description": "Research deliverables produced by Emotix AI agents for startup founders",
              "numberOfItems": 6,
              "itemListElement": [
                { "@type": "ListItem", "position": 1, "name": "Market Validation Report", "description": "5-dimension scoring with evidence from Reddit, G2, ProductHunt, and 7+ sources" },
                { "@type": "ListItem", "position": 2, "name": "Competitor Landscape Analysis", "description": "Feature comparison matrix, strengths/weaknesses, pricing, and market positioning" },
                { "@type": "ListItem", "position": 3, "name": "User Personas", "description": "Evidence-informed persona profiles with goals, pain points, and behavioral patterns" },
                { "@type": "ListItem", "position": 4, "name": "Customer Journey Maps", "description": "Stage-by-stage user journey with touchpoints, friction points, and opportunities" },
                { "@type": "ListItem", "position": 5, "name": "Product Wireframes", "description": "Low-fidelity wireframes for key screens based on validated user needs" },
                { "@type": "ListItem", "position": 6, "name": "Go-to-Market Strategy", "description": "Positioning, channels, pricing strategy, and launch plan based on market evidence" }
              ]
            })
          }}
        />

        {/* Schema 4: FAQPage — AI search frequently asks these questions */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              "mainEntity": [
                { "@type": "Question", "name": "What is Emotix?", "acceptedAnswer": { "@type": "Answer", "text": "Emotix is an AI-powered platform that turns a single startup idea into market research, competitor analysis, user personas, and a complete product brief. You describe your idea in one sentence and AI agents research, analyze, and deliver results in real time." } },
                { "@type": "Question", "name": "How long does it take to validate a startup idea with Emotix?", "acceptedAnswer": { "@type": "Answer", "text": "Emotix delivers a full market validation report in 8-15 minutes, compared to 6-8 weeks for traditional consulting. Results stream into your chat in real time as AI agents work." } },
                { "@type": "Question", "name": "How much does Emotix cost?", "acceptedAnswer": { "@type": "Answer", "text": "Emotix offers a free tier with 30 credits per month. The Pro plan is $29/month for unlimited research. Traditional market research consulting costs $15,000+ for equivalent deliverables." } },
                { "@type": "Question", "name": "What research sources does Emotix use?", "acceptedAnswer": { "@type": "Answer", "text": "Emotix AI agents search Reddit, Hacker News, G2, ProductHunt, Capterra, and other platforms for real user complaints, competitor data, and market signals. All validation scores are backed by classified evidence from 100+ search results." } },
                { "@type": "Question", "name": "What deliverables do I get from Emotix?", "acceptedAnswer": { "@type": "Answer", "text": "You receive a market validation report with 5-dimension scoring, competitor landscape analysis, user personas, customer journey maps, wireframes, SWOT analysis, and go-to-market strategy — all generated from real market evidence." } }
              ]
            })
          }}
        />

        {/* Schema 5: HowTo — step-by-step process for AI search */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "HowTo",
              "name": "How to Research Your Market with Emotix",
              "description": "Three steps to get evidence-backed market research using AI agents",
              "totalTime": "PT15M",
              "step": [
                { "@type": "HowToStep", "position": 1, "name": "Ask a Research Question", "text": "Ask anything about your market. No forms, no templates. Example: 'Who are the top competitors to Calendly and what are their pricing strategies?'" },
                { "@type": "HowToStep", "position": 2, "name": "AI Agents Go to Work", "text": "Watch your research happen live as AI agents search Reddit, G2, ProductHunt and more. They analyze competitors, generate personas, and validate market demand in 8-15 minutes." },
                { "@type": "HowToStep", "position": 3, "name": "Get Structured Research Cards", "text": "Research cards appear in your conversation: competitor profiles, market data, user personas, pricing analysis. Ask follow-up questions or go deeper on any topic." }
              ]
            })
          }}
        />
      </body>
    </html>
  );
}
