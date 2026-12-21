'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isNativeApp } from '@/lib/platform';
import { rescheduleReminders } from '@/lib/reminders';
import { trackEvent } from '@/lib/analytics';

// Keeps the phone's study reminders up to date (on open and when the app goes to the background)
// and opens the dashboard when a reminder is tapped.
export default function ReminderHost() {
  const router = useRouter();
  useEffect(() => {
    if (!isNativeApp()) return;
    void rescheduleReminders();
    const handles: { remove: () => Promise<void> }[] = [];
    let disposed = false;
    const keep = (h: { remove: () => Promise<void> }) => {
      if (disposed) void h.remove();
      else handles.push(h);
    };
    import('@capacitor/app')
      .then(async ({ App }) => keep(await App.addListener('appStateChange', ({ isActive }) => { if (!isActive) void rescheduleReminders(); })))
      .catch(() => {});
    import('@capacitor/local-notifications')
      .then(async ({ LocalNotifications }) =>
        keep(
          await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
            trackEvent('reminder_open', e.notification.title);
            const route = (e.notification.extra as { route?: string } | undefined)?.route;
            router.push(route && route.startsWith('/') ? route : '/dashboard');
          })
        )
      )
      .catch(() => {});
    return () => {
      disposed = true;
      handles.forEach((h) => void h.remove());
    };
  }, [router]);
  return null;
}
