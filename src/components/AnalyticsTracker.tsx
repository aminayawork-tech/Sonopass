'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { startAnalytics, trackScreen } from '@/lib/analytics';
import { initRating } from '@/lib/rating';

// Starts anonymous tap analytics and records each screen view (see src/lib/analytics.ts)
export default function AnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    startAnalytics();
    initRating();
  }, []);
  useEffect(() => {
    trackScreen(pathname || '/');
  }, [pathname]);
  return null;
}
