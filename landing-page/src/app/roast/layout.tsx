import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Roast My Startup — Free AI Website Critique | Emotix',
  description: "Get your startup's landing page roasted by AI. Honest feedback on clarity, trust, CTA, design, mobile, and pricing — in 30 seconds.",
  openGraph: {
    title: 'Roast My Startup — Free AI Website Critique | Emotix',
    description: "Get your startup's landing page roasted by AI. Brutally honest, actually useful.",
    url: 'https://emotix.co/roast',
    siteName: 'Emotix',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Roast My Startup — Free AI Website Critique',
    description: "Get your startup's landing page roasted by AI in 30 seconds.",
  },
};

export default function RoastLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
