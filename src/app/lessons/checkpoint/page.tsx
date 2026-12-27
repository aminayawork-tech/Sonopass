'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flag, Trophy, X } from 'lucide-react';
import { ProPaywall } from '@/components/AccessGuard';
import QuizCard, { type QuizQuestion } from '@/components/lessons/QuizCard';
import { useModality } from '@/contexts/ModalityContext';
import { useAuth } from '@/contexts/AuthContext';
import { CHECKPOINT_PASS, CHECKPOINT_SIZE, checkpointKey, completeLesson, loadCourse, partLessons, pathHref, type Course } from '@/lib/lessons';
import { recordAnswer } from '@/lib/userStats';
import { shuffle, shuffleQuestions } from '@/lib/shuffle';
import { isAnswerCorrect } from '@/lib/hotspot';
import { allQuestions } from '@/lib/questions';
import { trackEvent } from '@/lib/analytics';

const GREEN = '#2ea873';

// The quiz at the end of each part of a study path: questions the part's lessons didn't use
function Checkpoint() {
  const router = useRouter();
  const partId = useSearchParams().get('part') ?? '';
  const { currentModality } = useModality();
  const { isPro, ready, proReady } = useAuth();
  const registry = currentModality?.id;
  const [course, setCourse] = useState<Course | null>(null);
  const [failed, setFailed] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);

  const partIndex = course?.parts?.findIndex((p) => p.id === partId) ?? -1;
  const part = partIndex >= 0 ? course!.parts![partIndex] : null;

  useEffect(() => {
    if (!registry) return;
    setCourse(null);
    setFailed(false);
    loadCourse(registry).then(setCourse).catch(() => setFailed(true));
  }, [registry]);

  useEffect(() => {
    if (!part || !registry) return;
    setQuestions(null);
    setIndex(0);
    setAnswers({});
    import(`@/data/${registry}/questions.json`)
      .then((m) => {
        const byId = new Map(allQuestions<QuizQuestion>(m.default ?? m).map((q) => [q.id, q]));
        const pool = part.quiz.map((id) => byId.get(id)).filter(Boolean) as QuizQuestion[];
        setQuestions(shuffleQuestions(shuffle(pool).slice(0, CHECKPOINT_SIZE) as never[]) as unknown as QuizQuestion[]);
      })
      .catch(() => setFailed(true));
  }, [part, registry, attempt]);

  const finished = !!questions?.length && index >= questions.length;
  const score = (questions ?? []).filter((q) => answers[q.id] && isAnswerCorrect(q, answers[q.id])).length;

  useEffect(() => {
    if (!finished || !registry || !part || !questions) return;
    completeLesson(registry, checkpointKey(part.id), score, questions.length);
    trackEvent('checkpoint_complete', `${part.id} ${score}/${questions.length}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  useEffect(() => {
    document.getElementById('app-scroll')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [index]);

  if (failed || (course && !part)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-[#F4F5F7]">
        <p className="text-[16px] font-bold text-ink">This checkpoint isn’t available for {currentModality?.shortName ?? 'this registry'}.</p>
        <button onClick={() => router.replace('/lessons')} className="btn-primary h-12 px-6 rounded-2xl text-[15px] font-bold mt-5">See the study path</button>
      </div>
    );
  }
  if (!course || !part || !questions || !ready || !proReady) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] text-slate-400 text-[15px]">Loading…</div>;
  }
  if (!isPro) {
    return <ProPaywall title="Unlock checkpoints" message="Pro includes a checkpoint quiz at the end of every part, plus all lessons, mock exams, study mode and flashcards." />;
  }

  const q = questions[index];
  const answered = q ? answers[q.id] : undefined;
  const nextPart = course.parts![partIndex + 1];
  const passed = questions.length > 0 && score / questions.length >= CHECKPOINT_PASS;

  const answer = (letter: string) => {
    if (!q || answered || !registry) return;
    setAnswers((a) => ({ ...a, [q.id]: letter }));
    recordAnswer(isAnswerCorrect(q, letter), q.category, registry, { hints: false, questionId: q.id });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col" style={{ background: 'linear-gradient(180deg, #E3F6EC 0%, #F4F5F7 260px)' }}>
      <div className="px-5 pt-14 max-w-lg w-full mx-auto">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/lessons')} aria-label="Close checkpoint" className="w-9 h-9 rounded-full bg-white/80 surface flex items-center justify-center shrink-0">
            <X size={17} className="text-ink" />
          </button>
          <div className="flex-1 h-2 rounded-full bg-slate-900/10 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-300" style={{ width: `${(index / questions.length) * 100}%`, backgroundColor: GREEN }} />
          </div>
          <span className="flex items-center gap-1 text-[12.5px] font-bold text-slate-400 shrink-0"><Flag size={12} /> Checkpoint</span>
        </div>
      </div>

      <div className="flex-1 px-5 pt-6 pb-6 max-w-lg w-full mx-auto">
        {q ? (
          <QuizCard key={q.id} label={`Part ${partIndex + 1} · ${part.title} · ${index + 1} of ${questions.length}`} q={q} answered={answered} onAnswer={answer} />
        ) : (
          <div className="slide-up text-center pt-6">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center" style={{ backgroundColor: passed ? '#EEF9F3' : '#FFF8EB' }}>
              {passed ? <Trophy size={30} style={{ color: GREEN }} /> : <Flag size={28} style={{ color: '#d97706' }} />}
            </div>
            <p className="eyebrow mt-5">Part {partIndex + 1} checkpoint</p>
            <h1 className="text-[27px] font-extrabold tracking-[-0.03em] text-ink leading-tight mt-1">{score} of {questions.length} correct</h1>
            <p className="text-[15px] text-slate-500 mt-2 leading-snug">
              {passed
                ? nextPart ? `You’re ready for Part ${partIndex + 2}.` : 'You’ve finished the path. A mock exam is the best next step.'
                : `Aim for ${Math.ceil(questions.length * CHECKPOINT_PASS)}. Go back over the lessons you were unsure about, then try again. The ones you missed will come back in your reviews.`}
            </p>
            {passed && nextPart && (
              <div className="surface rounded-[22px] p-4 mt-7 text-left">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Up next · Part {partIndex + 2}</p>
                <p className="text-[15.5px] font-bold text-ink mt-0.5">{nextPart.title}</p>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">{nextPart.why}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 px-5 pt-3 bg-white border-t border-slate-900/5" style={{ paddingBottom: 'max(16px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}>
        <div className="max-w-lg mx-auto flex gap-3">
          {q ? (
            <button onClick={() => setIndex(index + 1)} disabled={!answered} className="btn-primary flex-1 h-12 rounded-2xl text-[15.5px] font-bold disabled:opacity-40">
              {index === questions.length - 1 ? 'See my score' : 'Next question'}
            </button>
          ) : (
            <>
              <button onClick={() => router.push('/lessons')} className="btn-secondary flex-1 h-12 rounded-2xl text-[15px] font-bold">Study path</button>
              {!passed ? (
                <button onClick={() => setAttempt(attempt + 1)} className="btn-primary flex-[1.4] h-12 rounded-2xl text-[15px] font-bold">Try again</button>
              ) : nextPart ? (
                <button onClick={() => router.push(pathHref({ kind: 'lesson', lesson: partLessons(course, nextPart)[0] }))} className="btn-primary flex-[1.4] h-12 rounded-2xl text-[15px] font-bold">
                  Start Part {partIndex + 2}
                </button>
              ) : (
                <button onClick={() => router.push('/exam/mock-exams')} className="btn-primary flex-[1.4] h-12 rounded-2xl text-[15px] font-bold">Take a mock exam</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CheckpointPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F4F5F7]" />}>
      <Checkpoint />
    </Suspense>
  );
}
