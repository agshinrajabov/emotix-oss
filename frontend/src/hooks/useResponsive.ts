import { useState, useEffect } from 'react';

export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

/**
 * Tailwind breakpoints (matches Tailwind defaults)
 */
const breakpoints = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
};

/**
 * useResponsive Hook
 *
 * Provides reactive viewport width detection and breakpoint checks
 *
 * Usage:
 * const { isMobile, isTablet, isDesktop, width } = useResponsive();
 * if (isMobile) { ... }
 *
 * Or check specific breakpoints:
 * const { breakpoint, isAbove, isBelow } = useResponsive();
 * if (isAbove('md')) { ... } // Desktop layout
 * if (isBelow('md')) { ... } // Mobile/tablet layout
 */
export function useResponsive() {
  const [width, setWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResize = () => {
      setWidth(window.innerWidth);
    };

    window.addEventListener('resize', handleResize);
    // Initial width
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const getCurrentBreakpoint = (): Breakpoint => {
    if (width >= breakpoints['2xl']) return '2xl';
    if (width >= breakpoints.xl) return 'xl';
    if (width >= breakpoints.lg) return 'lg';
    if (width >= breakpoints.md) return 'md';
    if (width >= breakpoints.sm) return 'sm';
    return 'xs';
  };

  const isAbove = (breakpoint: Breakpoint): boolean => {
    return width >= breakpoints[breakpoint];
  };

  const isBelow = (breakpoint: Breakpoint): boolean => {
    return width < breakpoints[breakpoint];
  };

  const breakpoint = getCurrentBreakpoint();

  return {
    width,
    breakpoint,
    isMobile: width < breakpoints.md, // < 768px
    isTablet: width >= breakpoints.md && width < breakpoints.lg, // 768px - 1023px
    isDesktop: width >= breakpoints.lg, // >= 1024px
    isAbove,
    isBelow,
  };
}

/**
 * Responsive value selector
 *
 * Usage:
 * const fontSize = responsive({ xs: 14, sm: 16, md: 18, lg: 20 }, breakpoint);
 */
export function responsive<T>(values: Partial<Record<Breakpoint, T>>, currentBreakpoint: Breakpoint): T | undefined {
  const orderedBreakpoints: Breakpoint[] = ['2xl', 'xl', 'lg', 'md', 'sm', 'xs'];

  const currentIndex = orderedBreakpoints.indexOf(currentBreakpoint);

  // Find the closest defined value at or below current breakpoint
  for (let i = currentIndex; i < orderedBreakpoints.length; i++) {
    const bp = orderedBreakpoints[i];
    if (values[bp] !== undefined) {
      return values[bp];
    }
  }

  return undefined;
}
