'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const GREEN = '#2ea873';

export interface QuizQuestion {
  id: string;
  question: string;
  category: string;
  options: { letter: string; text: string }[];
  correctAnswer: string | null;
  explanation: string | null;
}

// One question with instant feedback: lesson quick checks and part checkpoints
export default function QuizCard({ label, q, answered, onAnswer }: { label: string; q: QuizQuestion; answered?: string; onAnswer: (letter: string) => void }) {
  const show = !!answered;
  return (
    <div className="slide-up">
      <p className="eyebrow">{label}</p>
      <p className="text-[18.5px] font-extrabold text-ink tracking-[-0.02em] leading-snug mt-2">{q.question}</p>
      <div className="mt-4 flex flex-col gap-2.5">
        {q.options.map((o) => {
          const chosen = answered === o.letter;
          const right = o.letter === q.correctAnswer;
          return (
            <button
              key={o.letter}
              onClick={() => onAnswer(o.letter)}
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
      {show && q.explanation && (
        <p className="text-[13.5px] text-slate-600 leading-relaxed bg-white surface rounded-2xl p-3.5 mt-3">{q.explanation}</p>
      )}
    </div>
  );
}
