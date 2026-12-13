'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { startAnalytics, trackScreen, setAnalyticsMember } from '@/lib/analytics';
import { useAuth } from '@/contexts/AuthContext';
import { initRating } from '@/lib/rating';

// Starts anonymous tap analytics and records each screen view (see src/lib/analytics.ts)
export default function AnalyticsTracker() {
  const pathname = usePathname();
  const { ready, proReady, isPro, isAdmin } = useAuth();
  // Free or Pro, once both the account and the store purchase check have answered. Admin (test) accounts
  // are left unmarked so they don't count as Pro members.
  useEffect(() => {
    setAnalyticsMember(ready && proReady && !isAdmin ? isPro : null);
  }, [ready, proReady, isPro, isAdmin]);
  useEffect(() => {
    startAnalytics();
    initRating();
  }, []);
  useEffect(() => {
    trackScreen(pathname || '/');
  }, [pathname]);
  return null;
}
