'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, X, CalendarDays, Timer, RotateCcw, Zap, CloudUpload, Bell } from 'lucide-react';
import { useModality } from '@/contexts/ModalityContext';
import { useAuth } from '@/contexts/AuthContext';
import { getSupabase } from '@/lib/supabase/client';
import { saveOnboarding, daysUntil } from '@/lib/onboarding';
import { recordAnswer, getStats } from '@/lib/userStats';
import { focusCategory } from '@/lib/review';
import { shuffleQuestions } from '@/lib/shuffle';
import { isAnswerCorrect } from '@/lib/hotspot';
import { allQuestions } from '@/lib/questions';
import { formatTime, markRemindersAsked, remindersSupported, setReminders } from '@/lib/reminders';
import { trackEvent } from '@/lib/analytics';
import { styleFor } from '@/components/ModalitySelector';
import GradientIcon from '@/components/GradientIcon';
import OfferPanel from '@/components/OfferPanel';
import { TryFreeFirst } from '@/components/FreeStart';
import { OAuthButtons } from '@/components/auth/AuthShell';
import { cn } from '@/lib/utils';

type Step = 'welcome' | 'exam' | 'date' | 'goal' | 'check' | 'result' | 'offer' | 'account';
type Goal = 5 | 10 | 20;

const GOALS: { value: Goal; title: string; sub: string }[] = [
  { value: 5, title: '5 minutes a day', sub: 'One Quick 10' },
  { value: 10, title: '10 minutes a day', sub: 'Quick 10 + your reviews · recommended' },
  { value: 20, title: '20 minutes a day', sub: 'Plus a weak-topic set' },
];
const REMINDER_TIMES: [number, number][] = [[8, 0], [12, 0], [19, 0], [21, 0]];
const CHECK_SIZE = 5;

interface CheckQuestion {
  id: string;
  question: string;
  category: string;
  options: { letter: string; text: string }[];
  correctAnswer: string | null;
  explanation: string | null;
}

// One question from each of the registry's biggest topics (plain multiple choice, no images)
function pickStarterCheck(all: any[]): CheckQuestion[] {
  const usable = all.filter((q) => q.type !== 'hotspot' && !q.image && !q.imageUrl && q.correctAnswer && q.options?.length >= 2 && q.question.length < 220);
  const byCat = new Map<string, any[]>();
  usable.forEach((q) => byCat.set(q.category, [...(byCat.get(q.category) ?? []), q]));
  const cats = Array.from(byCat.entries()).sort((a, b) => b[1].length - a[1].length).slice(0, CHECK_SIZE);
  const picked = cats.map(([, qs]) => qs[Math.floor(Math.random() * qs.length)]);
  return shuffleQuestions(picked) as CheckQuestion[];
}

const GREEN = '#2ea873';

function Accent({ children }: { children: React.ReactNode }) {
  return <span style={{ color: GREEN }}>{children}</span>;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { allModalities, currentModality, switchModality } = useModality();
  const { configured, user, isPro } = useAuth();
  const registries = allModalities.filter((m) => m.enabled);
  const [step, setStep] = useState<Step>('welcome');
  const [examFocus, setExamFocus] = useState<string | null>(currentModality?.id ?? null);
  const [examDate, setExamDate] = useState('');
  const [goal, setGoal] = useState<Goal>(10);
  const [remind, setRemind] = useState(true);
  const [remindAt, setRemindAt] = useState<[number, number]>([19, 0]);
  const [canRemind, setCanRemind] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setCanRemind(remindersSupported()), []);

  // Starter check
  const [check, setCheck] = useState<CheckQuestion[] | null>(null);
  const [checkIndex, setCheckIndex] = useState(0);
  const [checkAnswers, setCheckAnswers] = useState<Record<string, string>>({});
  const loadedFor = useMemo(() => ({ id: '' }), []);
  useEffect(() => {
    if (step !== 'check' || !examFocus || loadedFor.id === examFocus) return;
    loadedFor.id = examFocus;
    setCheck(null);
    setCheckIndex(0);
    setCheckAnswers({});
    import(`@/data/${examFocus}/questions.json`)
      .then((m) => setCheck(pickStarterCheck(allQuestions<any>(m.default ?? m))))
      .catch(() => setCheck([]));
  }, [step, examFocus, loadedFor]);

  const steps: Step[] = useMemo(() => {
    const list: Step[] = ['welcome', 'exam', 'date', 'goal', 'check', 'result'];
    if (!isPro) list.push('offer');
    if (configured && !user) list.push('account');
    return list;
  }, [configured, user, isPro]);
  const index = Math.max(0, steps.indexOf(step));
  const today = new Date().toISOString().slice(0, 10);

  const persist = async () => {
    const answers = { examFocus, examDate: examDate || null, completedAt: new Date().toISOString(), dailyGoal: goal };
    saveOnboarding(answers);
    if (examFocus) switchModality(examFocus);
    const supabase = getSupabase();
    if (supabase && user) {
      await supabase.from('profiles').update({
        exam_focus: answers.examFocus,
        exam_date: answers.examDate,
        onboarded_at: answers.completedAt,
        updated_at: answers.completedAt,
      }).eq('id', user.id);
    }
  };

  const goTo = async (target: Step | undefined) => {
    const offerIndex = steps.indexOf('offer');
    const targetIndex = target ? steps.indexOf(target) : steps.length;
    // Save answers once the user is past the questions (before the offer / account step, or at the end)
    if (!target || target === 'account' || (offerIndex >= 0 && targetIndex >= offerIndex)) await persist();
    if (target) setStep(target);
    else router.replace('/dashboard');
  };
  const next = async () => {
    if (step === 'exam' && examFocus) switchModality(examFocus);
    if (step === 'goal' && canRemind) {
      if (busy) return;
      if (remind) {
        setBusy(true);
        const r = await setReminders(true, remindAt[0], remindAt[1]);
        trackEvent('reminder_permission', r.enabled ? 'granted-onboarding' : 'declined-onboarding');
        setBusy(false);
      } else {
        markRemindersAsked();
        trackEvent('reminder_permission', 'off-onboarding');
      }
    }
    if (step === 'result') trackEvent('starter_check_complete', `${checkScore}/${check?.length ?? 0}`);
    return goTo(steps[index + 1]);
  };
  const back = () => index > 0 && setStep(steps[index - 1]);
  // Skip never skips the offer: it jumps straight to it (or finishes if already Pro)
  const skip = () => {
    if (examFocus) switchModality(examFocus);
    return goTo(steps.includes('offer') ? 'offer' : steps[steps.length - 1] === 'account' ? 'account' : undefined);
  };

  // Starter check answers count like any practice answer: stats, weak topics and the review queue
  const current = check?.[checkIndex];
  const answered = current ? checkAnswers[current.id] : undefined;
  const answerCheck = (letter: string) => {
    if (!current || answered || !examFocus) return;
    setCheckAnswers((a) => ({ ...a, [current.id]: letter }));
    recordAnswer(isAnswerCorrect(current, letter), current.category, examFocus, { hints: false, questionId: current.id });
  };
  const checkScore = (check ?? []).filter((q) => checkAnswers[q.id] && isAnswerCorrect(q, checkAnswers[q.id])).length;
  const missed = (check ?? []).filter((q) => checkAnswers[q.id] && !isAnswerCorrect(q, checkAnswers[q.id]));
  // Same topic the first Quick 10 will lean on
  const weakTopic = missed.length && examFocus ? focusCategory(getStats(), examFocus)?.name ?? missed[0].category : null;
  const examDays = daysUntil(examDate || null);
  const registryName = registries.find((m) => m.id === examFocus)?.shortName ?? 'registry';
  const nextCheck = () => {
    if (!check) return;
    if (checkIndex < check.length - 1) setCheckIndex(checkIndex + 1);
    else void goTo('result');
  };
  const beforeOffer = steps.includes('offer') ? index < steps.indexOf('offer') : step !== 'account';

  return (
    <div className="min-h-[100dvh] flex flex-col" style={{ background: 'linear-gradient(180deg, #DDF4E8 0%, #EEF7F2 260px, #F4F5F7 560px)' }}>
      {/* Header: back · wordmark · progress · counter */}
      <div className="px-5 pt-5 max-w-lg w-full mx-auto">
        <div className="flex items-center gap-3">
          {index > 0 && (
            <button onClick={back} aria-label="Back" className="w-9 h-9 -ml-1 shrink-0 rounded-full bg-white/80 surface flex items-center justify-center">
              <ArrowLeft size={17} className="text-ink" />
            </button>
          )}
          <p className="text-[20px] font-extrabold tracking-[-0.03em] leading-none shrink-0">
            <span className="text-ink">Sono</span><Accent>Buddy</Accent>
          </p>
          <div className="flex-1 flex gap-1.5 min-w-0">
            {steps.map((s, i) => (
              <div key={s} className="h-1.5 flex-1 rounded-full transition-colors" style={{ backgroundColor: i <= index ? GREEN : 'rgba(14,23,38,0.10)' }} />
            ))}
          </div>
          <span className="text-[13px] font-bold text-slate-400 shrink-0 tabular-nums">
            {String(index + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      <div className="flex-1 px-5 pt-8 pb-6 max-w-lg w-full mx-auto">
        {step === 'welcome' && (
          <div className="slide-up">
            <p className="eyebrow">Registry prep that knows you</p>
            <h1 className="text-[34px] font-extrabold tracking-[-0.035em] text-ink leading-[1.08] mt-3">
              Know exactly <Accent>what to study next.</Accent>
            </h1>
            <p className="text-slate-500 text-[16px] mt-3 leading-relaxed">A few minutes a day. SonoBuddy remembers what you miss, brings it back, and shows your weak spots.</p>
            <div className="mt-6 flex flex-col gap-3">
              {[
                { icon: Zap, gradient: 'emerald' as const, title: 'A fresh 10 every day', sub: 'Built from your missed questions and weak topics' },
                { icon: RotateCcw, gradient: 'blue' as const, title: '3,200+ questions, every one explained', sub: 'Misses come back until you’ve got them' },
                { icon: Timer, gradient: 'violet' as const, title: 'Full-length mock exams', sub: 'Same length and time limit as the real registry' },
              ].map((f) => (
                <div key={f.title} className="bg-white surface rounded-[20px] p-3.5 flex items-center gap-3.5">
                  <GradientIcon icon={f.icon} gradient={f.gradient} size={40} />
                  <div>
                    <p className="text-[15px] font-bold text-ink">{f.title}</p>
                    <p className="text-[12.5px] text-slate-400 font-medium">{f.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'exam' && (
          <div className="slide-up">
            <p className="eyebrow">All {registries.length} registries in one app</p>
            <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-[1.1] mt-3">
              Which exam are you <Accent>studying for?</Accent>
            </h1>
            <p className="text-slate-500 text-[15px] mt-1.5">You can switch anytime from Home.</p>
            <div className="mt-5 flex flex-col gap-2.5">
              {registries.map((m) => {
                const s = styleFor(m);
                const active = examFocus === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setExamFocus(m.id)}
                    className={cn('rounded-2xl p-3 flex items-center gap-3 text-left border-2 active:scale-[0.99] transition-transform', active ? 'border-[#2ea873] bg-[#EEF9F3]' : 'bg-white surface border-transparent')}
                  >
                    <GradientIcon icon={s.icon} gradient={s.gradient} size={40} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14.5px] font-bold text-ink leading-tight">{m.name}</span>
                      <span className="block text-[12px] text-slate-400 font-medium mt-0.5">{m.questionCount} questions</span>
                    </span>
                    {active && (
                      <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: GREEN }}>
                        <Check size={14} strokeWidth={3} className="text-white" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 'date' && (
          <div className="slide-up">
            <GradientIcon icon={CalendarDays} gradient="violet" size={52} />
            <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-[1.1] mt-6">
              When is <Accent>your exam?</Accent>
            </h1>
            <p className="text-slate-500 text-[15px] mt-1.5">We’ll count down the days on your Home screen.</p>
            <label className="block mt-6 min-w-0">
              <span className="text-[13px] font-semibold text-slate-600">Exam date</span>
              <div className="relative mt-1.5">
                <input
                  type="date"
                  min={today}
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  style={examDate ? undefined : { color: 'transparent' }}
                  className="date-input block w-full min-w-0 max-w-full h-12 px-4 rounded-2xl bg-white border border-slate-200 text-[16px] text-ink outline-none focus:border-[#2ea873] focus:ring-2 focus:ring-[#2ea873]/20"
                />
                {!examDate && (
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[16px] text-slate-400">Tap to choose a date</span>
                )}
              </div>
            </label>
            <button onClick={() => { setExamDate(''); void goTo('goal'); }} className="mt-4 text-[14px] font-semibold text-slate-500">
              I haven’t scheduled it yet
            </button>
          </div>
        )}

        {step === 'goal' && (
          <div className="slide-up">
            <p className="eyebrow">Your daily goal</p>
            <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-[1.1] mt-3">
              How much time <Accent>can you give it?</Accent>
            </h1>
            <p className="text-slate-500 text-[15px] mt-1.5 leading-relaxed">
              {examDays !== null && examDays > 0
                ? `Your ${registryName} exam is ${examDays} ${examDays === 1 ? 'day' : 'days'} away. Small daily sessions beat cramming.`
                : 'Small daily sessions beat cramming.'}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              {GOALS.map((g) => {
                const active = goal === g.value;
                return (
                  <button
                    key={g.value}
                    onClick={() => setGoal(g.value)}
                    className={cn('rounded-2xl p-3.5 flex items-center gap-3 text-left border-2 active:scale-[0.99] transition-transform', active ? 'border-[#2ea873] bg-[#EEF9F3]' : 'bg-white surface border-transparent')}
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-bold text-ink leading-tight">{g.title}</span>
                      <span className="block text-[12.5px] text-slate-400 font-medium mt-0.5">{g.sub}</span>
                    </span>
                    {active && (
                      <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: GREEN }}>
                        <Check size={14} strokeWidth={3} className="text-white" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {canRemind && (
              <div className="bg-white surface rounded-[20px] p-4 mt-4">
                <div className="flex items-center gap-3">
                  <GradientIcon icon={Bell} gradient="amber" size={36} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-bold text-ink">Remind me to study</p>
                    <p className="text-[12.5px] text-slate-400 font-medium">One a day at most, none if you’ve studied</p>
                  </div>
                  <button
                    role="switch"
                    aria-checked={remind}
                    aria-label="Remind me to study"
                    onClick={() => setRemind(!remind)}
                    className="relative w-[50px] h-[30px] rounded-full transition-colors shrink-0"
                    style={{ backgroundColor: remind ? GREEN : '#cbd5e1' }}
                  >
                    <span className="absolute top-[3px] w-6 h-6 rounded-full bg-white shadow transition-all" style={{ left: remind ? 23 : 3 }} />
                  </button>
                </div>
                {remind && (
                  <div className="grid grid-cols-4 gap-2 mt-3">
                    {REMINDER_TIMES.map(([h, m]) => {
                      const on = remindAt[0] === h && remindAt[1] === m;
                      return (
                        <button
                          key={h}
                          onClick={() => setRemindAt([h, m])}
                          className={cn('h-9 rounded-xl text-[12.5px] font-bold transition-colors', on ? 'text-white' : 'bg-slate-100 text-slate-600')}
                          style={on ? { backgroundColor: GREEN } : undefined}
                        >
                          {formatTime(h, m)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === 'check' && (
          <div className="slide-up">
            {!check ? (
              <p className="text-slate-400 text-[15px] mt-10 text-center">Picking your questions…</p>
            ) : check.length === 0 || !current ? (
              <p className="text-slate-500 text-[15px] mt-10 text-center">No starter questions for this registry yet. Tap Skip to continue.</p>
            ) : (
              <>
                <p className="eyebrow">Starter check · {checkIndex + 1} of {check.length}</p>
                <div className="flex gap-1.5 mt-2.5">
                  {check.map((q, i) => (
                    <div key={q.id} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i <= checkIndex ? GREEN : 'rgba(14,23,38,0.10)' }} />
                  ))}
                </div>
                <p className="text-[12px] font-bold text-blue-600 uppercase tracking-wide mt-4">{current.category}</p>
                <p className="text-[19px] font-extrabold text-ink tracking-[-0.02em] leading-snug mt-1.5">{current.question}</p>
                <div className="mt-4 flex flex-col gap-2.5">
                  {current.options.map((o) => {
                    const chosen = answered === o.letter;
                    const isRight = o.letter === current.correctAnswer;
                    const show = !!answered;
                    return (
                      <button
                        key={o.letter}
                        onClick={() => answerCheck(o.letter)}
                        disabled={show}
                        className={cn(
                          'rounded-2xl p-3.5 flex items-start gap-3 text-left border-2 text-[14.5px] font-semibold leading-snug text-ink',
                          show && isRight ? 'border-[#2ea873] bg-[#EEF9F3]' : show && chosen ? 'border-rose-400 bg-rose-50' : 'bg-white surface border-transparent'
                        )}
                      >
                        <span className={cn('w-7 h-7 rounded-lg flex items-center justify-center text-[13px] font-extrabold shrink-0', show && isRight ? 'text-white' : show && chosen ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600')} style={show && isRight ? { backgroundColor: GREEN } : undefined}>
                          {show && isRight ? <Check size={14} strokeWidth={3} /> : show && chosen ? <X size={14} strokeWidth={3} /> : o.letter}
                        </span>
                        <span className="pt-0.5">{o.text}</span>
                      </button>
                    );
                  })}
                </div>
                {answered && current.explanation && (
                  <p className="text-[13.5px] text-slate-600 leading-relaxed bg-white surface rounded-2xl p-3.5 mt-3">{current.explanation}</p>
                )}
                {!answered && (
                  <p className="text-[11.5px] text-slate-400 text-center mt-4">5 quick questions to find your starting point. No pressure, it’s not graded.</p>
                )}
              </>
            )}
          </div>
        )}

        {step === 'result' && (
          <div className="slide-up">
            <p className="eyebrow">Your starting point</p>
            <h1 className="text-[31px] font-extrabold tracking-[-0.035em] text-ink leading-[1.1] mt-3">
              {checkScore} of {check?.length ?? 0}. <Accent>Here’s your plan.</Accent>
            </h1>
            <div className="bg-white surface rounded-[20px] px-4 py-1.5 mt-5">
              {(check ?? []).map((q) => {
                const ok = !!checkAnswers[q.id] && isAnswerCorrect(q, checkAnswers[q.id]);
                return (
                  <div key={q.id} className="flex items-center gap-2.5 py-2.5 border-t first:border-t-0 border-slate-100 text-[14px] font-semibold text-ink">
                    {ok ? <Check size={16} strokeWidth={3} style={{ color: GREEN }} /> : <X size={16} strokeWidth={3} className="text-rose-500" />}
                    {q.category}
                  </div>
                );
              })}
            </div>
            <div className="rounded-[22px] p-4.5 mt-3.5 text-white" style={{ padding: 18, background: 'linear-gradient(135deg, #0f9f6a 0%, #2ea873 55%, #3abc83 100%)' }}>
              <p className="text-[11.5px] font-extrabold tracking-[0.08em] uppercase text-white/80">Your Today plan is ready</p>
              <ul className="text-[15px] font-bold mt-2 leading-relaxed list-disc pl-5">
                {missed.length > 0 && <li>The {missed.length === 1 ? 'one' : missed.length} you missed {missed.length === 1 ? 'comes' : 'come'} back tomorrow</li>}
                <li>{weakTopic ? `Today’s Quick 10 leans on ${weakTopic}` : 'Today’s Quick 10 is ready: great start'}</li>
                <li>{examDays !== null && examDays > 0 ? `${examDays} days to go · ${goal} min a day` : `${goal} min a day`}</li>
              </ul>
            </div>
            <p className="text-[11.5px] text-slate-400 mt-3 leading-snug">
              Students who fix weak topics early do best. This is a study starting point, not a prediction of your exam result.
            </p>
          </div>
        )}

        {step === 'offer' && (
          <div className="slide-up">
            <p className="eyebrow">SonoBuddy Pro</p>
            <h1 className="text-[32px] font-extrabold tracking-[-0.035em] text-ink leading-[1.08] mt-3">
              {weakTopic ? <>Fix {weakTopic} <Accent>faster.</Accent></> : <>Unlock <Accent>everything.</Accent></>}
            </h1>
            <p className="text-slate-500 text-[15px] mt-1.5 mb-5">Start with something free, or open everything with Pro.</p>
            <TryFreeFirst modality={examFocus} quickTen from="onboarding" onLeave={persist} />
            <OfferPanel onPurchased={next} onContinueFree={next} continueFreeLabel="Continue with free (1 Quick 10 a day)" />
          </div>
        )}

        {step === 'account' && (
          <div className="slide-up">
            <GradientIcon icon={CloudUpload} gradient="emerald" size={52} />
            <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-[1.1] mt-6">
              Save your <Accent>progress.</Accent>
            </h1>
            <p className="text-slate-500 text-[15px] mt-1.5 leading-relaxed">
              Create a free account so your stats, streak and flashcards follow you to your phone and the web.
            </p>
            <div className="mt-6">
              <OAuthButtons next="/dashboard" />
            </div>
          </div>
        )}
      </div>

      {/* Bottom action (the offer step has its own buttons) */}
      {step !== 'offer' && (
        <div className="px-5 pt-3 bg-white border-t border-slate-900/5" style={{ paddingBottom: 'max(16px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}>
          <div className="max-w-lg mx-auto">
            {step === 'account' ? (
              <button onClick={() => goTo(undefined)} className="block w-full text-center text-[15px] font-semibold text-slate-500 py-3">Maybe later</button>
            ) : (
              <>
                {step === 'check' ? (
                  <button
                    onClick={nextCheck}
                    disabled={!answered}
                    className="btn-primary w-full py-4 rounded-2xl text-[16px] font-bold disabled:opacity-40 active:scale-[0.98] transition-transform"
                  >
                    {check && checkIndex === check.length - 1 ? 'See my starting point' : 'Next'}
                  </button>
                ) : (
                  <button
                    onClick={() => void next()}
                    disabled={(step === 'exam' && !examFocus) || (step === 'date' && !examDate)}
                    className="btn-primary w-full py-4 rounded-2xl text-[16px] font-bold disabled:opacity-40 active:scale-[0.98] transition-transform"
                  >
                    {step === 'welcome' ? 'Get started' : busy ? 'One moment…' : 'Continue'}
                  </button>
                )}
                {step === 'welcome' && configured && !user && (
                  <Link href="/login?next=/dashboard" className="block text-center text-[14px] font-semibold text-slate-500 mt-3">I already have an account</Link>
                )}
                {step !== 'welcome' && step !== 'result' && beforeOffer && (
                  <button onClick={skip} className="block w-full text-center text-[14px] font-semibold text-slate-400 mt-3">Skip</button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
