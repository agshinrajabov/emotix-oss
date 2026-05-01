import { ReactNode, ElementType, CSSProperties } from 'react';
import { cn } from '@/lib/utils';

// ============================================================
// Heading Component
// ============================================================

type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type HeadingSize = 'hero' | '5xl' | '4xl' | '3xl' | '2xl' | 'xl' | 'lg';

export interface HeadingProps {
  children: ReactNode;
  as?: HeadingLevel;
  size?: HeadingSize;
  className?: string;
  balance?: boolean;
  style?: CSSProperties;
}

const headingSizeClasses: Record<HeadingSize, string> = {
  hero: 'text-scale-hero tracking-tighter leading-none',
  '5xl': 'text-scale-5xl tracking-tighter leading-none',
  '4xl': 'text-scale-4xl tracking-tighter leading-none',
  '3xl': 'text-scale-3xl tracking-tight leading-tight',
  '2xl': 'text-scale-2xl tracking-tight leading-tight',
  xl: 'text-scale-xl leading-snug',
  lg: 'text-scale-lg leading-snug',
};

export function Heading({
  children,
  as: Component = 'h2',
  size = '2xl',
  className = '',
  balance = false,
  style,
}: HeadingProps) {
  return (
    <Component
      className={cn(
        'font-bold text-ink',
        headingSizeClasses[size],
        balance && 'text-balance',
        className
      )}
      style={style}
    >
      {children}
    </Component>
  );
}

// ============================================================
// Text Component
// ============================================================

type TextSize = 'xs' | 'sm' | 'base' | 'lg' | 'xl';
type TextWeight = 'normal' | 'medium' | 'semibold' | 'bold';
type TextColor = 'ink' | 'stone' | 'accent' | 'error' | 'success' | 'warning' | 'inherit';
type TextLeading = 'none' | 'tight' | 'snug' | 'normal' | 'relaxed';

export interface TextProps {
  children: ReactNode;
  as?: ElementType;
  size?: TextSize;
  weight?: TextWeight;
  color?: TextColor;
  className?: string;
  leading?: TextLeading;
  style?: CSSProperties;
}

const textSizeClasses: Record<TextSize, string> = {
  xs: 'text-scale-xs',
  sm: 'text-scale-sm',
  base: 'text-scale-base',
  lg: 'text-scale-lg',
  xl: 'text-scale-xl',
};

const textWeightClasses: Record<TextWeight, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
};

const textColorClasses: Record<TextColor, string> = {
  ink: 'text-ink',
  stone: 'text-stone',
  accent: 'text-accent-primary',
  error: 'text-error',
  success: 'text-success',
  warning: 'text-warning',
  inherit: 'text-inherit',
};

const textLeadingClasses: Record<TextLeading, string> = {
  none: 'leading-none',
  tight: 'leading-tight',
  snug: 'leading-snug',
  normal: 'leading-normal',
  relaxed: 'leading-relaxed',
};

export function Text({
  children,
  as: Component = 'p',
  size = 'base',
  weight = 'normal',
  color = 'ink',
  className = '',
  leading = 'normal',
  style,
}: TextProps) {
  return (
    <Component
      className={cn(
        textSizeClasses[size],
        textWeightClasses[weight],
        textColorClasses[color],
        textLeadingClasses[leading],
        className
      )}
      style={style}
    >
      {children}
    </Component>
  );
}

// ============================================================
// Display Component (large numbers, stats)
// ============================================================

export interface DisplayProps {
  children: ReactNode;
  as?: 'span' | 'div' | 'p';
  size?: '2xl' | '3xl' | '4xl';
  className?: string;
  style?: CSSProperties;
}

const displaySizeClasses: Record<string, string> = {
  '2xl': 'text-scale-2xl',
  '3xl': 'text-scale-3xl',
  '4xl': 'text-scale-4xl',
};

export function Display({
  children,
  as: Component = 'span',
  size = '4xl',
  className = '',
  style,
}: DisplayProps) {
  return (
    <Component
      className={cn(
        displaySizeClasses[size],
        'font-bold tracking-tighter leading-none text-ink',
        className
      )}
      style={style}
    >
      {children}
    </Component>
  );
}

// ============================================================
// Caption Component (small text, labels, metadata)
// ============================================================

export interface CaptionProps {
  children: ReactNode;
  as?: 'span' | 'p' | 'div';
  uppercase?: boolean;
  className?: string;
}

export function Caption({
  children,
  as: Component = 'span',
  uppercase = false,
  className = '',
}: CaptionProps) {
  return (
    <Component
      className={cn(
        'text-scale-sm text-stone leading-normal',
        uppercase && 'uppercase tracking-wide',
        className
      )}
    >
      {children}
    </Component>
  );
}
