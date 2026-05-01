'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useChatStore } from '@/lib/store/chatStore';
import { getSessions } from '@/lib/api/sessions';
import { useAuthStore } from '@/lib/store/authStore';

/**
 * Chat layout — full-screen, no MinimalHeader.
 * Pre-fetches session list so ProjectSidebar renders instantly.
 */
export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, _hasHydrated } = useAuthStore();
  const { setSessions } = useChatStore();

  const { data: sessions } = useQuery({
    queryKey: ['sessions'],
    queryFn: getSessions,
    enabled: isAuthenticated && _hasHydrated,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (sessions) {
      setSessions(sessions);
    }
  }, [sessions, setSessions]);

  return (
    <div style={{ height: '100%', overflow: 'hidden', backgroundColor: 'var(--paper)' }}>
      {children}
    </div>
  );
}
