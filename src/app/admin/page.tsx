'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// /admin → the analytics dashboard
export default function AdminIndex() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin/heatmap');
  }, [router]);
  return <div className="min-h-screen" style={{ backgroundColor: '#0A111D' }} />;
}
