const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co';

export interface RoastCategory {
  name: string;
  score: number;
  weight: number;
  comment: string;
}

export interface RoastData {
  id: string;
  url: string;
  screenshotUrl: string | null;
  lighthouse: {
    performance: number;
    seo: number;
    accessibility: number;
    bestPractices: number;
  };
  roast: {
    overallScore: number;
    verdict: string;
    categories: RoastCategory[];
    topFixes: string[];
  };
  cached: boolean;
  shareUrl: string;
  createdAt: string;
}

export interface RoastResponse {
  success: boolean;
  data?: RoastData;
  error?: string;
  retryAfter?: number;
  upsellUrl?: string;
}

export async function submitRoast(url: string): Promise<RoastResponse> {
  const res = await fetch(`${API_BASE}/api/roast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return res.json();
}

export async function getRoast(hash: string): Promise<RoastResponse> {
  const res = await fetch(`${API_BASE}/api/roast/${hash}`);
  return res.json();
}

export async function getRoastStats(): Promise<{ totalRoasts: number }> {
  try {
    const res = await fetch(`${API_BASE}/api/roast/stats`);
    const data = await res.json();
    return data.data || { totalRoasts: 0 };
  } catch {
    return { totalRoasts: 0 };
  }
}
