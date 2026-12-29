'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, GraduationCap } from 'lucide-react';
import GradientIcon from '@/components/GradientIcon';
import { courseName, allLessons, lessonResults, loadCourse, nextStep, type Course } from '@/lib/lessons';
import type { UserStats } from '@/lib/userStats';

// Dashboard entry to the registry's mini-lesson course
export default function CourseCard({ modality, shortName, stats, isPro }: { modality: string; shortName: string; stats: UserStats | null; isPro: boolean }) {
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  useEffect(() => {
    setCourse(null);
    loadCourse(modality).then(setCourse).catch(() => setCourse(null));
  }, [modality]);
  if (!course) return null;

  const lessons = allLessons(course);
  const done = lessons.filter((l) => lessonResults(stats, modality)[l.id]).length;
  const up = nextStep(course, stats, isPro);
  const upTitle = up && (up.kind === 'lesson' ? `${up.lesson.title} · ${up.lesson.minutes} min` : `${up.part.title} checkpoint`);
  const pct = Math.round((done / lessons.length) * 100);

  return (
    <button onClick={() => router.push('/lessons')} className="surface rounded-[22px] p-4 w-full text-left active:scale-[0.98] transition-transform">
      <div className="flex items-center gap-3.5">
        <GradientIcon icon={GraduationCap} gradient="indigo" size={44} />
        <div className="flex-1 min-w-0">
          <p className="text-[15.5px] font-bold text-ink leading-tight">{courseName(shortName)} {course.parts ? 'study path' : 'mini lessons'}</p>
          <p className="text-[12.5px] text-slate-400 font-medium mt-0.5 truncate">
            {up ? `${done ? 'Next' : 'Start'}: ${upTitle}` : `${course.parts?.length ?? course.modules.length} ${course.parts ? 'parts' : 'modules'} · ${lessons.length} lessons`}
          </p>
        </div>
        <ArrowUpRight size={16} className="text-slate-300 shrink-0" />
      </div>
      <div className="flex items-center gap-2.5 mt-3">
        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: '#4f46e5' }} />
        </div>
        <span className="text-[11.5px] font-bold text-slate-400 tabular-nums">{done}/{lessons.length}</span>
      </div>
    </button>
  );
}
