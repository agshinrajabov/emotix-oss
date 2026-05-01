'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * Pricing page redirect
 * Redirects to /billing, preserving any ?promo= parameter
 */
export default function PricingPageRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const promo = searchParams?.get('promo');
    router.push(promo ? `/billing?promo=${promo}` : '/billing');
  }, [router, searchParams]);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      backgroundColor: '#f8f8f8',
    }}>
      <div style={{
        fontFamily: 'Inter, sans-serif',
        fontSize: '14px',
        color: '#636466',
      }}>
        Redirecting to pricing...
      </div>
    </div>
  );
}
