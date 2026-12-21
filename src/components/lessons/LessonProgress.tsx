'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, GraduationCap } from 'lucide-react';
import GradientIcon from '@/components/GradientIcon';
import { useAuth } from '@/contexts/AuthContext';
import { allLessons, lessonResults, loadCourse, nextLesson, type Course } from '@/lib/lessons';
import type { UserStats } from '@/lib/userStats';

// Mini-lesson progress on the Progress screen: overall, quick-check score, and per module
export default function LessonProgress({ modality, stats }: { modality: string; stats: UserStats | null }) {
  const router = useRouter();
  const { isPro } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  useEffect(() => {
    setCourse(null);
    loadCourse(modality).then(setCourse).catch(() => setCourse(null));
  }, [modality]);
  if (!course) return null;

  const results = lessonResults(stats, modality);
  const lessons = allLessons(course);
  const done = lessons.filter((l) => results[l.id]);
  const pct = Math.round((done.length / lessons.length) * 100);
  const qTotal = done.reduce((n, l) => n + (results[l.id].total || 0), 0);
  const qRight = done.reduce((n, l) => n + (results[l.id].score || 0), 0);
  const up = nextLesson(course, stats, isPro);

  return (
    <div className="px-5 mb-7">
      <p className="eyebrow mb-3">Mini lessons</p>
      <div className="surface rounded-[22px] p-5">
        <div className="flex items-center gap-3.5">
          <GradientIcon icon={GraduationCap} gradient="indigo" size={44} />
          <div className="flex-1 min-w-0">
            <div>
              <span className="text-[26px] font-extrabold text-ink leading-none tracking-tight">{done.length}</span>
              <span className="text-[14px] font-semibold text-slate-400"> / {lessons.length} lessons</span>
            </div>
            <p className="text-[12.5px] text-slate-400 font-medium mt-0.5">
              {qTotal ? `${Math.round((qRight / qTotal) * 100)}% on quick checks` : 'No quick checks yet'}
            </p>
          </div>
          <span className="text-[13px] font-bold" style={{ color: '#4f46e5' }}>{pct}%</span>
        </div>
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: '#4f46e5' }} />
        </div>

        <div className="mt-4 space-y-2.5">
          {course.modules.map((m) => {
            const md = m.lessons.filter((l) => results[l.id]).length;
            const mp = Math.round((md / m.lessons.length) * 100);
            return (
              <div key={m.id}>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-ink truncate pr-3">{m.title}</span>
                  <span className="font-bold text-slate-400 tabular-nums shrink-0">{md}/{m.lessons.length}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                  <div className="h-full rounded-full" style={{ width: `${mp}%`, backgroundColor: mp === 100 ? '#2ea873' : '#818cf8' }} />
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={() => router.push(up ? `/lessons/lesson?id=${encodeURIComponent(up.id)}` : '/lessons')}
          className="mt-4 w-full flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-left active:bg-slate-100"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">{up ? 'Next lesson' : 'Course'}</span>
            <span className="block text-[14.5px] font-bold text-ink truncate">{up ? up.title : 'See all lessons'}</span>
          </span>
          <ChevronRight size={18} className="text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
