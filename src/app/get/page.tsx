'use client';

import { useEffect, useState } from 'react';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/lib/storeLinks';

// sonopass.com/get: one link for TikTok bios, QR codes and ads. iPhone → App Store, Android → Google Play,
// anything else → a page with both buttons.
export default function GetTheApp() {
  const [other, setOther] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    if (iOS && APP_STORE_URL) window.location.replace(APP_STORE_URL);
    else if (android) window.location.replace(PLAY_STORE_URL);
    else setOther(true);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: 'linear-gradient(180deg, #E3F6EC 0%, #F4F5F7 60%)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/sonopass-logo-clean.png" alt="SonoPass" width={220} height={52} />
      <h1 className="mt-6 text-[28px] font-extrabold tracking-tight text-gray-900">
        {other ? 'Get SonoPass' : 'Opening the store…'}
      </h1>
      <p className="mt-2 text-[15px] text-gray-500 max-w-sm">
        Practice questions, timed mock exams and flashcards for all 9 ultrasound registries. Free Quick 10 every day.
      </p>
      <div className="mt-7 flex flex-col sm:flex-row gap-3">
        {APP_STORE_URL && (
          <a href={APP_STORE_URL} className="px-6 py-3 rounded-xl bg-black text-white font-semibold">Download on the App Store</a>
        )}
        <a href={PLAY_STORE_URL} className="px-6 py-3 rounded-xl bg-black text-white font-semibold">Get it on Google Play</a>
      </div>
    </div>
  );
}
