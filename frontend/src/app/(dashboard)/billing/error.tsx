'use client';

import { useEffect } from 'react';

export default function BillingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Billing error:', error);
  }, [error]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      gap: '16px',
      padding: '24px',
      color: 'var(--ink)',
    }}>
      <h2 style={{ fontSize: '18px', fontWeight: 600 }}>Billing error</h2>
      <p style={{ color: 'var(--stone)', fontSize: '14px', textAlign: 'center', maxWidth: '360px' }}>
        Failed to load billing information. Please try again.
      </p>
      <button
        onClick={reset}
        style={{
          padding: '10px 24px',
          backgroundColor: 'var(--accent)',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          fontSize: '14px',
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        Retry
      </button>
    </div>
  );
}
