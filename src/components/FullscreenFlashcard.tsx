'use client';

import { useState, useRef, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

interface FlashcardSlide {
  front: React.ReactNode;
  back: React.ReactNode;
}

interface Props {
  cards: FlashcardSlide[];
  initialIndex?: number;
  onClose: () => void;
  accentColor?: string;
}

const SWIPE_DISTANCE = 90; // px past which a released card flies off
const TAP_MOVE_LIMIT = 10;
const FLY_MS = 260;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export default function FullscreenFlashcard({ cards, initialIndex = 0, onClose, accentColor = '#3abc83' }: Props) {
  const [index, setIndex] = useState(initialIndex);
  const [flipped, setFlipped] = useState(false);
  const [flipCount, setFlipCount] = useState(0);
  // Live drag offset while a finger (or mouse) is on the card
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  // Card flying off the screen after a swipe
  const [flying, setFlying] = useState<'left' | 'right' | null>(null);
  const [risenKey, setRisenKey] = useState(0);

  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const lastTouchTime = useRef(0);

  // Lock body scroll while open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const flip = () => {
    setFlipped((f) => !f);
    setFlipCount((c) => c + 1);
  };

  // dir 'left' = next card, 'right' = previous card
  const goTo = (next: number, dir: 'left' | 'right') => {
    if (next < 0 || next >= cards.length || flying) return;
    if (prefersReducedMotion()) {
      setIndex(next);
      setFlipped(false);
      setDrag(null);
      return;
    }
    setFlying(dir);
    setTimeout(() => {
      setIndex(next);
      setFlipped(false);
      setFlying(null);
      setDrag(null);
      setRisenKey((k) => k + 1);
    }, FLY_MS);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (flying) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ dx: 0, dy: 0 });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ dx: e.clientX - start.current.x, dy: e.clientY - start.current.y });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    start.current = null;
    if (e.pointerType === 'touch') lastTouchTime.current = Date.now();

    if (Math.abs(dx) < TAP_MOVE_LIMIT && Math.abs(dy) < TAP_MOVE_LIMIT) {
      setDrag(null);
      flip();
      return;
    }
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) {
      const dir = dx < 0 ? 'left' : 'right';
      const next = dir === 'left' ? index + 1 : index - 1;
      if (next >= 0 && next < cards.length) {
        goTo(next, dir);
        return;
      }
    }
    setDrag(null); // spring back
  };

  const card = cards[index];
  const reduce = prefersReducedMotion();
  const dx = drag?.dx ?? 0;
  const pull = Math.min(Math.abs(dx) / 160, 1); // 0..1, how far the next card has risen

  // Top card position: follows the finger, flies off, or springs back
  let cardTransform = 'translateX(0) rotate(0deg)';
  let cardTransition = reduce ? 'none' : `transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)`;
  if (flying) {
    const sign = flying === 'left' ? -1 : 1;
    cardTransform = `translateX(${sign * 135}%) rotate(${sign * 16}deg)`;
    cardTransition = `transform ${FLY_MS}ms ease-in, opacity ${FLY_MS}ms ease-in`;
  } else if (drag && !reduce) {
    cardTransform = `translateX(${dx}px) rotate(${dx * 0.05}deg)`;
    cardTransition = 'none';
  }

  const hasNext = index < cards.length - 1;
  const hasPrev = index > 0;
  const hint = dx < -20 && hasNext ? 'next' : dx > 20 && hasPrev ? 'prev' : null;
  const hintOpacity = Math.min(Math.abs(dx) / 110, 1);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ backgroundColor: '#F5F7FA' }}>
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
        <button
          onClick={onClose}
          className="w-9 h-9 flex items-center justify-center rounded-xl bg-white shadow-sm border border-gray-100 active:bg-gray-50"
        >
          <X size={18} className="text-gray-600" />
        </button>

        <span className="text-gray-400 text-[13px] font-medium tabular-nums">
          {index + 1} / {cards.length}
        </span>

        <button
          onClick={flip}
          className="w-9 h-9 flex items-center justify-center rounded-xl bg-white shadow-sm border border-gray-100 active:bg-gray-50"
        >
          <RotateCcw size={16} className="text-gray-600" />
        </button>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 mx-5 rounded-full bg-gray-200 shrink-0 mb-4">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${((index + 1) / cards.length) * 100}%`, backgroundColor: accentColor }}
        />
      </div>

      {/* Hint */}
      <p className="text-center text-gray-400 text-[12px] mb-3 shrink-0">
        {flipped ? 'Tap to flip back · swipe to navigate' : 'Tap to flip · swipe to navigate'}
      </p>

      {/* Card area: a small deck, with the top card draggable */}
      <div className="flex-1 mx-4 mb-6 relative select-none" style={{ touchAction: 'pan-y' }}>
        {/* Cards waiting underneath (visual only) */}
        {cards.length - index > 2 && (
          <div
            aria-hidden
            className="absolute inset-0 rounded-3xl bg-white border border-gray-100"
            style={{ transform: `translateY(${26 - pull * 12}px) scale(${0.88 + pull * 0.05})`, transition: drag ? 'none' : 'transform 300ms ease-out', opacity: 0.6 }}
          />
        )}
        {cards.length - index > 1 && (
          <div
            aria-hidden
            className="absolute inset-0 rounded-3xl bg-white border border-gray-100 shadow-sm"
            style={{ transform: `translateY(${13 - pull * 13}px) scale(${0.94 + pull * 0.06})`, transition: drag ? 'none' : 'transform 300ms ease-out' }}
          />
        )}

        {/* Swipe hints */}
        {hint && (
          <span
            className={`absolute top-4 z-20 px-3 py-1.5 rounded-full text-[12px] font-extrabold text-white pointer-events-none ${hint === 'next' ? 'right-4' : 'left-4'}`}
            style={{ backgroundColor: accentColor, opacity: hintOpacity }}
          >
            {hint === 'next' ? 'Next →' : '← Previous'}
          </span>
        )}

        {/* Top card */}
        <div
          key={risenKey}
          className={`absolute inset-0 z-10 ${risenKey > 0 && !reduce ? 'card-rise' : ''}`}
          style={{ transform: cardTransform, transition: cardTransition, cursor: 'grab', touchAction: 'pan-y' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { start.current = null; setDrag(null); }}
          onClick={(e) => {
            // Taps are handled on pointer-up; ignore the click that follows
            e.preventDefault();
          }}
        >
          <div className="w-full h-full" style={{ perspective: '1200px' }}>
            <div
              key={flipCount}
              className={`w-full h-full ${flipCount > 0 && !reduce ? 'card-lift' : ''}`}
            >
              <div
                className="w-full h-full relative"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  transition: reduce ? 'none' : 'transform 560ms cubic-bezier(0.34, 1.35, 0.64, 1)',
                }}
              >
                {/* Front */}
                <div
                  className="absolute inset-0 rounded-3xl flex items-center justify-center p-6 overflow-y-auto bg-white border border-gray-100"
                  style={{ backfaceVisibility: 'hidden', boxShadow: '0 14px 34px -18px rgba(14,23,38,0.35)' }}
                >
                  {card?.front}
                </div>

                {/* Back */}
                <div
                  className="absolute inset-0 rounded-3xl flex items-start p-6 overflow-y-auto"
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    backgroundColor: '#fff',
                    border: `1px solid ${accentColor}40`,
                    borderTop: `4px solid ${accentColor}`,
                    boxShadow: '0 14px 34px -18px rgba(14,23,38,0.35)',
                  }}
                >
                  {card?.back}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Nav buttons */}
      <div className="flex items-center justify-between px-5 pb-8 shrink-0 gap-4">
        <button
          onClick={() => goTo(index - 1, 'right')}
          disabled={!hasPrev}
          className="flex-1 h-12 rounded-2xl flex items-center justify-center gap-2 bg-white border border-gray-200 shadow-sm disabled:opacity-30 active:bg-gray-50 transition-colors"
        >
          <ChevronLeft size={18} className="text-gray-600" />
          <span className="text-gray-700 text-[14px] font-medium">Previous</span>
        </button>

        <button
          onClick={() => goTo(index + 1, 'left')}
          disabled={!hasNext}
          className="flex-1 h-12 rounded-2xl flex items-center justify-center gap-2 shadow-sm active:opacity-80 transition-opacity disabled:opacity-30"
          style={{ backgroundColor: accentColor }}
        >
          <span className="text-white text-[14px] font-bold">Next</span>
          <ChevronRight size={18} className="text-white" />
        </button>
      </div>
    </div>
  );
}
