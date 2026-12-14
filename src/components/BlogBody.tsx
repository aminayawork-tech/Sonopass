'use client';

import { useMemo, useState } from 'react';
import { Check, X, Lightbulb, ArrowUpRight } from 'lucide-react';
import type { BlogPart, QuizQuestion } from '@/lib/blog';
import { trackEvent } from '@/lib/analytics';

// Renders a blog post body: HTML sections with interactive practice questions in between.
// Questions are real SonoBuddy questions; readers tap an answer, see the explanation, and get a score.

function QuizCard({ q, n, chosen, onChoose }: { q: QuizQuestion; n: number; chosen?: string; onChoose: (letter: string) => void }) {
  const [hint, setHint] = useState(false);
  const answered = chosen !== undefined;
  const right = chosen === q.correctAnswer;
  return (
    <div className="not-prose my-6 rounded-3xl border border-gray-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-extrabold uppercase tracking-widest" style={{ color: '#2ea873' }}>Question {n}</span>
        {q.category && <span className="px-2.5 py-1 rounded-full bg-gray-100 text-[11.5px] font-semibold text-gray-500">{q.category}</span>}
      </div>
      <p className="mt-3 text-[18px] font-bold text-gray-900 leading-snug">{q.question}</p>
      <div className="mt-4 flex flex-col gap-2.5">
        {q.options.map((o) => {
          const isCorrect = o.letter === q.correctAnswer;
          const isChosen = o.letter === chosen;
          const style = !answered
            ? 'border-gray-200 hover:border-[#3abc83] hover:bg-[#f3fbf7]'
            : isCorrect
              ? 'border-[#3abc83] bg-[#e8f8f2]'
              : isChosen
                ? 'border-red-400 bg-red-50'
                : 'border-gray-100 bg-gray-50 opacity-70';
          return (
            <button
              key={o.letter}
              type="button"
              disabled={answered}
              onClick={() => onChoose(o.letter)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl border-[1.5px] text-left transition-colors ${style}`}
            >
              <span
                className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-extrabold border-2 ${
                  answered && isCorrect ? 'bg-[#3abc83] border-[#3abc83] text-white' : answered && isChosen ? 'bg-red-500 border-red-500 text-white' : 'border-gray-300 text-gray-600'
                }`}
              >
                {o.letter}
              </span>
              <span className="flex-1 text-[15.5px] text-gray-800">{o.text}</span>
              {answered && isCorrect && <Check size={18} className="text-[#2ea873] shrink-0" />}
              {answered && isChosen && !isCorrect && <X size={18} className="text-red-500 shrink-0" />}
            </button>
          );
        })}
      </div>
      {!answered && q.hint && (
        <button type="button" onClick={() => setHint((h) => !h)} className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-amber-700">
          <Lightbulb size={15} /> {hint ? 'Hide hint' : 'Need a hint?'}
        </button>
      )}
      {!answered && hint && q.hint && <p className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[14.5px] text-amber-900">{q.hint}</p>}
      {answered && (
        <div className={`mt-4 rounded-2xl px-4 py-3.5 ${right ? 'bg-[#e8f8f2]' : 'bg-blue-50'}`}>
          <p className={`text-[14px] font-extrabold ${right ? 'text-[#1f8a5c]' : 'text-blue-800'}`}>
            {right ? 'Correct!' : `Not quite. The answer is ${q.correctAnswer}.`}
          </p>
          <p className="mt-1 text-[15px] text-gray-700 leading-relaxed">{q.explanation}</p>
        </div>
      )}
    </div>
  );
}

export default function BlogBody({ parts, slug }: { parts: BlogPart[]; slug: string }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const all = useMemo(() => parts.flatMap((p) => (p.type === 'quiz' ? p.questions : [])), [parts]);
  const total = all.length;
  const done = Object.keys(answers).length;
  const score = all.filter((q) => answers[q.id] === q.correctAnswer).length;
  const lastQuizIndex = parts.map((p) => p.type).lastIndexOf('quiz');

  const choose = (q: QuizQuestion) => (letter: string) => {
    setAnswers((prev) => {
      if (prev[q.id]) return prev;
      const next = { ...prev, [q.id]: letter };
      if (Object.keys(next).length === total) {
        const s = all.filter((x) => next[x.id] === x.correctAnswer).length;
        trackEvent('blog_quiz_done', `${slug}:${s}/${total}`);
      }
      return next;
    });
  };

  let number = 0;
  return (
    <div>
      {parts.map((part, i) => {
        // Article text gets the blog typography; quiz cards keep their own styles
        if (part.type === 'html') return <div key={i} className="blog-content" dangerouslySetInnerHTML={{ __html: part.html }} />;
        return (
          <div key={i}>
            {part.questions.map((q) => {
              number += 1;
              return <QuizCard key={q.id} q={q} n={number} chosen={answers[q.id]} onChoose={choose(q)} />;
            })}
            {i === lastQuizIndex && total > 0 && (
              <div className="not-prose my-8 rounded-3xl p-6 text-white" style={{ background: 'linear-gradient(135deg, #0E1726 0%, #1B2A44 100%)' }}>
                <p className="text-[12px] font-extrabold uppercase tracking-widest" style={{ color: '#4fd49a' }}>Your score</p>
                <p className="mt-2 text-[34px] font-black tabular-nums">{done === total ? `${score} / ${total}` : `${score} / ${done} so far`}</p>
                <p className="mt-1 text-[15px] text-slate-300">
                  {done < total
                    ? `${total - done} question${total - done === 1 ? '' : 's'} left. Answer them all to see your result.`
                    : score >= 9
                      ? 'Excellent. Now test yourself under real timing with a full-length SPI mock.'
                      : score >= 6
                        ? 'Solid base. Drill the topics you missed by category, then try a timed mock.'
                        : 'Good start. Work through the explanations, then practice one topic at a time.'}
                </p>
                <a
                  href="/get?utm_source=blog&utm_medium=quiz&utm_campaign=spi-practice-test"
                  className="mt-5 inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl font-bold text-gray-900"
                  style={{ backgroundColor: '#4fd49a' }}
                >
                  Get 370+ SPI questions in SonoBuddy <ArrowUpRight size={16} />
                </a>
                <p className="mt-3 text-[13px] text-slate-400">Free Quick 10 every day · iPhone and Android</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
