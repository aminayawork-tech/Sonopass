'use client';

import { useEffect, useState } from 'react';
import { PLAY_STORE_URL, storeLinkWithCampaign } from '@/lib/storeLinks';
import { currentUtm, flushNow, trackEvent } from '@/lib/analytics';

// sonopass.com/get: one link for TikTok bios, QR codes and ads. iPhone → App Store, Android → Google Play,
// anything else → a page with both buttons. UTM tags (?utm_source=tiktok&utm_campaign=…) are recorded for
// the dashboard and passed on to the stores' own campaign reports.
export default function GetTheApp() {
  const [other, setOther] = useState(false);
  const [links, setLinks] = useState<{ ios: string | null; android: string }>({ ios: null, android: PLAY_STORE_URL });

  useEffect(() => {
    const utm = currentUtm();
    const ios = storeLinkWithCampaign('ios', utm);
    const android = storeLinkWithCampaign('android', utm) ?? PLAY_STORE_URL;
    setLinks({ ios, android });

    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const target = isIOS && ios ? { store: 'ios', url: ios } : isAndroid ? { store: 'android', url: android } : null;
    if (!target) {
      setOther(true);
      return;
    }
    // Let the visit be recorded first (the tracker starts alongside this page), then count the click
    let cancelled = false;
    const t = setTimeout(async () => {
      trackEvent('store_redirect', target.store);
      await flushNow(1200);
      if (!cancelled) window.location.replace(target.url);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, []);

  const click = (store: 'ios' | 'android') => () => {
    trackEvent('store_redirect', store);
    void flushNow(800);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: 'linear-gradient(180deg, #E3F6EC 0%, #F4F5F7 60%)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/sonobuddy-prep-logo.png" alt="SonoBuddy" width={220} height={52} />
      <h1 className="mt-6 text-[28px] font-extrabold tracking-tight text-gray-900">
        {other ? 'Get SonoBuddy' : 'Opening the store…'}
      </h1>
      <p className="mt-2 text-[15px] text-gray-500 max-w-sm">
        Practice questions, timed mock exams and flashcards for all 9 ultrasound registries. Free Quick 10 every day.
      </p>
      <div className="mt-7 flex flex-col sm:flex-row gap-3">
        {links.ios && (
          <a href={links.ios} onClick={click('ios')} className="px-6 py-3 rounded-xl bg-black text-white font-semibold">Download on the App Store</a>
        )}
        <a href={links.android} onClick={click('android')} className="px-6 py-3 rounded-xl bg-black text-white font-semibold">Get it on Google Play</a>
      </div>
    </div>
  );
}
