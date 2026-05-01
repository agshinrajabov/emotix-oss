'use client';

import type { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ReportRenderer } from '../reports/ReportRenderer';

interface PackageViewerProps {
  package: TaskDeliveryPackage;
  onClose: () => void;
  onRegenerate?: () => void;
  onDelete?: () => void;
  inline?: boolean; // ✅ NEW: Inline mode (not modal)
}

export function PackageViewer({ package: pkg, onClose, onRegenerate, onDelete, inline = false }: PackageViewerProps) {
  // ✅ Inline mode: render directly without modal wrapper
  if (inline) {
    return (
      <div style={{
        height: '100%',
        overflowY: 'auto',
        backgroundColor: 'var(--surface-pure)'
      }}>
        <ReportRenderer
          package={pkg}
          inline={true}
          onClose={onClose}
          onRegenerate={onRegenerate}
          onDelete={onDelete}
        />
      </div>
    );
  }

  // Modal mode: with backdrop
  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      backdropFilter: 'blur(4px)',
      zIndex: 50,
      overflowY: 'auto'
    }}>
      <div style={{ minHeight: '100vh', padding: '32px 16px' }}>
        <div style={{
          maxWidth: '1200px',
          margin: '0 auto',
          backgroundColor: 'var(--surface-pure)',
          borderRadius: 'var(--radius-12)',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
        }}>
          <ReportRenderer
            package={pkg}
            inline={false}
            onClose={onClose}
            onRegenerate={onRegenerate}
            onDelete={onDelete}
          />
        </div>
      </div>
    </div>
  );
}
