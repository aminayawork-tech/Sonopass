'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { startAnalytics, trackScreen } from '@/lib/analytics';

// Starts anonymous tap analytics and records each screen view (see src/lib/analytics.ts)
export default function AnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    startAnalytics();
  }, []);
  useEffect(() => {
    trackScreen(pathname || '/');
  }, [pathname]);
  return null;
}
