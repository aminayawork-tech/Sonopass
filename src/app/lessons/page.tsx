'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChevronDown, Clock, Lock, PlayCircle } from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import ModuleIcon from '@/components/lessons/LessonIcon';
import { useModality } from '@/contexts/ModalityContext';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeStats, getStats, type UserStats } from '@/lib/userStats';
import { courseName, allLessons, isFreeLesson, lessonResults, loadCourse, nextStep, partOf, pathHref, type Course } from '@/lib/lessons';
import StudyPath from '@/components/lessons/StudyPath';
import { cn } from '@/lib/utils';
import { hasVideo, videoIsFree } from '@/lib/lessonVideos';

const GREEN = '#2ea873';

export default function LessonsPage() {
  const router = useRouter();
  const { currentModality } = useModality();
  const { isPro } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setStats(getStats());
    return subscribeStats(() => setStats(getStats()));
  }, []);
  useEffect(() => {
    if (!currentModality) return;
    setCourse(null);
    setFailed(false);
    loadCourse(currentModality.id).then(setCourse).catch(() => setFailed(true));
  }, [currentModality]);

  const done = useMemo(() => (course ? lessonResults(stats, course.registry) : {}), [course, stats]);
  const up = course ? nextStep(course, stats, isPro) : null;
  const parts = course?.parts;
  // Open the part (or module) holding the next step by default
  useEffect(() => {
    if (!course || !stats || open !== null) return;
    if (course.parts) {
      setOpen((up?.kind === 'checkpoint' ? up.part : up && partOf(course, up.lesson.id)?.part)?.id ?? course.parts[0].id);
      return;
    }
    const m = course.modules.find((mod) => up?.kind === 'lesson' && mod.lessons.some((l) => l.id === up.lesson.id)) ?? course.modules[0];
    setOpen(m?.id ?? null);
  }, [course, stats, up, open]);

  const lessons = course ? allLessons(course) : [];
  const doneCount = lessons.filter((l) => done[l.id]).length;
  const totalMin = lessons.reduce((n, l) => n + l.minutes, 0);
  const pct = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;
  const go = (id: string) => router.push(`/lessons/lesson?id=${encodeURIComponent(id)}`);

  return (
    <AppLayout>
      <div className="min-h-screen px-5 pt-14 pb-28" style={{ background: 'linear-gradient(180deg, #E3F6EC 0%, #F4F5F7 300px)' }}>
        <button onClick={() => router.back()} aria-label="Back" className="w-10 h-10 rounded-full bg-white surface flex items-center justify-center">
          <ArrowLeft size={18} className="text-ink" />
        </button>
        <p className="eyebrow mt-5">Mini lessons</p>
        <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-[1.1] mt-1">
          {courseName(currentModality?.shortName ?? '')} {parts ? 'study path' : 'course'}
        </h1>
        {course && (
          <p className="text-slate-500 text-[15px] mt-1.5">
            {parts ? `${parts.length} parts` : `${course.modules.length} modules`} · {lessons.length} lessons · about {Math.round(totalMin / 60)} hours, a few minutes at a time
          </p>
        )}

        {failed && <p className="text-[14px] text-slate-500 mt-8">Lessons for this registry aren’t available yet.</p>}
        {!course && !failed && <p className="text-[14px] text-slate-400 mt-8">Loading…</p>}

        {course && (
          <>
            {/* Progress + continue */}
            <div className="surface rounded-[22px] p-5 mt-5">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-bold text-ink">{doneCount} of {lessons.length} lessons done</p>
                <p className="text-[14px] font-extrabold" style={{ color: GREEN }}>{pct}%</p>
              </div>
              <div className="h-2 rounded-full bg-slate-100 mt-2.5 overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: GREEN }} />
              </div>
              {up ? (
                <button onClick={() => router.push(pathHref(up))} className="btn-primary w-full h-12 rounded-2xl text-[15px] font-bold mt-4 flex items-center justify-center gap-2 px-4">
                  <PlayCircle size={18} className="shrink-0" />
                  <span className="truncate">{doneCount ? 'Continue' : 'Start'}: {up.kind === 'lesson' ? up.lesson.title : `${up.part.title} checkpoint`}</span>
                </button>
              ) : !isPro ? (
                <button onClick={() => router.push('/subscription')} className="btn-primary w-full h-12 rounded-2xl text-[15px] font-bold mt-4">
                  Unlock every lesson with Pro
                </button>
              ) : (
                <p className="text-[14px] font-semibold text-ink mt-4">You’ve finished the whole course. 🎉</p>
              )}
              {!isPro && (
                <p className="text-[12.5px] text-slate-400 mt-3 leading-snug">Free: the first lesson of every {parts ? 'section' : 'module'}. Pro: all {lessons.length}.</p>
              )}
            </div>

            {parts && <StudyPath course={course} done={done} up={up} isPro={isPro} open={open} onToggle={setOpen} />}

            {/* Modules (registries without a study path yet) */}
            {!parts && <div className="mt-6 space-y-3">
              {course.modules.map((m, mi) => {
                const mDone = m.lessons.filter((l) => done[l.id]).length;
                const expanded = open === m.id;
                return (
                  <div key={m.id} className="surface rounded-[22px] overflow-hidden">
                    <button onClick={() => setOpen(expanded ? '' : m.id)} className="w-full p-4 flex items-center gap-3.5 text-left">
                      <ModuleIcon icon={m.icon} index={mi} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">Module {mi + 1}</span>
                        <span className="block text-[15.5px] font-bold text-ink leading-tight">{m.title}</span>
                        <span className="block text-[12.5px] text-slate-400 font-medium mt-0.5">
                          {mDone === m.lessons.length ? 'Complete' : `${mDone}/${m.lessons.length} lessons`} · {m.lessons.reduce((n, l) => n + l.minutes, 0)} min
                        </span>
                      </span>
                      {mDone === m.lessons.length ? (
                        <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: GREEN }}>
                          <Check size={15} strokeWidth={3} className="text-white" />
                        </span>
                      ) : (
                        <ChevronDown size={18} className={cn('text-slate-400 shrink-0 transition-transform', expanded && 'rotate-180')} />
                      )}
                    </button>
                    {expanded && (
                      <div className="border-t border-slate-100">
                        {m.description && <p className="px-4 pt-3 text-[13px] text-slate-500 leading-snug">{m.description}</p>}
                        <ol className="py-1.5">
                          {m.lessons.map((l, li) => {
                            const locked = !isPro && !isFreeLesson(course, l.id);
                            const r = done[l.id];
                            return (
                              <li key={l.id}>
                                <button onClick={() => (locked ? router.push('/subscription') : go(l.id))} className="w-full px-4 py-2.5 flex items-center gap-3 text-left active:bg-slate-50">
                                  <span
                                    className={cn('w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[12px] font-extrabold', r ? 'text-white' : 'bg-slate-100 text-slate-500')}
                                    style={r ? { backgroundColor: GREEN } : undefined}
                                  >
                                    {r ? <Check size={14} strokeWidth={3} /> : li + 1}
                                  </span>
                                  <span className="flex-1 min-w-0">
                                    <span className={cn('block text-[14.5px] font-semibold leading-snug', locked ? 'text-slate-400' : 'text-ink')}>{l.title}</span>
                                    <span className="flex items-center gap-1 text-[12px] text-slate-400 mt-0.5">
                                      <Clock size={11} /> {l.minutes} min{r ? ` · ${r.score}/${r.total} on the check` : li === 0 && !isPro ? ' · Free' : ''}
                                      {hasVideo(l.id) && (
                                        <span className="inline-flex items-center gap-0.5 ml-1 font-semibold" style={{ color: locked ? undefined : GREEN }}>
                                          <PlayCircle size={11} /> Video{!isPro && !videoIsFree(l.id) ? ' · Pro' : ''}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  {locked && <Lock size={15} className="text-slate-300 shrink-0" />}
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>}
          </>
        )}
      </div>
    </AppLayout>
  );
}
