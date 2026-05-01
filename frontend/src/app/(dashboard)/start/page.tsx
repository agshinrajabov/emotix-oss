'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

// Redirect old /start route to new root prompt page
export default function StartPageRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/chat');
  }, [router]);

  return <LoadingScreen animation={<GenericAnimation />} text="Loading..." />;
}
