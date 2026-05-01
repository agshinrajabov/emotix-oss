'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { PageLoader } from '@/components/loading';

// Redirect old workspace report route to new research page
export default function ReportViewerRedirect() {
  const router = useRouter();
  const params = useParams();
  const reportId = params?.reportId as string;

  useEffect(() => {
    if (reportId) {
      router.replace(`/research/${reportId}`);
    } else {
      router.replace('/settings/projects');
    }
  }, [reportId, router]);

  return (
    <PageLoader />
  );
}
