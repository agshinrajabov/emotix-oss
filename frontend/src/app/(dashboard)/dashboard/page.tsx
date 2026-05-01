'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { workspaceApi } from '@/lib/api/workspaces';
import { LoadingScreen, GridAnimation } from '@/components/loading';

// Redirect old dashboard routes to new minimal routes
function DashboardRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    isAuthenticated,
    token,
    _hasHydrated,
    setAuth,
    setIsAuthenticating
  } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces } = useWorkspaceStore();

  // Handle token from URL (magic link verification)
  useEffect(() => {
    const tokenFromUrl = searchParams?.get('token');

    if (tokenFromUrl && !isAuthenticated) {
      setIsAuthenticating(true);

      fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/me`, {
        headers: {
          'Authorization': `Bearer ${tokenFromUrl}`,
        },
      })
        .then(res => res.json())
        .then(data => {
          if (data.id) {
            setAuth(data, tokenFromUrl);
            // Clean URL and redirect to home
            router.replace('/');
          } else {
            router.push('/login');
          }
        })
        .catch(() => {
          router.push('/login');
        })
        .finally(() => {
          setIsAuthenticating(false);
        });
      return;
    }
  }, [searchParams, isAuthenticated, setAuth, setIsAuthenticating, router]);

  // Fetch workspaces if authenticated
  useEffect(() => {
    if (isAuthenticated && token && !currentWorkspace) {
      workspaceApi.getAll()
        .then(workspaces => {
          if (workspaces.length > 0) {
            setWorkspaces(workspaces);
            setCurrentWorkspace(workspaces[0]);
          }
        })
        .catch(console.error);
    }
  }, [isAuthenticated, token, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  // Redirect based on tab parameter
  useEffect(() => {
    if (!_hasHydrated) return;

    // Skip if we're processing a token
    const tokenFromUrl = searchParams?.get('token');
    if (tokenFromUrl) return;

    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }

    const tab = searchParams?.get('tab') || 'home';

    // Map old tabs to new routes
    const redirectMap: Record<string, string> = {
      'home': '/settings/projects',
      'reports': '/settings/projects',
      'projects': '/settings/projects',
      'settings': '/settings',
      'billing': '/billing',
      'pricing': '/billing',
      'analytics': '/settings/projects', // No separate analytics page in minimal design
    };

    const redirectTo = redirectMap[tab] || '/settings/projects';
    router.replace(redirectTo);
  }, [_hasHydrated, isAuthenticated, searchParams, router]);

  return <LoadingScreen animation={<GridAnimation />} text="Setting things up..." />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingScreen animation={<GridAnimation />} text="Setting things up..." />}>
      <DashboardRedirectContent />
    </Suspense>
  );
}
