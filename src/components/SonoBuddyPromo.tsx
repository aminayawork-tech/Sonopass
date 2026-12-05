'use client';

import { useEffect, useState } from 'react';
import { ScanLine, X, ArrowUpRight } from 'lucide-react';
import GradientIcon from '@/components/GradientIcon';
import { SONOBUDDY } from '@/lib/storeLinks';
import { storePlatform } from '@/lib/platform';

const HIDE_KEY = 'sonopass_hide_sonobuddy';

// SonoBuddy's real app icon, or a generic icon if the image can't load
export function SonoBuddyIcon({ size }: { size: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <GradientIcon icon={ScanLine} gradient="blue" size={size} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={SONOBUDDY.icon}
      alt="SonoBuddy"
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="shrink-0 object-cover"
      style={{ width: size, height: size, borderRadius: size * 0.225, boxShadow: '0 4px 10px -4px rgba(14,23,38,0.35)' }}
    />
  );
}

// The SonoBuddy store page for this device: App Store on iPhone, Google Play on Android.
// On the website it prefers the App Store when it's known. Returns null if there's no link to show.
export function sonoBuddyLink(): string | null {
  const platform = storePlatform();
  if (platform === 'ios') return SONOBUDDY.appStore;
  if (platform === 'android') return SONOBUDDY.playStore;
  return SONOBUDDY.appStore ?? SONOBUDDY.playStore;
}

// "From the makers of SonoPass" card on Home. Dismissible; stays hidden once closed.
export default function SonoBuddyPromo() {
  const [link, setLink] = useState<string | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setLink(sonoBuddyLink());
    try {
      setHidden(localStorage.getItem(HIDE_KEY) === '1');
    } catch {
      setHidden(false);
    }
  }, []);

  if (!link || hidden) return null;

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDE_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="px-5 mb-7">
      <div className="relative bg-white rounded-[22px] p-4 pr-10" style={{ boxShadow: '0 10px 26px -16px rgba(14,23,38,0.35)' }}>
        <button
          onClick={dismiss}
          aria-label="Hide SonoBuddy"
          className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 active:bg-slate-100"
        >
          <X size={15} />
        </button>
        <p className="eyebrow">From the makers of SonoPass</p>
        <div className="flex items-center gap-3 mt-2.5">
          <SonoBuddyIcon size={44} />
          <div className="min-w-0">
            <p className="text-[16px] font-extrabold text-ink leading-tight">{SONOBUDDY.name}</p>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">Ultrasound reference for clinicals: normal values, exam protocols and calculators.</p>
          </div>
        </div>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3.5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13.5px] font-bold text-white active:scale-[0.98] transition-transform"
          style={{ backgroundColor: '#2563EB' }}
        >
          Get SonoBuddy <ArrowUpRight size={14} />
        </a>
      </div>
    </div>
  );
}
