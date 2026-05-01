'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/loading';

// Redirect old workspace reports route to new history page
export default function ReportsPageRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/settings/projects');
  }, [router]);

  return (
    <PageLoader />
  );
}
