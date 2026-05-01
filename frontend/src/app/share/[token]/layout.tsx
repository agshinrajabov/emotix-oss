import type { Metadata } from 'next';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface ShareLayoutProps {
  children: React.ReactNode;
  params: { token: string };
}

export async function generateMetadata({
  params,
}: ShareLayoutProps): Promise<Metadata> {
  const fallbackTitle = 'Report | Emotix';
  const fallbackDescription =
    'AI-generated product research report by Emotix — the AI Team Platform.';

  try {
    const res = await fetch(
      `${API_URL}/api/delivery-packages/public/${params.token}`,
      { next: { revalidate: 60 } }
    );

    if (!res.ok) {
      return {
        title: fallbackTitle,
        description: fallbackDescription,
      };
    }

    const json = await res.json();
    const pkg = json.data;

    const title = pkg?.title
      ? `${pkg.title} | Emotix`
      : fallbackTitle;

    const description = pkg?.executiveSummary
      ? pkg.executiveSummary.substring(0, 160)
      : fallbackDescription;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'article',
        siteName: 'Emotix',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
      },
    };
  } catch {
    return {
      title: fallbackTitle,
      description: fallbackDescription,
    };
  }
}

export default function ShareLayout({ children }: ShareLayoutProps) {
  return <>{children}</>;
}
