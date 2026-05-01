import { ReactNode, ElementType } from 'react';
import styles from './Typography.module.css';

// Heading Component
type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type HeadingSize = 'hero' | '5xl' | '4xl' | '3xl' | '2xl' | 'xl' | 'lg';

interface HeadingProps {
  children: ReactNode;
  as?: HeadingLevel;
  size?: HeadingSize;
  className?: string;
  balance?: boolean;
}

export function Heading({
  children,
  as: Component = 'h2',
  size = '2xl',
  className = '',
  balance = false,
}: HeadingProps) {
  const headingClasses = [
    styles.heading,
    styles[`heading-${size}`],
    balance ? styles.balance : '',
    className,
  ].filter(Boolean).join(' ');

  return <Component className={headingClasses}>{children}</Component>;
}

// Text Component
type TextSize = 'xs' | 'sm' | 'base' | 'lg' | 'xl';
type TextWeight = 'normal' | 'medium' | 'semibold' | 'bold';
type TextColor = 'ink' | 'stone' | 'accent' | 'inherit';

interface TextProps {
  children: ReactNode;
  as?: ElementType;
  size?: TextSize;
  weight?: TextWeight;
  color?: TextColor;
  className?: string;
  leading?: 'tight' | 'normal' | 'relaxed';
}

export function Text({
  children,
  as: Component = 'p',
  size = 'base',
  weight = 'normal',
  color = 'ink',
  className = '',
  leading = 'normal',
}: TextProps) {
  const textClasses = [
    styles.text,
    styles[`text-${size}`],
    styles[`weight-${weight}`],
    styles[`color-${color}`],
    styles[`leading-${leading}`],
    className,
  ].filter(Boolean).join(' ');

  return <Component className={textClasses}>{children}</Component>;
}

// Display (for large numbers, stats)
interface DisplayProps {
  children: ReactNode;
  className?: string;
}

export function Display({ children, className = '' }: DisplayProps) {
  return (
    <span className={`${styles.display} ${className}`}>
      {children}
    </span>
  );
}

// Caption (for small text, labels)
interface CaptionProps {
  children: ReactNode;
  className?: string;
  uppercase?: boolean;
}

export function Caption({ children, className = '', uppercase = false }: CaptionProps) {
  const captionClasses = [
    styles.caption,
    uppercase ? styles.uppercase : '',
    className,
  ].filter(Boolean).join(' ');

  return <span className={captionClasses}>{children}</span>;
}
