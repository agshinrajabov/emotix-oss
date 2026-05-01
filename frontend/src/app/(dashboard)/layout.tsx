'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { workspaceApi } from '@/lib/api/workspaces';
import { MinimalHeader } from '@/components/layout/MinimalHeader';
import { LowCreditBanner, CreditErrorProvider } from '@/components/credits';
import { PageLoader } from '@/components/loading';
import { wsClient } from '@/lib/websocket';
import { useSystemAlerts } from '@/lib/hooks/useSystemAlerts';
import { LoadingScreen, GridAnimation } from '@/components/loading';

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const isChatRoute = pathname?.startsWith('/chat');

  // ✅ Handle system alerts globally
  useSystemAlerts();

  const { isAuthenticated, token, _hasHydrated, isAuthenticating } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces, setAgents } = useWorkspaceStore();
  const [isLoading, setIsLoading] = useState(true);

  // Fetch workspaces
  const { data: workspaces, isLoading: isLoadingWorkspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspaceApi.getAll,
    enabled: isAuthenticated && _hasHydrated,
    retry: 2,
    staleTime: 60_000,
  });

  // Set workspace when loaded
  useEffect(() => {
    if (workspaces && workspaces.length > 0 && !currentWorkspace) {
      setWorkspaces(workspaces);
      setCurrentWorkspace(workspaces[0]);
    }
  }, [workspaces, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  // Fetch agents for current workspace
  const { data: workspaceAgents } = useQuery({
    queryKey: ['agents', currentWorkspace?.id],
    queryFn: () => workspaceApi.getAgents(currentWorkspace!.id),
    enabled: !!currentWorkspace && isAuthenticated && _hasHydrated,
  });

  // Update agents when loaded
  useEffect(() => {
    if (workspaceAgents) {
      setAgents(workspaceAgents);
    }
  }, [workspaceAgents, setAgents]);

  // Connect WebSocket when authenticated + join workspace room
  useEffect(() => {
    if (isAuthenticated && token && _hasHydrated) {
      wsClient.connect(token);
    }
  }, [isAuthenticated, token, _hasHydrated]);

  // Join workspace room so we receive session:card_ready, session:agent_status events
  useEffect(() => {
    if (!currentWorkspace || !isAuthenticated || !_hasHydrated) return;
    wsClient.joinWorkspace(currentWorkspace.id);
    return () => {
      wsClient.leaveWorkspace(currentWorkspace.id);
    };
  }, [currentWorkspace, isAuthenticated, _hasHydrated]);

  // Auth check
  useEffect(() => {
    if (!_hasHydrated) return;

    // Don't redirect if authentication is in progress (magic link flow)
    if (isAuthenticating) {
      setIsLoading(false);
      return;
    }

    // Don't redirect if there's a token in URL (magic link about to be processed)
    const tokenFromUrl = searchParams?.get('token');
    if (tokenFromUrl) {
      setIsLoading(false);
      return;
    }

    if (!isAuthenticated) {
      // Preserve current path + query params so user returns after login
      const returnTo = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : '');
      router.push(returnTo !== '/' ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login');
      return;
    }

    setIsLoading(false);
  }, [isAuthenticated, _hasHydrated, router, isAuthenticating, searchParams]);

  // Check for token in URL
  const hasTokenInUrl = !!searchParams?.get('token');

  // Loading state — block only on auth hydration and initial workspace fetch
  // Don't block if we already have a workspace (from cache or previous navigation)
  const needsWorkspaceLoad = isLoadingWorkspaces && !currentWorkspace;
  if (!hasTokenInUrl && (isLoading || !_hasHydrated || needsWorkspaceLoad)) {
    return <LoadingScreen animation={<GridAnimation />} text="Setting things up..." />;
  }

  // Chat routes — include header but no banners
  if (isChatRoute) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        backgroundColor: 'var(--paper)',
      }}>
        <MinimalHeader />
        <div style={{ flex: 1, overflow: 'hidden' }}>
          {children}
        </div>
        <CreditErrorProvider />
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: 'var(--paper)',
    }}>
      <MinimalHeader />
      <LowCreditBanner threshold={50} />
      <main>
        {children}
      </main>
      <CreditErrorProvider />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={
      <PageLoader />
    }>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}
