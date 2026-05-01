'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { workspaceApi } from '@/lib/api/workspaces';

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const router = useRouter();
  const workspaceId = params?.id as string;
  const { isAuthenticated, _hasHydrated } = useAuthStore();
  const { setCurrentWorkspace, setAgents } = useWorkspaceStore();

  // Fetch workspace data for this specific workspace
  const { data: workspace } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => workspaceApi.getById(workspaceId),
    enabled: !!workspaceId && isAuthenticated && _hasHydrated,
  });

  // Fetch agents for this workspace
  const { data: workspaceAgents } = useQuery({
    queryKey: ['agents', workspaceId],
    queryFn: () => workspaceApi.getAgents(workspaceId),
    enabled: !!workspaceId && isAuthenticated && _hasHydrated,
  });

  // Update stores when workspace data loads
  useEffect(() => {
    if (workspace) {
      setCurrentWorkspace(workspace);
    }
  }, [workspace, setCurrentWorkspace]);

  // Update agents when loaded
  useEffect(() => {
    if (workspaceAgents) {
      setAgents(workspaceAgents);
    }
  }, [workspaceAgents, setAgents]);

  // Auth check
  useEffect(() => {
    if (!_hasHydrated) return;
    
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, _hasHydrated, router]);

  // Just render children - the parent dashboard layout handles sidebar/header
  return <>{children}</>;
}
