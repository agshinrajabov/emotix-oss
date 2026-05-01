'use client';

import { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export const CHART_COLORS = {
  accent: 'var(--accent)',
  success: 'var(--success)',
  error: 'var(--error)',
  warning: 'var(--warning)',
  info: 'var(--info)',
  stone: 'var(--stone)',
  whisper: 'var(--whisper)',
  palette: [
    'var(--accent)',
    'var(--success)',
    'var(--warning)',
    'var(--error)',
    'var(--info)',
    '#8b5cf6',
    '#ec4899',
    '#14b8a6',
  ],
};

interface ChartWrapperProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  height?: number;
}

export function ChartWrapper({
  title,
  subtitle,
  children,
  className,
  height = 300,
}: ChartWrapperProps) {
  return (
    <Card className={cn('border-whisper', className)}>
      {title && (
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-ink">{title}</CardTitle>
          {subtitle && <p className="text-xs text-stone">{subtitle}</p>}
        </CardHeader>
      )}
      <CardContent className="pt-0">
        <div style={{ height }}>{children}</div>
      </CardContent>
    </Card>
  );
}
