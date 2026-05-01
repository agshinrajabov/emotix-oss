import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../config/logger';
import type { RoastResult } from '../schemas/roast.schemas';

let fontData: ArrayBuffer | null = null;

async function loadFont(): Promise<ArrayBuffer> {
  if (fontData) return fontData;

  // Try to load Inter font from the landing page's node_modules or fallback
  const fontPaths = [
    path.join(__dirname, '../../node_modules/@fontsource/inter/files/inter-latin-700-normal.woff'),
    path.join(__dirname, '../../../landing-page/node_modules/next/dist/compiled/@next/font/google/inter-700.woff'),
  ];

  for (const fontPath of fontPaths) {
    try {
      const buffer = await fs.readFile(fontPath);
      fontData = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
      return fontData;
    } catch {
      continue;
    }
  }

  // Fetch Inter from Google Fonts as fallback
  try {
    const response = await fetch('https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZhrib2Bg-4.ttf');
    const buffer = await response.arrayBuffer();
    fontData = buffer;
    return fontData;
  } catch {
    throw new Error('Could not load Inter font for OG image generation');
  }
}

function getScoreColor(score: number): string {
  if (score >= 70) return '#10b981';
  if (score >= 40) return '#f59e0b';
  return '#ef4444';
}

export async function generateOGImage(result: RoastResult): Promise<Buffer> {
  const font = await loadFont();
  const hostname = new URL(result.url).hostname;
  const score = result.roast.overallScore;
  const verdict = result.roast.verdict;

  // Satori accepts React-element-like objects but its TS types expect ReactNode.
  // We cast to `any` since this is the documented non-JSX usage pattern.
  const svg = await satori(
    ({
      type: 'div',
      props: {
        style: {
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#0a0a0b',
          padding: '60px 80px',
          fontFamily: 'Inter',
        },
        children: [
          {
            type: 'div',
            props: {
              style: {
                fontSize: '120px',
                fontWeight: 700,
                color: getScoreColor(score),
                lineHeight: 1,
                letterSpacing: '-0.03em',
              },
              children: `${score}`,
            },
          },
          {
            type: 'div',
            props: {
              style: {
                fontSize: '28px',
                color: '#78716c',
                marginTop: '8px',
                fontWeight: 400,
              },
              children: '/100',
            },
          },
          {
            type: 'div',
            props: {
              style: {
                fontSize: '24px',
                color: '#fafaf9',
                marginTop: '32px',
                fontWeight: 600,
              },
              children: hostname,
            },
          },
          {
            type: 'div',
            props: {
              style: {
                fontSize: '20px',
                color: '#78716c',
                marginTop: '20px',
                textAlign: 'center' as const,
                maxWidth: '900px',
                lineHeight: 1.4,
              },
              children: `"${verdict.length > 120 ? verdict.slice(0, 117) + '...' : verdict}"`,
            },
          },
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute' as const,
                bottom: '40px',
                right: '60px',
                fontSize: '16px',
                color: '#6172f3',
                fontWeight: 600,
              },
              children: 'emotix.co/roast',
            },
          },
        ],
      },
    } as any),
    {
      width: 1200,
      height: 630,
      fonts: [
        {
          name: 'Inter',
          data: font,
          weight: 700,
          style: 'normal',
        },
      ],
    }
  );

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });

  const pngData = resvg.render();
  const pngBuffer = pngData.asPng();

  logger.info('OG image generated', { hash: result.id, size: pngBuffer.length });
  return Buffer.from(pngBuffer);
}
