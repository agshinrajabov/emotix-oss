'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * DEPRECATED: Old report generation page
 * Redirects users to the chat experience.
 */
export default function GeneratingPageRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/chat');
  }, [router]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'var(--paper)',
    }}>
      <div style={{ textAlign: 'center' }}>
        <p style={{ color: 'var(--stone)', fontSize: 14 }}>
          Redirecting to your session...
        </p>
      </div>
    </div>
  );
}
