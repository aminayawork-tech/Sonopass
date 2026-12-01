'use client';

import { useEffect, useState } from 'react';
import { useCountUp } from '@/hooks/useCountUp';
import { hapticSuccess } from '@/lib/haptics';

const R = 54;
const CIRC = 2 * Math.PI * R;

// Results score: the ring fills to the score while the number counts up; confetti at 80% or more
export default function ScoreRing({ score }: { score: number }) {
  const [filled, setFilled] = useState(false);
  const shown = useCountUp(filled ? score : 0, { duration: 1100, from: 0 });
  const color = score >= 70 ? '#3abc83' : '#ef4444';

  useEffect(() => {
    const t = setTimeout(() => setFilled(true), 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (score < 80) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      void hapticSuccess();
      const confetti = (await import('canvas-confetti')).default;
      if (cancelled) return;
      const opts = { particleCount: 70, spread: 75, startVelocity: 38, ticks: 180, colors: ['#3abc83', '#4fd49a', '#2ea873', '#f59e0b', '#ffffff'], disableForReducedMotion: true };
      confetti({ ...opts, origin: { x: 0.2, y: 0.45 }, angle: 60 });
      confetti({ ...opts, origin: { x: 0.8, y: 0.45 }, angle: 120 });
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [score]);

  return (
    <div className="relative w-36 h-36 mx-auto mb-2" role="img" aria-label={`Score ${score} percent`}>
      <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
        <circle cx="64" cy="64" r={R} fill="none" stroke="#EEF1F5" strokeWidth="10" />
        <circle
          cx="64"
          cy="64"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={filled ? CIRC * (1 - score / 100) : CIRC}
          className="score-ring-progress"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[38px] font-extrabold tabular-nums" style={{ color }}>{shown}%</span>
      </div>
    </div>
  );
}
