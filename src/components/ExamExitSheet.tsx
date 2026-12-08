'use client';

import { LogOut, Send, Trash2, X } from 'lucide-react';
import { formatClock } from '@/lib/examSession';

// "Exit exam" choices for a mock exam in progress
export default function ExamExitSheet({
  remaining,
  answered,
  total,
  timed,
  onSaveExit,
  onSubmit,
  onDiscard,
  onClose,
}: {
  remaining: number | null;
  answered: number;
  total: number;
  timed: boolean;
  onSaveExit: () => void;
  onSubmit: () => void;
  onDiscard: () => void;
  onClose: () => void;
}) {
  const row = 'w-full flex items-start gap-3.5 p-4 rounded-2xl text-left active:scale-[0.99] transition-transform';
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900/45" />
      <div
        role="dialog"
        aria-label="Exit exam"
        className="relative w-full max-w-lg bg-white rounded-t-[28px] px-5 pt-3 slide-up"
        style={{ paddingBottom: 'max(20px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-4" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[20px] font-extrabold text-ink tracking-tight">Leave the exam?</p>
            <p className="text-[13.5px] text-slate-500 mt-1">
              {answered} of {total} answered{timed && remaining !== null ? ` · ${formatClock(remaining)} left` : ''}
            </p>
          </div>
          <button onClick={onClose} aria-label="Keep going" className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-2.5 mt-4">
          <button onClick={onSaveExit} className={`${row} bg-slate-50`}>
            <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 surface"><LogOut size={18} className="text-ink" /></span>
            <span>
              <span className="block text-[15px] font-bold text-ink">Save &amp; exit</span>
              <span className="block text-[13px] text-slate-500 mt-0.5 leading-snug">
                {timed ? 'Your answers are saved. The clock keeps running, like stepping out of a real exam.' : 'Your answers are saved. Pick up where you left off.'}
              </span>
            </span>
          </button>
          <button onClick={onSubmit} className={`${row} bg-[#e8f8f2]`}>
            <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: '#3abc83' }}><Send size={17} className="text-white" /></span>
            <span>
              <span className="block text-[15px] font-bold text-ink">Submit now</span>
              <span className="block text-[13px] text-slate-500 mt-0.5 leading-snug">See your score. Unanswered questions count as wrong, like the real exam.</span>
            </span>
          </button>
          <button onClick={onDiscard} className={`${row} bg-red-50`}>
            <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0"><Trash2 size={17} className="text-red-500" /></span>
            <span>
              <span className="block text-[15px] font-bold text-red-600">Discard exam</span>
              <span className="block text-[13px] text-slate-500 mt-0.5 leading-snug">Throw away this attempt. Next time starts fresh.</span>
            </span>
          </button>
        </div>
        <button onClick={onClose} className="w-full mt-3 h-12 rounded-2xl text-[15px] font-bold text-white" style={{ backgroundColor: '#0E1726' }}>
          Keep going
        </button>
      </div>
    </div>
  );
}
