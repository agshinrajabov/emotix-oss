import { cva, type VariantProps } from 'class-variance-authority';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const statusBadgeVariants = cva(
  'font-medium border',
  {
    variants: {
      variant: {
        default: 'bg-paper text-stone border-whisper',
        accent: 'bg-accent-dim text-accent-primary border-accent-border',
        success: 'bg-success-bg text-success-dark border-success-border',
        error: 'bg-error-bg text-error border-error-border',
        warning: 'bg-warning-bg text-warning-dark border-warning-border',
        info: 'bg-info-bg text-info border-info-border',
      },
      size: {
        sm: 'text-[10px] px-1.5 py-0',
        md: 'text-xs px-2 py-0.5',
        lg: 'text-sm px-2.5 py-1',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
);

interface StatusBadgeProps extends VariantProps<typeof statusBadgeVariants> {
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}

export function StatusBadge({ children, variant, size, className, dot }: StatusBadgeProps) {
  return (
    <Badge className={cn(statusBadgeVariants({ variant, size }), className)} variant="outline">
      {dot && (
        <span
          className={cn(
            'mr-1.5 inline-block h-1.5 w-1.5 rounded-full',
            variant === 'success' && 'bg-success',
            variant === 'error' && 'bg-error',
            variant === 'warning' && 'bg-warning',
            variant === 'info' && 'bg-info',
            variant === 'accent' && 'bg-accent-primary',
            (!variant || variant === 'default') && 'bg-stone'
          )}
        />
      )}
      {children}
    </Badge>
  );
}
