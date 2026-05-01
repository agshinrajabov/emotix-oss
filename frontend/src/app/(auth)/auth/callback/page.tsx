'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/store/authStore';
import { apiClient } from '@/lib/api/client';
import { PageLoader } from '@/components/loading';

/**
 * Google OAuth Callback Page
 * Receives JWT token from backend and redirects to dashboard
 */
function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuth } = useAuthStore();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Extract token from URL
        const token = searchParams.get('token');
        const error = searchParams.get('error');

        if (error) {
          console.error('❌ OAuth error:', error);
          router.push(`/login?error=${error}`);
          return;
        }

        if (!token) {
          console.error('❌ No token in callback');
          router.push('/login?error=no_token');
          return;
        }

        // Fetch user profile with token
        const response = await apiClient.get('/api/auth/profile', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const user = response.data.data;

        // Save auth state
        setAuth(user, token);

        console.log('✅ Google OAuth successful:', user);

        // Redirect to home
        router.push('/');
      } catch (error) {
        console.error('❌ Auth callback error:', error);
        router.push('/login?error=callback_failed');
      }
    };

    handleCallback();
  }, [searchParams, router, setAuth]);

  return (
    <PageLoader label="Completing sign in…" />
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <AuthCallbackContent />
    </Suspense>
  );
}

