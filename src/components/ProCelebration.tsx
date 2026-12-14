'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { hapticSuccess } from '@/lib/haptics';

const UNLOCKED = [
  'All 9 registries',
  '3,200+ practice questions',
  '20 full-length mock exams',
  'Flashcards for every registry',
  'Study Mode by category',
];

// Full-screen "Welcome to Pro" moment shown right after a purchase or restore succeeds:
// the lock shakes, springs open, confetti bursts, then everything that's now unlocked ticks in.
export default function ProCelebration({ restored = false, onDone }: { restored?: boolean; onDone: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    let cancelled = false;
    // Confetti and the success buzz land when the lock springs open
    const t = setTimeout(async () => {
      void hapticSuccess();
      const confetti = (await import('canvas-confetti')).default;
      if (cancelled) return;
      const base = { particleCount: 90, spread: 80, startVelocity: 42, ticks: 220, zIndex: 200, colors: ['#4fd49a', '#3abc83', '#f59e0b', '#ffffff', '#a78bfa'], disableForReducedMotion: true };
      confetti({ ...base, origin: { x: 0.5, y: 0.32 } });
      setTimeout(() => confetti({ ...base, particleCount: 50, spread: 110, origin: { x: 0.5, y: 0.32 } }), 250);
    }, 1150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-label="SonoBuddy Pro unlocked"
      className="fixed inset-0 z-[150] flex flex-col items-center justify-center px-6 pro-celebrate-backdrop"
      style={{ background: 'radial-gradient(120% 80% at 50% 25%, #1B2A44 0%, #0E1726 60%, #0A111D 100%)' }}
    >
      {/* Glow ring that bursts when the lock opens */}
      <div className="relative w-36 h-36 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full pro-ring" style={{ border: '3px solid #4fd49a' }} />
        <span className="absolute inset-3 rounded-full pro-halo" style={{ background: 'radial-gradient(circle, rgba(79,212,154,0.35) 0%, rgba(79,212,154,0) 70%)' }} />
        <svg viewBox="0 0 64 64" className="relative w-24 h-24 pro-lock" aria-hidden>
          {/* Shackle: lifts and swings open around its right leg */}
          <path
            className="pro-shackle"
            d="M22 29 V20 a10 10 0 0 1 20 0 V29"
            fill="none"
            stroke="#E6FFF3"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect x="13" y="27" width="38" height="29" rx="7" fill="#3abc83" />
          <rect x="13" y="27" width="38" height="29" rx="7" fill="url(#proLockShine)" />
          <circle cx="32" cy="39" r="4" fill="#0E1726" />
          <rect x="30.5" y="40" width="3" height="8" rx="1.5" fill="#0E1726" />
          <defs>
            <linearGradient id="proLockShine" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <p className="mt-6 text-[12px] font-extrabold uppercase tracking-[0.2em] pro-fade" style={{ color: '#4fd49a', animationDelay: '1300ms' }}>
        {restored ? 'Purchase restored' : 'You’re in'}
      </p>
      <h2 className="mt-2 text-[30px] font-extrabold text-white text-center leading-tight tracking-tight pro-fade" style={{ animationDelay: '1400ms' }}>
        Welcome to SonoBuddy Pro
      </h2>

      <ul className="mt-6 w-full max-w-xs space-y-2.5">
        {UNLOCKED.map((item, i) => (
          <li key={item} className="flex items-center gap-3 pro-fade" style={{ animationDelay: `${1650 + i * 130}ms` }}>
            <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: '#3abc83' }}>
              <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
            </span>
            <span className="text-[15px] font-semibold text-slate-100">{item}</span>
          </li>
        ))}
      </ul>

      <button
        onClick={onDone}
        className="mt-9 w-full max-w-xs py-4 rounded-2xl text-[16px] font-extrabold text-ink active:scale-[0.98] transition-transform pro-fade"
        style={{ backgroundColor: '#4fd49a', animationDelay: `${1750 + UNLOCKED.length * 130}ms` }}
      >
        Start studying
      </button>
    </div>,
    document.body,
  );
}
