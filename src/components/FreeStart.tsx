'use client';

// What someone can do for free, shown before any price: the registry's first free lesson (with its
// video where there is one) and today's Quick 10.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, GraduationCap, Play, Zap } from 'lucide-react';
import GradientIcon from '@/components/GradientIcon';
import { firstFreeLesson, lessonResults, loadCourse, type Lesson } from '@/lib/lessons';
import { lessonVideo, videoIsFree } from '@/lib/lessonVideos';
import { getStats } from '@/lib/userStats';
import { trackEvent } from '@/lib/analytics';

interface FreeLesson {
  lesson: Lesson;
  poster: string | null;
  href: string;
}

// The registry's free lesson, until it has been done
function useFreeLesson(modality: string | null | undefined): FreeLesson | null {
  const [free, setFree] = useState<FreeLesson | null>(null);
  useEffect(() => {
    let live = true;
    setFree(null);
    if (!modality) return;
    loadCourse(modality)
      .then((course) => {
        const lesson = firstFreeLesson(course, videoIsFree);
        if (!live || !lesson || lessonResults(getStats(), modality)[lesson.id]) return;
        setFree({
          lesson,
          poster: videoIsFree(lesson.id) ? lessonVideo(lesson.id)?.poster ?? null : null,
          href: `/lessons/lesson?id=${encodeURIComponent(lesson.id)}`,
        });
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [modality]);
  return free;
}

const sub = (f: FreeLesson) => `${f.poster ? 'Video lesson' : 'Short lesson'} · ${f.lesson.minutes} min`;

// First card on Home for free members who haven't done the free lesson yet
export function FreeLessonCard({ modality }: { modality: string }) {
  const router = useRouter();
  const free = useFreeLesson(modality);
  if (!free) return null;
  return (
    <button
      onClick={() => {
        trackEvent('free_lesson_tap', 'home');
        router.push(free.href);
      }}
      className="surface w-full text-left rounded-[22px] overflow-hidden flex items-stretch active:scale-[0.98] transition-transform"
    >
      {free.poster && (
        <span className="relative w-[112px] shrink-0 bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={free.poster} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-11 h-11 rounded-full bg-white/95 flex items-center justify-center" style={{ boxShadow: '0 6px 16px -4px rgba(14,23,38,0.45)' }}>
              <Play size={18} fill="#2ea873" strokeWidth={0} className="ml-0.5" />
            </span>
          </span>
        </span>
      )}
      <span className="flex-1 min-w-0 p-4">
        <span className="block text-[11.5px] font-extrabold tracking-[0.08em] uppercase" style={{ color: '#17885a' }}>Start here · free</span>
        <span className="block text-[18px] font-extrabold text-ink leading-tight tracking-tight mt-1.5">{free.lesson.title}</span>
        <span className="block text-[13px] text-slate-500 mt-1">{sub(free)}</span>
        <span className="btn-primary mt-3.5 inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[14px] font-extrabold">
          {free.poster ? 'Watch now' : 'Start lesson'} <ArrowRight size={15} strokeWidth={2.5} />
        </span>
      </span>
    </button>
  );
}

// Above the plans on every paywall: try something free before looking at prices
export function TryFreeFirst({ modality, quickTen, from, onLeave }: {
  modality: string | null | undefined;
  quickTen: boolean;
  from: string;
  onLeave?: () => Promise<void>;
}) {
  const router = useRouter();
  const free = useFreeLesson(modality);
  const go = async (id: string, href: string) => {
    trackEvent('free_lesson_tap', `${from}:${id}`);
    await onLeave?.();
    router.push(href);
  };
  const rows = [
    free && { id: 'lesson', href: free.href, icon: GraduationCap, gradient: 'indigo' as const, title: free.lesson.title, sub: sub(free) },
    quickTen && { id: 'quick10', href: '/exam/quick-10', icon: Zap, gradient: 'emerald' as const, title: 'Today’s Quick 10', sub: '10 questions, every one explained' },
  ].filter((r) => !!r);
  if (!rows.length) return null;
  return (
    <div className="mb-6">
      <p className="text-[17px] font-extrabold text-ink tracking-tight mb-2.5">Try it free first</p>
      <div className="surface rounded-[22px] divide-y divide-slate-100 overflow-hidden">
        {rows.map((r) => (
          <button key={r.id} onClick={() => void go(r.id, r.href)} className="w-full flex items-center gap-3 p-3.5 text-left active:bg-slate-50">
            <GradientIcon icon={r.icon} gradient={r.gradient} size={40} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-ink leading-tight">{r.title}</span>
              <span className="block text-[12.5px] text-slate-500 font-medium mt-0.5">{r.sub}</span>
            </span>
            <span className="shrink-0 px-3 h-8 rounded-full text-[13px] font-extrabold flex items-center" style={{ backgroundColor: '#E3F6EC', color: '#17885a' }}>Free</span>
          </button>
        ))}
      </div>
    </div>
  );
}
