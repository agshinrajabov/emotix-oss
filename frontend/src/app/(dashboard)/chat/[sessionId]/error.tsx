'use client';

import { useEffect } from 'react';

export default function ChatError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Chat error:', error);
  }, [error]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      gap: '16px',
      padding: '24px',
      color: 'var(--ink)',
    }}>
      <h2 style={{ fontSize: '18px', fontWeight: 600 }}>Chat session error</h2>
      <p style={{ color: 'var(--stone)', fontSize: '14px', textAlign: 'center', maxWidth: '360px' }}>
        Failed to load this chat session. The session may have been deleted or an unexpected error occurred.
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
