'use client';

import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type LoadingVariant = 'full-page' | 'inline' | 'skeleton';

interface LoadingStateProps {
  variant?: LoadingVariant;
  message?: string;
  className?: string;
  rows?: number;
}

export function LoadingState({
  variant = 'inline',
  message = 'Loading...',
  className,
  rows = 3,
}: LoadingStateProps) {
  if (variant === 'full-page') {
    return (
      <div className={cn('flex h-[60vh] items-center justify-center', className)}>
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-accent-primary animate-spin mx-auto mb-3" />
          <p className="text-sm text-stone">{message}</p>
        </div>
      </div>
    );
  }

  if (variant === 'skeleton') {
    return (
      <div className={cn('space-y-3', className)}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-whisper" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-whisper" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-2 py-4', className)}>
      <Loader2 className="w-4 h-4 text-accent-primary animate-spin" />
      <span className="text-sm text-stone">{message}</span>
    </div>
  );
}
