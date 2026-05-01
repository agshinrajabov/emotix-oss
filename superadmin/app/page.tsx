'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { verifySuperAdminAccess } from '@/lib/auth';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    verifySuperAdminAccess().then((hasAccess) => {
      router.push(hasAccess ? '/dashboard' : '/login');
    });
  }, [router]);

  return null;
}
