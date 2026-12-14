'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lightbulb, Flame, Share2, Check, Infinity as InfinityIcon } from 'lucide-react';
import {
  FREE_HINTS_PER_DAY, STREAK_HINT_EVERY, SHARE_HINT_REWARD, canClaimShareReward, claimShareReward,
  getCurrentModalityStats, getStats, hintsLeftToday, nextHintsAt, type UserStats,
} from '@/lib/userStats';
import GradientIcon from '@/components/GradientIcon';
import { webOrigin } from '@/lib/platform';

function formatDuration(ms: number) {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

// Free members' hints: how many are left today, when they come back, Pro for unlimited hints, and
// two ways to earn a few more. Pro members never see this (their hints are unlimited).
export default function HintsSheet({
  stats,
  onClose,
  onStatsChange,
}: {
  stats: UserStats;
  onClose: () => void;
  onStatsChange: (stats: UserStats) => void;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // At midnight while this is open, show the new day's hints
  const backAt = nextHintsAt();
  useEffect(() => {
    if (now >= backAt) onStatsChange(getStats());
  }, [backAt, now, onStatsChange]);

  const left = hintsLeftToday(stats);
  const streak = getCurrentModalityStats(stats).correctStreak % STREAK_HINT_EVERY;
  const shareAvailable = canClaimShareReward(stats);

  const reward = (message: string) => {
    const { stats: updated, gained } = claimShareReward();
    onStatsChange(updated);
    setNotice(gained > 0 ? `${message} +${gained} hint${gained === 1 ? '' : 's'} added.` : message);
  };

  const handleShare = async () => {
    const url = webOrigin();
    const shareData = {
      title: 'SonoBuddy',
      text: "I'm prepping for my ultrasound registry exam with SonoBuddy. Check it out:",
      url,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        reward('Thanks for sharing!');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setNotice('Sharing failed. Please try again.');
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${shareData.text} ${url}`);
      reward('Link copied. Send it to a friend!');
    } catch {
      setNotice('Could not copy the link on this device.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900/40" />
      <div
        className="relative w-full max-w-lg bg-white rounded-t-[28px] px-5 pt-3 slide-up"
        style={{ paddingBottom: 'max(20px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-5" />

        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-3xl flex items-center justify-center" style={{ background: left > 0 ? '#FEF9C3' : '#F1F5F9' }}>
            <Lightbulb className={left > 0 ? 'w-8 h-8 text-yellow-600' : 'w-8 h-8 text-slate-400'} />
          </div>
          <p className="text-[20px] font-extrabold text-ink tracking-tight mt-3">
            {left > 0 ? `${left} ${left === 1 ? 'hint' : 'hints'} left today` : "You've used today's hints"}
          </p>
          <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">
            Free members get {FREE_HINTS_PER_DAY} hints a day.{' '}
            {left > 0 ? 'Wrong answers never cost anything.' : `They're back in ${formatDuration(backAt - now)}.`}
          </p>
        </div>

        <div
          className="mt-6 rounded-2xl p-4 flex items-center gap-3 relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #0E1726 0%, #1B2A44 100%)' }}
        >
          <div className="absolute -right-6 -top-8 w-28 h-28 rounded-full bg-white/5" />
          <GradientIcon icon={InfinityIcon} gradient="emerald" size={42} />
          <div className="flex-1 min-w-0 relative">
            <p className="text-[15px] font-bold text-white">Unlimited hints with Pro</p>
            <p className="text-[12px] text-slate-400 font-medium mt-0.5">Plus every question, mock exam and flashcard</p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/subscription')}
            className="relative shrink-0 h-10 px-4 rounded-full bg-white text-[14px] font-extrabold text-ink active:scale-95 transition-transform"
          >
            See Pro
          </button>
        </div>

        <p className="eyebrow mt-6 mb-3">Or earn a few more today</p>
        <div className="flex flex-col gap-2.5">
          <div className="surface rounded-2xl p-3.5 flex items-center gap-3">
            <GradientIcon icon={Flame} gradient="orange" size={40} />
            <div className="flex-1 min-w-0">
              <p className="text-[14.5px] font-bold text-ink">Answer {STREAK_HINT_EVERY} in a row</p>
              <p className="text-[12px] text-slate-400 font-medium mt-0.5">Current run: {streak}/{STREAK_HINT_EVERY}</p>
            </div>
            <span className="text-[13px] font-extrabold text-yellow-600 shrink-0">+1</span>
          </div>

          <div className="surface rounded-2xl p-3.5 flex items-center gap-3">
            <GradientIcon icon={Share2} gradient="blue" size={40} />
            <div className="flex-1 min-w-0">
              <p className="text-[14.5px] font-bold text-ink">Share SonoBuddy</p>
              <p className="text-[12px] text-slate-400 font-medium mt-0.5">{shareAvailable ? 'Once a day' : 'Claimed today'}</p>
            </div>
            {shareAvailable ? (
              <button
                onClick={handleShare}
                className="btn-primary shrink-0 h-9 px-4 rounded-full text-[13px] font-bold active:scale-95 transition-transform"
              >
                +{SHARE_HINT_REWARD} Share
              </button>
            ) : (
              <span className="shrink-0 w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center">
                <Check size={16} className="text-slate-400" />
              </span>
            )}
          </div>
        </div>

        {notice && (
          <p className="text-center text-[13px] font-semibold mt-4" style={{ color: '#2ea873' }}>{notice}</p>
        )}

        <button
          onClick={onClose}
          className="btn-secondary w-full h-12 rounded-2xl text-[15px] font-bold mt-5 active:scale-[0.98] transition-transform"
        >
          {left > 0 ? 'Done' : 'Keep going without a hint'}
        </button>
      </div>
    </div>
  );
}
