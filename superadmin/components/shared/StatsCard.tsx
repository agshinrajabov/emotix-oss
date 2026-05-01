'use client';

import { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

type TrendDirection = 'up' | 'down' | 'neutral';

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  trend?: {
    value: string;
    direction: TrendDirection;
  };
  variant?: 'default' | 'accent' | 'success' | 'warning' | 'error';
  className?: string;
}

const variantStyles: Record<string, { icon: string; bg: string }> = {
  default: { icon: 'text-stone', bg: 'bg-paper' },
  accent: { icon: 'text-accent-primary', bg: 'bg-accent-dim' },
  success: { icon: 'text-success', bg: 'bg-success-bg' },
  warning: { icon: 'text-warning', bg: 'bg-warning-bg' },
  error: { icon: 'text-error', bg: 'bg-error-bg' },
};

const trendColors: Record<TrendDirection, string> = {
  up: 'text-success',
  down: 'text-error',
  neutral: 'text-stone',
};

export function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  variant = 'default',
  className,
}: StatsCardProps) {
  const styles = variantStyles[variant];

  return (
    <Card className={cn('border-whisper', className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-stone">{title}</p>
            <p className="text-2xl font-bold text-ink">{value}</p>
            {subtitle && (
              <p className="text-xs text-stone">{subtitle}</p>
            )}
            {trend && (
              <p className={cn('text-xs font-medium', trendColors[trend.direction])}>
                {trend.direction === 'up' && '↑ '}
                {trend.direction === 'down' && '↓ '}
                {trend.value}
              </p>
            )}
          </div>
          {Icon && (
            <div className={cn('rounded-lg p-2.5', styles.bg)}>
              <Icon size={20} className={styles.icon} />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
