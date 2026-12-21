'use client';

import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, RotateCcw, Zap, Target } from 'lucide-react';
import { studiedToday, type UserStats } from '@/lib/userStats';
import { dueIds, weakestCategory } from '@/lib/review';
import { trackEvent } from '@/lib/analytics';

interface Action {
  id: string;
  eyebrow: string;
  title: string;
  sub: string;
  href: string;
  cta: string;
  icon: typeof Zap;
}

// One clear thing to do today, at the top of the dashboard
export default function TodayCard({ stats, modality, isPro, quickTenFree }: {
  stats: UserStats | null;
  modality: string;
  isPro: boolean;
  quickTenFree: boolean | null;
}) {
  const router = useRouter();
  if (!stats) return null;

  const due = dueIds(stats, modality).length;
  const weak = weakestCategory(stats, modality);
  const done = studiedToday(stats);
  const minutes = (n: number) => `About ${Math.max(2, Math.round(n * 0.5))} min`;

  let action: Action | null = null;
  if (isPro) {
    if (due > 0) {
      action = {
        id: 'review', eyebrow: 'Due for review', icon: RotateCcw, href: '/exam/review', cta: 'Start review',
        title: `${due} ${due === 1 ? 'question' : 'questions'} you missed`,
        sub: `${minutes(Math.min(due, 20))} · they come back until you’ve got them`,
      };
    } else if (!done) {
      action = {
        id: 'quick10', eyebrow: 'Today', icon: Zap, href: '/exam/quick-10', cta: 'Start',
        title: 'Today’s Quick 10',
        sub: weak ? `Includes ${weak.name}, your weakest topic` : 'About 5 min · built from your progress',
      };
    } else if (weak) {
      action = {
        id: 'weak', eyebrow: 'Fix a weak spot', icon: Target, href: `/exam/study?category=${encodeURIComponent(weak.name)}&direct=1`, cta: 'Practice',
        title: weak.name,
        sub: `${weak.pct}% correct so far. A few more questions here helps most.`,
      };
    }
  } else if (quickTenFree !== false) {
    action = {
      id: 'quick10', eyebrow: 'Today', icon: Zap, href: '/exam/quick-10', cta: 'Start',
      title: 'Today’s Quick 10',
      sub: due > 0
        ? `Includes ${Math.min(due, 4)} ${Math.min(due, 4) === 1 ? 'question' : 'questions'} you missed before`
        : weak ? `Includes ${weak.name}, your weakest topic` : 'About 5 min · free every day',
    };
  }

  if (!action) {
    return (
      <div className="surface rounded-[22px] p-5 flex items-center gap-4">
        <CheckCircle2 size={40} style={{ color: '#2ea873' }} className="shrink-0" />
        <div className="min-w-0">
          <p className="text-[16px] font-extrabold text-ink leading-tight">Done for today</p>
          <p className="text-[13.5px] text-slate-500 mt-1 leading-snug">
            {isPro
              ? 'Nice work. Keep going with Study Mode, or come back tomorrow.'
              : due > 0
                ? `Come back tomorrow for a new set. ${due} missed ${due === 1 ? 'question is' : 'questions are'} waiting to come back.`
                : 'Come back tomorrow for a new set of 10.'}
          </p>
        </div>
      </div>
    );
  }

  const Icon = action.icon;
  const a = action;
  return (
    <button
      onClick={() => {
        trackEvent('today_card_tap', a.id);
        router.push(a.href);
      }}
      className="w-full text-left rounded-[22px] p-5 active:scale-[0.98] transition-transform"
      style={{ background: 'linear-gradient(135deg, #0f9f6a 0%, #2ea873 55%, #3abc83 100%)', boxShadow: '0 14px 30px -16px rgba(46,168,115,0.8)' }}
    >
      <div className="flex items-center gap-2 text-white/80">
        <Icon size={14} strokeWidth={2.5} />
        <span className="text-[11.5px] font-extrabold tracking-[0.08em] uppercase">{a.eyebrow}</span>
      </div>
      <p className="text-[21px] font-extrabold text-white leading-tight tracking-tight mt-2">{a.title}</p>
      <p className="text-[13.5px] text-white/85 mt-1 leading-snug">{a.sub}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-white text-[14px] font-extrabold" style={{ color: '#17885a' }}>
        {a.cta} <ArrowRight size={15} strokeWidth={2.5} />
      </span>
    </button>
  );
}
