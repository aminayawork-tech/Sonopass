'use client';

import { useRouter } from 'next/navigation';
import { Check, ChevronDown, Flag, Lock, PlayCircle } from 'lucide-react';
import { checkpointKey, checkpointPassed, isFreeLesson, partLessons, partModules, pathHref, type Course, type LessonResult, type PathStep } from '@/lib/lessons';
import { formatLength, lessonVideo } from '@/lib/lessonVideos';
import { cn } from '@/lib/utils';

const GREEN = '#2ea873';

// A registry's lessons in study order: parts that build on each other, each ending in a checkpoint.
// Nothing is locked by order, so people studying a weak area can still jump ahead.
export default function StudyPath({ course, done, up, isPro, open, onToggle }: {
  course: Course;
  done: Record<string, LessonResult>;
  up: PathStep | null;
  isPro: boolean;
  open: string | null;
  onToggle: (id: string) => void;
}) {
  const router = useRouter();
  const parts = course.parts ?? [];

  return (
    <ol className="mt-6">
      {parts.map((part, pi) => {
        const lessons = partLessons(course, part);
        const doneCount = lessons.filter((l) => done[l.id]).length;
        const check = done[checkpointKey(part.id)];
        const complete = doneCount === lessons.length && checkpointPassed(check);
        const here = up?.kind === 'checkpoint' ? up.part.id === part.id : !!up && lessons.some((l) => l.id === up.lesson.id);
        const expanded = open === part.id;
        const last = pi === parts.length - 1;
        let n = 0;
        return (
          <li key={part.id} className="relative flex gap-3 pb-3">
            {/* Trail */}
            <div className="w-9 shrink-0 flex flex-col items-center">
              <span
                className={cn('w-9 h-9 rounded-full flex items-center justify-center text-[14px] font-extrabold mt-4 z-10', complete || here ? 'text-white' : 'bg-white surface text-slate-500')}
                style={complete || here ? { backgroundColor: GREEN } : undefined}
              >
                {complete ? <Check size={17} strokeWidth={3} /> : pi + 1}
              </span>
              {!last && <span className="absolute top-[52px] -bottom-4 w-[3px] rounded-full" style={{ backgroundColor: complete ? GREEN : '#D5E5DC' }} />}
            </div>

            <div className="surface rounded-[22px] overflow-hidden flex-1 min-w-0" style={here ? { boxShadow: `0 0 0 2px ${GREEN}` } : undefined}>
              <button onClick={() => onToggle(expanded ? '' : part.id)} aria-expanded={expanded} className="w-full p-4 flex items-start gap-3 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-wide" style={{ color: here ? GREEN : '#94a3b8' }}>
                    Part {pi + 1}{here ? ' · You’re here' : ''}
                  </span>
                  <span className="block text-[17px] font-extrabold text-ink leading-tight mt-0.5">{part.title}</span>
                  <span className="block text-[13px] text-slate-500 leading-snug mt-1">{part.why}</span>
                  <span className="block text-[12.5px] text-slate-400 font-medium mt-1.5">
                    {complete ? 'Complete' : `${doneCount}/${lessons.length} lessons`} · {lessons.reduce((m, l) => m + l.minutes, 0)} min
                  </span>
                </span>
                <ChevronDown size={18} className={cn('text-slate-400 shrink-0 mt-1 transition-transform', expanded && 'rotate-180')} />
              </button>

              {expanded && (
                <div className="border-t border-slate-100 pb-3">
                  {partModules(course, part).map((m) => (
                    <div key={m.id}>
                      <p className="px-4 pt-4 pb-1 text-[12.5px] font-bold text-ink">
                        {m.step ?? m.title}
                        {m.step && part.modules.length > 1 && <span className="block text-[12px] font-medium text-slate-400">{m.title}</span>}
                      </p>
                      <ol>
                        {m.lessons.map((l) => {
                          n += 1;
                          const locked = !isPro && !isFreeLesson(course, l.id);
                          const r = done[l.id];
                          const next = up?.kind === 'lesson' && up.lesson.id === l.id;
                          const video = lessonVideo(l.id);
                          return (
                            <li key={l.id}>
                              <button
                                onClick={() => router.push(locked ? '/subscription' : pathHref({ kind: 'lesson', lesson: l }))}
                                className={cn('w-full px-4 py-2.5 flex items-center gap-3 text-left active:bg-slate-50', next && 'bg-[#EEF9F3]')}
                              >
                                <span
                                  className={cn('w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[12px] font-extrabold', r || next ? 'text-white' : 'bg-slate-100 text-slate-500')}
                                  style={r || next ? { backgroundColor: GREEN } : undefined}
                                >
                                  {r ? <Check size={14} strokeWidth={3} /> : n}
                                </span>
                                <span className="flex-1 min-w-0">
                                  <span className={cn('block text-[14.5px] font-semibold leading-snug', locked ? 'text-slate-400' : 'text-ink')}>{l.title}</span>
                                  <span className="flex items-center gap-1.5 text-[12px] text-slate-400 mt-0.5">
                                    {video && (
                                      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: locked ? undefined : GREEN }}>
                                        <PlayCircle size={12} /> {formatLength(video.seconds)}
                                      </span>
                                    )}
                                    <span>{video ? '· ' : ''}{r ? `${r.score}/${r.total} on the check` : `${l.minutes} min read`}{!isPro && !locked && !r ? ' · Free' : ''}</span>
                                  </span>
                                </span>
                                {locked && <Lock size={15} className="text-slate-300 shrink-0" />}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}

                  <button
                    onClick={() => router.push(isPro ? pathHref({ kind: 'checkpoint', part }) : '/subscription')}
                    className="mx-4 mt-3 w-[calc(100%-2rem)] rounded-2xl p-3.5 flex items-center gap-3 text-left"
                    style={{ backgroundColor: checkpointPassed(check) ? '#EEF9F3' : up?.kind === 'checkpoint' && here ? '#DDF3E7' : '#F4F5F7' }}
                  >
                    <Flag size={18} className="shrink-0" style={{ color: GREEN }} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14.5px] font-bold text-ink">Checkpoint</span>
                      <span className="block text-[12.5px] text-slate-500 leading-snug">
                        {check ? `Best score ${check.score}/${check.total}${checkpointPassed(check) ? '' : ' · Try again'}` : 'A short quiz on this whole part'}
                      </span>
                    </span>
                    {!isPro ? <Lock size={15} className="text-slate-300 shrink-0" /> : checkpointPassed(check) ? <Check size={17} strokeWidth={3} style={{ color: GREEN }} /> : null}
                  </button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
