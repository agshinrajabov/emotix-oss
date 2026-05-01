import { AlertCircle, CheckCircle, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';

type AlertVariant = 'info' | 'warning' | 'error' | 'success';

const variantStyles: Record<AlertVariant, { bg: string; border: string; icon: string; text: string }> = {
  info: { bg: 'bg-info-bg', border: 'border-info-border', icon: 'text-info', text: 'text-info' },
  warning: { bg: 'bg-warning-bg', border: 'border-warning-border', icon: 'text-warning', text: 'text-warning-dark' },
  error: { bg: 'bg-error-bg', border: 'border-error-border', icon: 'text-error', text: 'text-error' },
  success: { bg: 'bg-success-bg', border: 'border-success-border', icon: 'text-success', text: 'text-success-dark' },
};

const icons: Record<AlertVariant, typeof Info> = {
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
  success: CheckCircle,
};

interface AlertBannerProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  dismissible?: boolean;
  className?: string;
}

export function AlertBanner({
  variant = 'info',
  title,
  children,
  dismissible = false,
  className,
}: AlertBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const styles = variantStyles[variant];
  const Icon = icons[variant];

  return (
    <div className={cn('flex items-start gap-3 rounded-lg border p-3', styles.bg, styles.border, className)}>
      <Icon size={18} className={cn('shrink-0 mt-0.5', styles.icon)} />
      <div className="flex-1 min-w-0">
        {title && <p className={cn('text-sm font-semibold', styles.text)}>{title}</p>}
        <div className={cn('text-sm', styles.text)}>{children}</div>
      </div>
      {dismissible && (
        <button onClick={() => setDismissed(true)} className={cn('shrink-0', styles.text, 'opacity-60 hover:opacity-100')}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}
