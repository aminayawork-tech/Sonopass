'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import ExamInterface from '@/components/ExamInterface';
import AppLayout from '@/components/layout/AppLayout';
import { shuffleQuestions } from '@/lib/shuffle';
import { useModality } from '@/contexts/ModalityContext';
import { allQuestions } from '@/lib/questions';
import { dueIds } from '@/lib/review';
import { getStats } from '@/lib/userStats';
import { trackEvent } from '@/lib/analytics';

const MAX_PER_SESSION = 20;

// Questions due for review (missed before), oldest first. Pro only (free members get
// their due questions inside the daily Quick 10).
export default function ReviewPage() {
  const [questions, setQuestions] = useState<any[] | null>(null);
  const [key, setKey] = useState(0);
  const { currentModality, loadQuestions } = useModality();

  useEffect(() => {
    if (!currentModality) return;
    (async () => {
      try {
        const all = allQuestions<any>(await loadQuestions());
        const byId = new Map(all.map((q) => [q.id, q]));
        const due = dueIds(getStats(), currentModality.id).map((id) => byId.get(id)).filter(Boolean).slice(0, MAX_PER_SESSION);
        if (due.length) trackEvent('review_start', String(due.length));
        setQuestions(shuffleQuestions(due));
      } catch (error) {
        console.error('Failed to load questions:', error);
        setQuestions([]);
      }
    })();
  }, [key, currentModality, loadQuestions]);

  if (!questions || !currentModality) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <div className="text-3xl font-semibold text-gray-600">Loading...</div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <AppLayout>
        <div className="min-h-screen px-5 pt-24 flex flex-col items-center text-center" style={{ backgroundColor: '#F4F5F7' }}>
          <CheckCircle2 size={48} style={{ color: '#2ea873' }} />
          <h1 className="text-[24px] font-extrabold text-ink mt-4">All caught up</h1>
          <p className="text-[15px] text-slate-500 mt-2 max-w-xs">
            Nothing is due for review in {currentModality.shortName}. Questions you miss will come back here after 1, 3, 7 and 21 days.
          </p>
          <Link href="/dashboard" className="btn-primary h-12 px-6 rounded-2xl flex items-center justify-center text-[15px] font-bold mt-7">
            Back to dashboard
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <ExamInterface
      key={key}
      questions={questions}
      title="Review"
      mode="practice"
      modality={currentModality.id}
      onComplete={() => trackEvent('review_complete', String(questions.length))}
      onRestart={() => setKey((k) => k + 1)}
    />
  );
}
