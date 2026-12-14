'use client';

import { useState, useEffect, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

// Public marketing pages render immediately (and fully in the HTML, for search engines)
const NO_SPLASH = ['/', '/privacy', '/terms', '/support', '/how-it-works', '/get'];
function isPublicPage(pathname: string | null) {
  const p = (pathname ?? '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';
  return NO_SPLASH.includes(p) || p === '/blog' || p.startsWith('/blog/');
}

interface AppInitializerProps {
  children: ReactNode;
}

export default function AppInitializer({ children }: AppInitializerProps) {
  const { ready: authReady } = useAuth();
  const [minTimeDone, setMinTimeDone] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => setMinTimeDone(true), 800);
    // Never hold the app on the splash screen for long if the network is slow
    const maxTimer = setTimeout(() => setTimedOut(true), 3500);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
    };
  }, []);

  const pathname = usePathname();

  // Store app: screens scroll inside #app-scroll (see globals.css), so start each new screen at the top
  useEffect(() => {
    if (!document.documentElement.classList.contains('native-app')) return;
    const scroller = document.getElementById('app-scroll');
    if (scroller) scroller.scrollTop = 0;
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  }, [pathname]);

  const isReady = isPublicPage(pathname) || (minTimeDone && (authReady || timedOut));

  if (!isReady) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
        <div className="flex flex-col items-center splash-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/sonobuddy-prep-logo.png"
            alt="SonoBuddy"
            width={240}
            height={56}
            className="w-[240px] h-auto select-none"
            draggable={false}
          />
          <div className="mt-8 w-28 h-1 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full splash-bar" style={{ backgroundColor: '#3abc83' }} />
          </div>
        </div>
        <style jsx>{`
          .splash-in {
            animation: splashIn 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
          }
          .splash-bar {
            animation: splashBar 0.8s ease-in-out both;
          }
          @keyframes splashIn {
            from { opacity: 0; transform: scale(0.96); }
            to { opacity: 1; transform: scale(1); }
          }
          @keyframes splashBar {
            from { width: 0%; }
            to { width: 100%; }
          }
        `}</style>
      </div>
    );
  }

  return <>{children}</>;
}
