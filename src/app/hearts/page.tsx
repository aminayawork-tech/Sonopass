'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppLayout from '@/components/layout/AppLayout';
import HintsSheet from '@/components/HintsSheet';
import { subscribeStats, getStats, type UserStats } from '@/lib/userStats';

// Today's hints. Kept at /hearts so older "Open SonoBuddy app" links (com.sonopass.app://open?path=/hearts) still work.
export default function HintsPage() {
  const router = useRouter();
  const [stats, setStats] = useState<UserStats | null>(null);

  useEffect(() => {
    setStats(getStats());
    // Stay current: hints come back at midnight, other screens and devices change them
    return subscribeStats(() => setStats(getStats()));
  }, []);

  return (
    <AppLayout>
      <div className="min-h-screen" style={{ backgroundColor: '#F4F5F7' }}>
        {stats && <HintsSheet stats={stats} onStatsChange={setStats} onClose={() => router.replace('/dashboard')} />}
      </div>
    </AppLayout>
  );
}
