'use client';

import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, X, BookOpen, Target, AlertTriangle, Lightbulb, Trophy, Clock } from 'lucide-react';
import { ProPaywall } from '@/components/AccessGuard';
import { useModality } from '@/contexts/ModalityContext';
import { useAuth } from '@/contexts/AuthContext';
import { completeLesson, findLesson, isFreeLesson, lessonAfter, loadCourse, type Course, type LessonCard } from '@/lib/lessons';
import { recordAnswer } from '@/lib/userStats';
import { shuffleQuestions } from '@/lib/shuffle';
import { isAnswerCorrect } from '@/lib/hotspot';
import { allQuestions } from '@/lib/questions';
import { trackEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { lessonVideo, videoIsFree } from '@/lib/lessonVideos';
import { LessonVideoCard } from '@/components/lessons/LessonVideoCard';

const GREEN = '#2ea873';

interface QuizQuestion {
  id: string;
  question: string;
  category: string;
  options: { letter: string; text: string }[];
  correctAnswer: string | null;
  explanation: string | null;
}

type Step =
  | { type: 'card'; card: LessonCard; n: number }
  | { type: 'pearl' }
  | { type: 'quiz'; q: QuizQuestion; n: number }
  | { type: 'done' };

const CARD_STYLE: Record<LessonCard['kind'], { label: string; icon: typeof BookOpen; color: string; bg: string }> = {
  learn: { label: 'Learn', icon: BookOpen, color: '#2563eb', bg: '#fff' },
  exam: { label: 'On the exam', icon: Target, color: '#7c3aed', bg: '#F6F2FF' },
  traps: { label: 'Exam traps', icon: AlertTriangle, color: '#d97706', bg: '#FFF8EB' },
};

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Bold the lesson's key terms where they appear in the text
function withTerms(text: string, terms: string[]): ReactNode {
  const list = terms.filter((t) => t.length > 2).sort((a, b) => b.length - a.length);
  if (!list.length) return text;
  const re = new RegExp(`\\b(${list.map(escapeRegExp).join('|')})\\b`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) => (i % 2 === 1 ? <strong key={i} className="font-bold text-ink">{part}</strong> : part));
}

function LessonPlayer() {
  const router = useRouter();
  const params = useSearchParams();
  const lessonId = params.get('id') ?? '';
  const { currentModality } = useModality();
  const { isPro, ready, proReady } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const registry = currentModality?.id;
  useEffect(() => {
    if (!registry) return;
    setCourse(null);
    setQuestions(null);
    setStepIndex(0);
    setAnswers({});
    loadCourse(registry).then(setCourse).catch(() => setFailed(true));
  }, [registry, lessonId]);

  const found = course ? findLesson(course, lessonId) : null;
  const lesson = found?.lesson;

  useEffect(() => {
    if (!lesson || !registry) return;
    import(`@/data/${registry}/questions.json`)
      .then((m) => {
        const byId = new Map(allQuestions<QuizQuestion>(m.default ?? m).map((q) => [q.id, q]));
        const picked = lesson.quiz.map((id) => byId.get(id)).filter(Boolean) as QuizQuestion[];
        setQuestions(shuffleQuestions(picked as never[]) as unknown as QuizQuestion[]);
      })
      .catch(() => setQuestions([]));
    trackEvent('lesson_start', lesson.id);
  }, [lesson, registry]);

  const steps: Step[] = useMemo(() => {
    if (!lesson || !questions) return [];
    let n = 0;
    return [
      ...lesson.cards.map((card) => ({ type: 'card' as const, card, n: card.kind === 'learn' ? ++n : n })),
      ...(lesson.pearl ? [{ type: 'pearl' as const }] : []),
      ...questions.map((q, i) => ({ type: 'quiz' as const, q, n: i + 1 })),
      { type: 'done' as const },
    ];
  }, [lesson, questions]);

  const step = steps[stepIndex];
  const score = (questions ?? []).filter((q) => answers[q.id] && isAnswerCorrect(q, answers[q.id])).length;

  useEffect(() => {
    if (step?.type === 'done' && registry && lesson) {
      completeLesson(registry, lesson.id, score, questions?.length ?? 0);
      trackEvent('lesson_complete', `${lesson.id} ${score}/${questions?.length ?? 0}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.type]);

  useEffect(() => {
    document.getElementById('app-scroll')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [stepIndex]);

  if (failed || (course && !found)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-[#F4F5F7]">
        <p className="text-[16px] font-bold text-ink">This lesson isn’t available for {currentModality?.shortName ?? 'this registry'}.</p>
        <button onClick={() => router.replace('/lessons')} className="btn-primary h-12 px-6 rounded-2xl text-[15px] font-bold mt-5">See the course</button>
      </div>
    );
  }

  if (!course || !lesson || !questions || !ready || !proReady) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] text-slate-400 text-[15px]">Loading…</div>;
  }

  if (!isPro && !isFreeLesson(course, lesson.id)) {
    return (
      <ProPaywall
        title="Unlock every lesson"
        message={`Free members get the first lesson of every module. Pro unlocks all ${course.modules.reduce((n, m) => n + m.lessons.length, 0)} ${currentModality?.shortName ?? ''} lessons, plus mock exams, study mode and flashcards.`}
      />
    );
  }

  const video = lessonVideo(lesson.id);
  const answered = step?.type === 'quiz' ? answers[step.q.id] : undefined;
  const after = lessonAfter(course, lesson.id);
  const afterOpen = after && (isPro || isFreeLesson(course, after.id));
  const progress = steps.length > 1 ? Math.min(1, stepIndex / (steps.length - 1)) : 0;

  const answer = (letter: string) => {
    if (step?.type !== 'quiz' || answered || !registry) return;
    setAnswers((a) => ({ ...a, [step.q.id]: letter }));
    recordAnswer(isAnswerCorrect(step.q, letter), step.q.category, registry, { hints: false, questionId: step.q.id });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col" style={{ background: 'linear-gradient(180deg, #E3F6EC 0%, #F4F5F7 260px)' }}>
      {/* Header */}
      <div className="px-5 pt-14 max-w-lg w-full mx-auto">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/lessons')} aria-label="Close lesson" className="w-9 h-9 rounded-full bg-white/80 surface flex items-center justify-center shrink-0">
            <X size={17} className="text-ink" />
          </button>
          <div className="flex-1 h-2 rounded-full bg-slate-900/10 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress * 100}%`, backgroundColor: GREEN }} />
          </div>
          <span className="flex items-center gap-1 text-[12.5px] font-bold text-slate-400 shrink-0"><Clock size={12} /> {lesson.minutes} min</span>
        </div>
      </div>

      <div className="flex-1 px-5 pt-6 pb-6 max-w-lg w-full mx-auto">
        {stepIndex === 0 && (
          <div className="mb-5">
            <p className="eyebrow">Module {found!.moduleIndex + 1} · {found!.module.title}</p>
            <h1 className="text-[27px] font-extrabold tracking-[-0.03em] text-ink leading-[1.12] mt-1.5">{lesson.title}</h1>
            {lesson.hook && <p className="text-[15px] text-slate-500 italic mt-2 leading-snug">“{lesson.hook}”</p>}
          </div>
        )}

        {stepIndex === 0 && video && <LessonVideoCard lessonId={lesson.id} video={video} locked={!isPro && !videoIsFree(found!.module.id)} />}

        {step?.type === 'card' && (() => {
          const s = CARD_STYLE[step.card.kind];
          const Icon = s.icon;
          return (
            <div key={stepIndex} className="slide-up surface rounded-[22px] p-5" style={{ backgroundColor: s.bg }}>
              <div className="flex items-center gap-2" style={{ color: s.color }}>
                <Icon size={15} strokeWidth={2.5} />
                <span className="text-[11.5px] font-extrabold tracking-[0.08em] uppercase">
                  {s.label}{step.card.kind === 'learn' ? ` · ${step.n}` : ''}
                </span>
              </div>
              <p className="text-[16.5px] leading-[1.65] text-slate-700 mt-3">{withTerms(step.card.text, lesson.keyTerms)}</p>
            </div>
          );
        })()}

        {step?.type === 'pearl' && (
          <div key={stepIndex} className="slide-up space-y-3">
            <div className="rounded-[22px] p-5 text-white" style={{ background: 'linear-gradient(135deg, #0f9f6a 0%, #2ea873 55%, #3abc83 100%)' }}>
              <div className="flex items-center gap-2 text-white/85">
                <Lightbulb size={15} strokeWidth={2.5} />
                <span className="text-[11.5px] font-extrabold tracking-[0.08em] uppercase">Remember</span>
              </div>
              <p className="text-[19px] font-extrabold leading-snug mt-2.5">{lesson.pearl}</p>
            </div>
            {lesson.think && (
              <div className="surface rounded-[22px] p-5">
                <p className="text-[11.5px] font-extrabold tracking-[0.08em] uppercase text-slate-400">Think it through</p>
                <p className="text-[15.5px] leading-relaxed text-slate-700 mt-2">{lesson.think}</p>
              </div>
            )}
            {lesson.keyTerms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {lesson.keyTerms.map((t) => (
                  <span key={t} className="px-2.5 py-1 rounded-full bg-white surface text-[12px] font-semibold text-slate-600">{t}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {step?.type === 'quiz' && (
          <div key={stepIndex} className="slide-up">
            <p className="eyebrow">Quick check · {step.n} of {questions.length}</p>
            <p className="text-[18.5px] font-extrabold text-ink tracking-[-0.02em] leading-snug mt-2">{step.q.question}</p>
            <div className="mt-4 flex flex-col gap-2.5">
              {step.q.options.map((o) => {
                const chosen = answered === o.letter;
                const right = o.letter === step.q.correctAnswer;
                const show = !!answered;
                return (
                  <button
                    key={o.letter}
                    onClick={() => answer(o.letter)}
                    disabled={show}
                    className={cn(
                      'rounded-2xl p-3.5 flex items-start gap-3 text-left border-2 text-[14.5px] font-semibold leading-snug text-ink',
                      show && right ? 'border-[#2ea873] bg-[#EEF9F3]' : show && chosen ? 'border-rose-400 bg-rose-50' : 'bg-white surface border-transparent'
                    )}
                  >
                    <span
                      className={cn('w-7 h-7 rounded-lg flex items-center justify-center text-[13px] font-extrabold shrink-0', show && right ? 'text-white' : show && chosen ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600')}
                      style={show && right ? { backgroundColor: GREEN } : undefined}
                    >
                      {show && right ? <Check size={14} strokeWidth={3} /> : show && chosen ? <X size={14} strokeWidth={3} /> : o.letter}
                    </span>
                    <span className="pt-0.5">{o.text}</span>
                  </button>
                );
              })}
            </div>
            {answered && step.q.explanation && (
              <p className="text-[13.5px] text-slate-600 leading-relaxed bg-white surface rounded-2xl p-3.5 mt-3">{step.q.explanation}</p>
            )}
          </div>
        )}

        {step?.type === 'done' && (
          <div className="slide-up text-center pt-6">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center" style={{ backgroundColor: '#EEF9F3' }}>
              <Trophy size={30} style={{ color: GREEN }} />
            </div>
            <p className="eyebrow mt-5">Lesson complete</p>
            <h1 className="text-[27px] font-extrabold tracking-[-0.03em] text-ink leading-tight mt-1">{lesson.title}</h1>
            {questions.length > 0 && (
              <p className="text-[15px] text-slate-500 mt-2">
                {score} of {questions.length} on the quick check.{score < questions.length ? ' The ones you missed will come back in your reviews.' : ' Nice work.'}
              </p>
            )}
            {after && (
              <div className="surface rounded-[22px] p-4 mt-7 text-left">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Up next</p>
                <p className="text-[15.5px] font-bold text-ink mt-0.5">{after.title}</p>
                <p className="text-[12.5px] text-slate-400 mt-0.5">{after.minutes} min{afterOpen ? '' : ' · Pro'}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom actions */}
      <div className="sticky bottom-0 px-5 pt-3 bg-white border-t border-slate-900/5" style={{ paddingBottom: 'max(16px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}>
        <div className="max-w-lg mx-auto flex gap-3">
          {step?.type === 'done' ? (
            <>
              <button onClick={() => router.push('/lessons')} className="btn-secondary flex-1 h-12 rounded-2xl text-[15px] font-bold">All lessons</button>
              {after && (
                <button
                  onClick={() => router.push(afterOpen ? `/lessons/lesson?id=${encodeURIComponent(after.id)}` : '/subscription')}
                  className="btn-primary flex-[1.4] h-12 rounded-2xl text-[15px] font-bold"
                >
                  {afterOpen ? 'Next lesson' : 'Unlock with Pro'}
                </button>
              )}
            </>
          ) : (
            <>
              {stepIndex > 0 && step?.type !== 'quiz' && (
                <button onClick={() => setStepIndex(stepIndex - 1)} aria-label="Previous" className="btn-secondary w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
                  <ArrowLeft size={18} />
                </button>
              )}
              <button
                onClick={() => setStepIndex(Math.min(stepIndex + 1, steps.length - 1))}
                disabled={step?.type === 'quiz' && !answered}
                className="btn-primary flex-1 h-12 rounded-2xl text-[15.5px] font-bold disabled:opacity-40"
              >
                {step?.type === 'quiz'
                  ? step.n === questions.length ? 'Finish lesson' : 'Next question'
                  : steps[stepIndex + 1]?.type === 'quiz' ? 'Start the quick check' : 'Continue'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LessonPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F4F5F7]" />}>
      <LessonPlayer />
    </Suspense>
  );
}
