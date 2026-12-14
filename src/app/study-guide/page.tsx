'use client';

import { useState, useEffect, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import AppLayout from '@/components/layout/AppLayout';
import GradientIcon, { gradientCss, gradientFor, type GradientName } from '@/components/GradientIcon';
import { useModality } from '@/contexts/ModalityContext';
import { markLocalProgressChanged } from '@/lib/progressSync';
import { hapticCorrect } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import ReadableText from '@/components/ReadableText';
import GuideSearch, { connectionTargets, type GuideCategory, type KeyTerm, type SearchQuestion } from '@/components/GuideSearch';
import { maybeAskForRating, noteSessionDone } from '@/lib/rating';
import {
  Brain, Activity, AlertTriangle, ClipboardList, Zap,
  BookOpen, ChevronRight, Check, ArrowLeft,
  CheckCircle2, ChevronLeft, RotateCw, Shuffle,
  HeartPulse, GitBranch, Waves, Droplets, ScanLine, AudioWaveform, ListChecks,
  SlidersHorizontal, ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

interface Image {
  filename: string;
  caption: string;
}

interface Section {
  title: string;
  content: string;
}

interface ConnectionEdge {
  piece: string;
  title: string;
  link: string;
}

interface Checkpoint {
  pearl: string;
  reflection: string;
}

interface Topic {
  id: string;
  title: string;
  pieceNumber?: string;
  frontClue?: string;
  corePiece?: string;
  whyLock?: string;
  connectionEdges?: ConnectionEdge[];
  registryApplication?: string;
  puzzleAssembly?: string;
  checkpoint?: Checkpoint;
  content?: string;
  quickSummary?: string;
  clinicalPearls?: string[];
  sections?: Section[];
  keyTakeaways?: string[];
  keyTerms: string[];
  images: Image[];
}

interface Category {
  id: string;
  title: string;
  icon: string;
  color: string;
  description?: string;
  topics: Topic[];
}

interface StudyGuideContent {
  categories: Category[];
}

const CATEGORY_STYLE: Record<string, { icon: LucideIcon; gradient: GradientName }> = {
  'vasc-cerebro': { icon: Brain, gradient: 'violet' },
  'vasc-hemo': { icon: HeartPulse, gradient: 'rose' },
  'vasc-art-anatomy': { icon: GitBranch, gradient: 'orange' },
  'vasc-art-disease': { icon: AlertTriangle, gradient: 'amber' },
  'vasc-ven-anatomy': { icon: Droplets, gradient: 'cyan' },
  'vasc-ven-hemo': { icon: Waves, gradient: 'blue' },
  'vasc-ven-disease': { icon: ScanLine, gradient: 'indigo' },
  'vasc-abdominal': { icon: Activity, gradient: 'emerald' },
  'vasc-physics': { icon: AudioWaveform, gradient: 'emerald' },
  'vasc-quick-ref': { icon: ListChecks, gradient: 'indigo' },
  'spi-sound': { icon: Waves, gradient: 'blue' },
  'spi-pulsed': { icon: AudioWaveform, gradient: 'cyan' },
  'spi-transducers': { icon: ScanLine, gradient: 'violet' },
  'spi-instrumentation': { icon: SlidersHorizontal, gradient: 'emerald' },
  'spi-artifacts': { icon: AlertTriangle, gradient: 'amber' },
  'spi-doppler': { icon: Activity, gradient: 'rose' },
  'spi-hemodynamics': { icon: Droplets, gradient: 'indigo' },
  'spi-safety': { icon: ShieldCheck, gradient: 'orange' },
};

function deckUrl(modalityId: string) {
  return `/study-guides/${modalityId}/puzzle.json`;
}

const iconMap: Record<string, any> = {
  'brain': Brain,
  'activity': Activity,
  'alert-triangle': AlertTriangle,
  'clipboard-list': ClipboardList,
  'zap': Zap,
  'book-open': BookOpen,
};

const colorMap: Record<string, { bg: string; text: string; accent: string }> = {
  'blue': { bg: 'bg-blue-50/50', text: 'text-blue-600', accent: 'bg-blue-500' },
  'red': { bg: 'bg-red-50/50', text: 'text-red-600', accent: 'bg-red-500' },
  'orange': { bg: 'bg-orange-50/50', text: 'text-orange-600', accent: 'bg-orange-500' },
  'green': { bg: 'bg-green-50/50', text: 'text-green-600', accent: 'bg-green-500' },
  'purple': { bg: 'bg-purple-50/50', text: 'text-purple-600', accent: 'bg-purple-500' },
};

function CardSection({ label, accent, children }: { label: string; accent: string; children: React.ReactNode }) {
  return (
    <section className="py-4 border-t border-slate-100 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-2 mb-2">
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
        <p className="eyebrow" style={{ color: accent }}>{label}</p>
      </div>
      {children}
    </section>
  );
}

interface TopicRef {
  category: Category;
  index: number;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// "Ankle-Brachial Index (ABI)" matches on the full term, "ankle brachial index" and "abi"
function termVariants(term: string): string[] {
  const variants = [normalize(term)];
  const paren = term.match(/^(.*)\((.*)\)\s*$/);
  if (paren) variants.push(normalize(paren[1]), normalize(paren[2]));
  return variants.filter((v) => v.length >= 2);
}

function containsWord(haystack: string, needle: string) {
  return ` ${haystack} `.includes(` ${needle} `);
}

// A card titled after the term is a direct hit; cards that list the term are related.
function findTermTargets(categories: Category[], term: string, currentId: string) {
  const variants = termVariants(term);
  const direct: TopicRef[] = [];
  const related: TopicRef[] = [];
  for (const category of categories) {
    category.topics.forEach((topic, index) => {
      if (topic.id === currentId) return;
      const title = normalize(topic.title);
      if (variants.some((v) => containsWord(title, v))) {
        direct.push({ category, index });
      } else if (topic.keyTerms?.some((k) => termVariants(k).some((kv) => variants.includes(kv)))) {
        related.push({ category, index });
      }
    });
  }
  return { direct, related };
}

export default function StudyGuidePage() {
  const [content, setContent] = useState<StudyGuideContent | null>(null);
  const { currentModality, loadQuestions } = useModality();
  // For search: key terms (with definitions) and the practice questions of this registry
  const [keyTerms, setKeyTerms] = useState<KeyTerm[]>([]);
  const [searchQuestions, setSearchQuestions] = useState<SearchQuestion[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [completedTopics, setCompletedTopics] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'flashcards' | 'list'>('flashcards');

  // Flashcard state
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [knownTopics, setKnownTopics] = useState<Set<number>>(new Set());
  const [unknownTopics, setUnknownTopics] = useState<Set<number>>(new Set());

  // Swipe gesture state
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const [swipeDelta, setSwipeDelta] = useState(0);

  // Key-term navigation
  const [returnStack, setReturnStack] = useState<TopicRef[]>([]);
  const [termSheet, setTermSheet] = useState<{ term: string; targets: TopicRef[] } | null>(null);
  const cardScrollRef = useRef<HTMLElement>(null);
  // Got it / Again feedback: the card flies off with a stamp, the next one rises, the segment pops
  const [flyOut, setFlyOut] = useState<'know' | 'review' | null>(null);
  const [riseKey, setRiseKey] = useState(0);
  const [lastRated, setLastRated] = useState<{ index: number; key: number } | null>(null);
  const [deckDone, setDeckDone] = useState(false);
  // After "Review the Again cards": only visit cards still marked Again, then show the summary again
  const [reviewOnly, setReviewOnly] = useState(false);

  useEffect(() => {
    cardScrollRef.current?.scrollTo({ top: 0 });
  }, [currentCardIndex, selectedCategory]);

  // A new deck starts fresh
  useEffect(() => {
    setDeckDone(false);
    setLastRated(null);
    setReviewOnly(false);
  }, [selectedCategory]);

  const goToTopic = (target: TopicRef) => {
    if (target.category.id !== selectedCategory?.id) {
      setKnownTopics(new Set());
      setUnknownTopics(new Set());
    }
    setSelectedCategory(target.category);
    setCurrentCardIndex(target.index);
    setIsFlipped(false);
    setTermSheet(null);
  };

  const jumpToTopic = (target: TopicRef) => {
    if (selectedCategory) {
      setReturnStack((stack) => [...stack, { category: selectedCategory, index: currentCardIndex }]);
    }
    goToTopic(target);
  };

  const jumpBack = () => {
    const previous = returnStack[returnStack.length - 1];
    if (!previous) return;
    setReturnStack((stack) => stack.slice(0, -1));
    goToTopic(previous);
  };

  useEffect(() => {
    if (!currentModality) return;
    let cancelled = false;
    setKeyTerms([]);
    setSearchQuestions([]);
    fetch(`/glossary/${currentModality.id}/key-terms.json`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => { if (!cancelled && Array.isArray(data)) setKeyTerms(data); })
      .catch(() => {});
    const modeName = (key: string) => {
      const n = key.match(/^exam(\d+)$/)?.[1];
      if (!n) return key === 'practice' ? 'Practice question' : key;
      return currentModality.examModes.find((m) => m.id === `mock-${n}`)?.name ?? `Mock Exam ${n}`;
    };
    loadQuestions()
      .then((data: Record<string, SearchQuestion[]> | null) => {
        if (cancelled || !data) return;
        const list: SearchQuestion[] = [];
        for (const [key, qs] of Object.entries(data)) {
          if (!Array.isArray(qs)) continue;
          qs.forEach((q, i) => list.push({ ...q, source: `${modeName(key)} · Q${i + 1}` }));
        }
        setSearchQuestions(list);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentModality?.id]);

  useEffect(() => {
    if (!currentModality) return;
    setContent(null);
    setSelectedCategory(null);
    setReturnStack([]);
    fetch(deckUrl(currentModality.id))
      .then(res => (res.ok ? res.json() : { categories: [] }))
      .then(data => setContent(data))
      .catch(() => setContent({ categories: [] }));
  }, [currentModality]);

  useEffect(() => {
    const saved = localStorage.getItem('completedTopics');
    if (saved) {
      setCompletedTopics(new Set(JSON.parse(saved)));
    }
  }, []);

  const markTopicComplete = (topicId: string) => {
    if (completedTopics.has(topicId)) return;
    const newCompleted = new Set(completedTopics);
    newCompleted.add(topicId);
    setCompletedTopics(newCompleted);
    localStorage.setItem('completedTopics', JSON.stringify(Array.from(newCompleted)));
    markLocalProgressChanged();
  };

  const toggleTopicComplete = (topicId: string) => {
    const newCompleted = new Set(completedTopics);
    if (newCompleted.has(topicId)) {
      newCompleted.delete(topicId);
    } else {
      newCompleted.add(topicId);
    }
    setCompletedTopics(newCompleted);
    localStorage.setItem('completedTopics', JSON.stringify(Array.from(newCompleted)));
    markLocalProgressChanged();
  };

  const searching = searchQuery.trim().length >= 2;

  if (!content) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <p className="text-gray-600">Loading study guide...</p>
        </div>
      </AppLayout>
    );
  }

  // Flashcard View for Category Topics
  if (selectedCategory && viewMode === 'flashcards') {
    const topics = selectedCategory.topics;
    const currentTopic = topics[currentCardIndex];
    const reviewed = knownTopics.size + unknownTopics.size;
    const progress = topics.length > 0 ? Math.round((reviewed / topics.length) * 100) : 0;

    const handleNext = () => {
      if (currentCardIndex < topics.length - 1) {
        setCurrentCardIndex(currentCardIndex + 1);
        setIsFlipped(false);
      }
    };

    const handlePrevious = () => {
      if (currentCardIndex > 0) {
        setCurrentCardIndex(currentCardIndex - 1);
        setIsFlipped(false);
      }
    };

    const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Records the rating, then plays the fly-off before moving on (or showing "Deck complete")
    const rate = (kind: 'know' | 'review') => {
      if (flyOut || deckDone) return;
      const idx = currentCardIndex;
      const topicId = currentTopic.id;
      void hapticCorrect();
      // Where to go after this card
      const againAfter = new Set(unknownTopics);
      if (kind === 'know') againAfter.delete(idx);
      else againAfter.add(idx);
      const nextIndex = reviewOnly
        ? Array.from(againAfter).filter((i) => i > idx).sort((a, b) => a - b)[0]
        : idx < topics.length - 1 ? idx + 1 : undefined;

      const apply = () => {
        if (kind === 'know') {
          setKnownTopics((prev) => new Set(prev).add(idx));
          setUnknownTopics((prev) => { const n = new Set(prev); n.delete(idx); return n; });
          markTopicComplete(topicId);
        } else {
          setUnknownTopics((prev) => new Set(prev).add(idx));
          setKnownTopics((prev) => { const n = new Set(prev); n.delete(idx); return n; });
        }
        setLastRated({ index: idx, key: Date.now() });
        setSwipeDelta(0);
        if (nextIndex === undefined) {
          setDeckDone(true);
          noteSessionDone('Flashcard deck');
          // Rating: a finished deck where most cards were "Got it"
          const known = kind === 'know' ? knownTopics.size + 1 : knownTopics.size;
          if (topics.length >= 3 && known / topics.length >= 0.8) maybeAskForRating('deck-complete', 2600);
          setReviewOnly(false);
        } else {
          setCurrentCardIndex(nextIndex);
          setIsFlipped(false);
          setRiseKey((k) => k + 1);
        }
        cardScrollRef.current?.scrollTo({ top: 0 });
      };

      if (reduceMotion) {
        apply();
        return;
      }
      setFlyOut(kind);
      setTimeout(() => {
        apply();
        setFlyOut(null);
      }, 480);
    };

    const handleKnow = () => rate('know');
    const handleDontKnow = () => rate('review');

    const handleShuffle = () => {
      setKnownTopics(new Set());
      setUnknownTopics(new Set());
      setCurrentCardIndex(0);
      setIsFlipped(false);
      setDeckDone(false);
      setReviewOnly(false);
      setRiseKey((k) => k + 1);
    };

    // Go through the cards marked "Again" (the first one; the rest follow in order)
    const reviewAgainCards = () => {
      const first = Array.from(unknownTopics).sort((a, b) => a - b)[0];
      setDeckDone(false);
      setReviewOnly(true);
      setIsFlipped(false);
      setCurrentCardIndex(first ?? 0);
      setRiseKey((k) => k + 1);
    };

    const SWIPE_THRESHOLD = 60;

    const onTouchStart = (e: React.TouchEvent) => {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
    };

    const onTouchMove = (e: React.TouchEvent) => {
      const dx = e.touches[0].clientX - touchStartX.current;
      const dy = e.touches[0].clientY - touchStartY.current;
      // Only track horizontal swipes; let vertical scroll pass through
      if (Math.abs(dx) < Math.abs(dy)) return;
      e.preventDefault();
      setSwipeDelta(Math.max(-140, Math.min(140, dx)));
    };

    const onTouchEnd = () => {
      if (swipeDelta > SWIPE_THRESHOLD) {
        // Swipe right
        if (isFlipped) { handleKnow(); }
        else { handlePrevious(); }
      } else if (swipeDelta < -SWIPE_THRESHOLD) {
        // Swipe left
        if (isFlipped) { handleDontKnow(); }
        else { handleNext(); }
      }
      setSwipeDelta(0);
    };

    const swipeIntent = flyOut ? flyOut : swipeDelta > SWIPE_THRESHOLD
      ? (isFlipped ? 'know' : 'prev')
      : swipeDelta < -SWIPE_THRESHOLD
        ? (isFlipped ? 'review' : 'next')
        : null;

    const exitFlashcards = () => {
      setSelectedCategory(null);
      setViewMode('flashcards');
      setCurrentCardIndex(0);
      setIsFlipped(false);
      setReturnStack([]);
      setTermSheet(null);
    };

    const previousCard = returnStack[returnStack.length - 1];

    return (
      <div className="h-[100dvh] overflow-hidden flex flex-col" style={{ backgroundColor: '#F4F5F7' }}>
        {/* Header */}
        <header className="shrink-0 bg-white border-b border-slate-900/5 px-4 pt-3 pb-3">
          <div className="max-w-lg mx-auto flex items-center gap-3">
            <button
              onClick={exitFlashcards}
              aria-label="Back"
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 active:bg-slate-200 transition-colors"
            >
              <ArrowLeft size={17} className="text-ink" />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-ink truncate leading-tight tracking-[-0.01em]">{selectedCategory.title}</p>
              <p className="text-[12px] text-slate-400 font-medium mt-0.5">
                {deckDone ? `All ${topics.length} cards done` : `Card ${currentCardIndex + 1} of ${topics.length}`}
                {knownTopics.size > 0 && (
                  <span key={knownTopics.size} className="inline-block count-bump" style={{ color: '#2ea873' }}> · {knownTopics.size} mastered</span>
                )}
              </p>
            </div>
            <button
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 active:bg-slate-200 transition-colors"
            >
              <BookOpen size={16} className="text-ink" />
            </button>
            <button
              onClick={handleShuffle}
              aria-label="Restart deck"
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 active:bg-slate-200 transition-colors"
            >
              <Shuffle size={16} className="text-ink" />
            </button>
          </div>

          {/* Segmented progress */}
          <div className="max-w-lg mx-auto flex gap-1 mt-3">
            {topics.map((_, i) => {
              const color = knownTopics.has(i)
                ? '#3abc83'
                : unknownTopics.has(i)
                  ? '#F5A524'
                  : i === currentCardIndex
                    ? '#0E1726'
                    : '#E4E7EC';
              const popped = lastRated && lastRated.index === i;
              return (
                <div
                  key={popped ? `${i}-${lastRated!.key}` : i}
                  className={cn('h-1 flex-1 rounded-full transition-colors duration-300', popped && 'seg-pop')}
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </div>
        </header>

        {/* Got it / Again stamp, centred on screen so it's visible even on long cards */}
        {flyOut && (
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
            <span
              className="stamp-in inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-[22px] font-extrabold text-white"
              style={{
                backgroundColor: flyOut === 'know' ? '#2ea873' : '#E08E0B',
                boxShadow: '0 12px 30px -10px rgba(14,23,38,0.45)',
                ['--stamp-rot' as string]: `${flyOut === 'know' ? -8 : 8}deg`,
              } as React.CSSProperties}
            >
              {flyOut === 'know' ? <Check size={22} strokeWidth={3} /> : <RotateCw size={20} strokeWidth={3} />}
              {flyOut === 'know' ? 'Got it' : 'Again'}
            </span>
          </div>
        )}

        {/* Card area */}
        <main ref={cardScrollRef} className="flex-1 overflow-y-auto overscroll-contain">
          <div className="min-h-full flex flex-col justify-center px-4 py-6">
            <div className="w-full max-w-lg mx-auto">
              {previousCard && (
                <button
                  onClick={jumpBack}
                  className="btn-secondary mb-3 inline-flex items-center gap-1.5 pl-2.5 pr-3.5 py-1.5 rounded-full text-[12.5px] font-semibold max-w-full active:scale-[0.98] transition-transform"
                >
                  <ArrowLeft size={14} className="shrink-0" />
                  <span className="truncate">Back to {previousCard.category.topics[previousCard.index].title}</span>
                </button>
              )}
              {deckDone ? (
                <DeckComplete
                  known={knownTopics.size}
                  again={unknownTopics.size}
                  total={topics.length}
                  onReviewAgain={reviewAgainCards}
                  onRestart={handleShuffle}
                  onBack={exitFlashcards}
                />
              ) : (
              <div
                key={riseKey}
                className={cn(riseKey > 0 && !flyOut && 'card-rise')}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                style={{
                  transform: flyOut
                    ? `translateX(${flyOut === 'know' ? 130 : -130}%) rotate(${flyOut === 'know' ? 14 : -14}deg)`
                    : `translateX(${swipeDelta}px) rotate(${swipeDelta * 0.025}deg)`,
                  transition: flyOut
                    ? 'transform 320ms cubic-bezier(0.4, 0, 1, 1) 140ms, opacity 320ms ease-in 140ms'
                    : swipeDelta === 0 ? 'transform 0.3s cubic-bezier(.2,.8,.2,1)' : 'none',
                  opacity: flyOut ? 0.4 : 1,
                  position: 'relative',
                  willChange: 'transform',
                }}
              >
                {swipeIntent && (
                  <div
                    className="absolute inset-0 rounded-[28px] z-10 flex items-start justify-center pt-6 pointer-events-none"
                    style={{
                      boxShadow: `inset 0 0 0 2px ${swipeIntent === 'know' ? '#3abc83' : swipeIntent === 'review' ? '#F5A524' : '#0E1726'}`,
                      backgroundColor: swipeIntent === 'know' ? 'rgba(58,188,131,0.06)' : swipeIntent === 'review' ? 'rgba(245,165,36,0.06)' : 'rgba(14,23,38,0.03)',
                    }}
                  >
                    <span
                      className={cn('px-3.5 py-1.5 rounded-full text-[13px] font-bold text-white', flyOut && 'invisible')}
                      style={{ backgroundColor: swipeIntent === 'know' ? '#2ea873' : swipeIntent === 'review' ? '#E08E0B' : '#0E1726' }}
                    >
                      {swipeIntent === 'know' ? 'Got it' : swipeIntent === 'review' ? 'Again' : swipeIntent === 'next' ? 'Next card' : 'Previous card'}
                    </span>
                  </div>
                )}

                {!isFlipped ? (
                  <button
                    onClick={() => setIsFlipped(true)}
                    className="surface w-full text-left rounded-[28px] px-6 pt-7 pb-6"
                  >
                    {currentTopic.pieceNumber && (
                      <p className="eyebrow mb-4" style={{ color: '#2ea873' }}>{currentTopic.pieceNumber}</p>
                    )}
                    <h2 className="text-[27px] font-extrabold text-ink leading-[1.15] tracking-[-0.025em]">
                      {currentTopic.title}
                    </h2>
                    {currentTopic.frontClue && (
                      <p className="text-[16px] text-slate-500 leading-relaxed mt-4">{currentTopic.frontClue}</p>
                    )}
                    <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-slate-400">Tap card to reveal</span>
                      <RotateCw size={14} className="text-slate-300" />
                    </div>
                  </button>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setIsFlipped(false)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setIsFlipped(false); }}
                    className="surface w-full text-left rounded-[28px] px-6 pt-6 pb-5 cursor-pointer"
                  >
                    <h2 className="text-[20px] font-extrabold text-ink leading-snug tracking-[-0.02em] mb-5">
                      {currentTopic.title}
                    </h2>

                    {currentTopic.images?.length > 0 && (
                      <div className="mb-5 space-y-3">
                        {currentTopic.images.map((img) => (
                          <figure key={img.filename}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.filename.startsWith('/') ? img.filename : `/images/study-guide/${img.filename}`}
                              alt={img.caption}
                              className="w-full rounded-2xl bg-black object-contain max-h-64"
                            />
                            <figcaption className="text-[12px] text-slate-400 text-center mt-1.5 leading-snug">{img.caption}</figcaption>
                          </figure>
                        ))}
                      </div>
                    )}

                    <div>
                      {currentTopic.corePiece && (
                        <CardSection label="Core concept" accent="#2ea873">
                          <ReadableText text={currentTopic.corePiece} />
                        </CardSection>
                      )}
                      {currentTopic.whyLock && (
                        <CardSection label="Why it matters" accent="#3B6FE0">
                          <ReadableText text={currentTopic.whyLock} />
                        </CardSection>
                      )}
                      {currentTopic.connectionEdges && currentTopic.connectionEdges.length > 0 && (
                        <CardSection label="Connections" accent="#7C5CE0">
                          <ul className="space-y-2">
                            {connectionTargets(content.categories as GuideCategory[], currentTopic).map((edge, i) => (
                              <li key={i} className="text-[15px] text-slate-700 leading-relaxed flex gap-2.5">
                                <span className="mt-[9px] w-1 h-1 rounded-full bg-slate-300 shrink-0" />
                                {edge.ref ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      jumpToTopic(edge.ref as unknown as TopicRef);
                                    }}
                                    className="text-left"
                                  >
                                    <span className="font-semibold underline decoration-violet-300 underline-offset-2" style={{ color: '#5b3fc4' }}>{edge.title}</span>
                                    {edge.link && <span>: {edge.link}</span>}
                                  </button>
                                ) : (
                                  <span>{edge.link ? `${edge.title}: ${edge.link}` : edge.title}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </CardSection>
                      )}
                      {currentTopic.registryApplication && (
                        <CardSection label="On the registry" accent="#D98A0B">
                          <ReadableText text={currentTopic.registryApplication} />
                        </CardSection>
                      )}
                      {currentTopic.checkpoint && (
                        <CardSection label="Checkpoint" accent="#0E1726">
                          {typeof currentTopic.checkpoint === 'string' ? (
                            <ReadableText text={currentTopic.checkpoint} />
                          ) : (
                            <>
                              {currentTopic.checkpoint.pearl && (
                                <ReadableText text={currentTopic.checkpoint.pearl} />
                              )}
                              {currentTopic.checkpoint.reflection && (
                                <p className="mt-3 pl-3 border-l-2 border-slate-200 text-[14.5px] text-slate-500 italic leading-relaxed">
                                  {currentTopic.checkpoint.reflection}
                                </p>
                              )}
                            </>
                          )}
                        </CardSection>
                      )}
                      {currentTopic.keyTerms && currentTopic.keyTerms.length > 0 && (
                        <CardSection label="Key terms" accent="#8A94A6">
                          <div className="flex flex-wrap gap-1.5">
                            {currentTopic.keyTerms.slice(0, 8).map((t: string, i: number) => {
                              const { direct, related } = findTermTargets(content.categories, t, currentTopic.id);
                              const targets = direct.length > 0 ? direct : related;
                              if (targets.length === 0) {
                                return (
                                  <span key={i} className="px-3 py-1.5 bg-slate-100 rounded-full text-[13px] text-slate-500 font-semibold">{t}</span>
                                );
                              }
                              return (
                                <button
                                  key={i}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (direct.length === 1) jumpToTopic(direct[0]);
                                    else setTermSheet({ term: t, targets });
                                  }}
                                  className="inline-flex items-center gap-1 pl-3 pr-2.5 py-1.5 rounded-full text-[13px] font-semibold active:scale-95 transition-transform"
                                  style={{ backgroundColor: '#e8f8f2', color: '#1f8a5c' }}
                                >
                                  {t}
                                  <ChevronRight size={13} strokeWidth={2.5} />
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[11.5px] text-slate-400 mt-2.5">Tap a green term to study its card</p>
                        </CardSection>
                      )}
                    </div>
                  </div>
                )}
              </div>
              )}

              {!deckDone && (
                <p className="text-center text-[12px] text-slate-400 font-medium mt-4">
                  {isFlipped ? 'Swipe right if you got it, left to see it again' : 'Swipe to move between cards'}
                </p>
              )}
            </div>
          </div>
        </main>

        {/* Action bar */}
        {!deckDone && (
        <footer
          className="shrink-0 bg-white border-t border-slate-900/5 px-4 pt-3"
          style={{ paddingBottom: 'max(12px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}
        >
          <div className="max-w-lg mx-auto flex items-center gap-2.5">
            <button
              onClick={handlePrevious}
              disabled={currentCardIndex === 0}
              aria-label="Previous card"
              className="btn-secondary shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl disabled:opacity-35 active:scale-95 transition-transform"
            >
              <ChevronLeft size={20} />
            </button>

            {isFlipped ? (
              <>
                <button
                  onClick={handleDontKnow}
                  className="btn-secondary flex-1 h-12 rounded-2xl text-[15px] font-bold whitespace-nowrap active:scale-[0.98] transition-transform"
                  style={{ color: '#C2410C' }}
                >
                  Again
                </button>
                <button
                  onClick={handleKnow}
                  className="btn-primary flex-1 h-12 rounded-2xl text-[15px] font-bold whitespace-nowrap active:scale-[0.98] transition-transform"
                >
                  Got it
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsFlipped(true)}
                className="flex-1 h-12 rounded-2xl text-[15px] font-bold text-white whitespace-nowrap active:scale-[0.98] transition-transform"
                style={{ backgroundColor: '#0E1726', boxShadow: '0 6px 16px -6px rgba(14,23,38,0.5)' }}
              >
                Show answer
              </button>
            )}

            <button
              onClick={handleNext}
              disabled={currentCardIndex === topics.length - 1}
              aria-label="Next card"
              className="btn-secondary shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl disabled:opacity-35 active:scale-95 transition-transform"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </footer>
        )}

        {termSheet && (
          <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => setTermSheet(null)}>
            <div className="absolute inset-0 bg-slate-900/40" />
            <div
              className="relative w-full max-w-lg bg-white rounded-t-[28px] px-5 pt-3 slide-up"
              style={{ paddingBottom: 'max(20px, var(--sp-safe-bottom, env(safe-area-inset-bottom)))' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-4" />
              <p className="eyebrow">Cards covering</p>
              <p className="text-[19px] font-extrabold text-ink tracking-tight mt-1 mb-4">{termSheet.term}</p>
              <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto">
                {termSheet.targets.map((target) => (
                  <button
                    key={`${target.category.id}-${target.index}`}
                    onClick={() => jumpToTopic(target)}
                    className="surface rounded-2xl px-4 py-3 flex items-center gap-3 text-left active:scale-[0.98] transition-transform"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-[14.5px] font-bold text-ink leading-snug">{target.category.topics[target.index].title}</p>
                      <p className="text-[12px] text-slate-400 font-medium mt-0.5 truncate">{target.category.title}</p>
                    </div>
                    <ChevronRight size={16} className="text-slate-300 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Category Detail View (List mode)
  if (selectedCategory) {
    const catIndex = Math.max(0, content.categories.findIndex((c) => c.id === selectedCategory.id));
    const catStyle = CATEGORY_STYLE[selectedCategory.id] ?? { icon: iconMap[selectedCategory.icon] || BookOpen, gradient: gradientFor(catIndex) };
    const totalTopics = selectedCategory.topics.length;
    const completedCount = selectedCategory.topics.filter((t) => completedTopics.has(t.id)).length;
    const progress = totalTopics > 0 ? (completedCount / totalTopics) * 100 : 0;
    const openCard = (index: number) => {
      setCurrentCardIndex(index);
      setIsFlipped(false);
      setViewMode('flashcards');
    };

    return (
      <AppLayout>
        <div className="min-h-screen overflow-x-hidden pb-24" style={{ backgroundColor: '#F4F5F7' }}>
          <header className="px-5 pt-14 pb-5 max-w-3xl mx-auto">
            <button
              onClick={() => setSelectedCategory(null)}
              aria-label="Back to categories"
              className="w-10 h-10 rounded-full bg-white surface flex items-center justify-center active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-[18px] h-[18px] text-ink" />
            </button>
            <div className="flex items-center gap-3.5 mt-5">
              <GradientIcon icon={catStyle.icon} gradient={catStyle.gradient} size={48} />
              <div className="min-w-0">
                <p className="eyebrow">Study guide</p>
                <h1 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink leading-tight">{selectedCategory.title}</h1>
              </div>
            </div>
            <div className="flex items-center gap-3 mt-5">
              <div className="flex-1 h-2 rounded-full bg-white overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: '#2ea873' }} />
              </div>
              <span className="text-[13px] font-semibold text-slate-500 shrink-0">{completedCount} of {totalTopics} done</span>
            </div>
            <button
              onClick={() => openCard(0)}
              className="btn-primary w-full h-12 rounded-2xl mt-5 flex items-center justify-center gap-2 text-[15px] font-bold active:scale-[0.98] transition-transform"
            >
              <RotateCw className="w-[17px] h-[17px]" /> Study with flashcards
            </button>
          </header>

          <main className="px-5 max-w-3xl mx-auto flex flex-col gap-3">
            {selectedCategory.topics.map((topic, index) => {
              const isCompleted = completedTopics.has(topic.id);
              const preview = topic.frontClue || topic.quickSummary || (topic.content ? topic.content.split('\n\n')[0] : '');
              return (
                <div key={topic.id} className="surface rounded-[22px] p-4 flex items-start gap-3">
                  <button onClick={() => openCard(index)} className="flex-1 min-w-0 text-left active:opacity-70 transition-opacity">
                    {topic.pieceNumber && <p className="eyebrow" style={{ color: '#2ea873' }}>{topic.pieceNumber}</p>}
                    <p className="text-[16px] font-bold text-ink leading-snug mt-0.5">{topic.title}</p>
                    {preview && <p className="text-[13.5px] text-slate-500 leading-relaxed mt-1 line-clamp-2">{preview}</p>}
                    {topic.keyTerms.length > 0 && (
                      <p className="text-[12px] text-slate-400 font-medium mt-2">{topic.keyTerms.length} key terms</p>
                    )}
                  </button>
                  <button
                    onClick={() => toggleTopicComplete(topic.id)}
                    aria-label={isCompleted ? 'Mark as not done' : 'Mark as done'}
                    className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-colors ${isCompleted ? '' : 'border-2 border-slate-200 bg-white'}`}
                    style={isCompleted ? { backgroundColor: '#2ea873' } : undefined}
                  >
                    <Check className={`w-4 h-4 ${isCompleted ? 'text-white' : 'text-slate-300'}`} strokeWidth={3} />
                  </button>
                </div>
              );
            })}
          </main>
        </div>
      </AppLayout>
    );
  }

  // Categories Overview
  const totalTopicCount = content.categories.reduce((acc, cat) => acc + cat.topics.length, 0);
  const masteredCount = content.categories.reduce(
    (acc, cat) => acc + cat.topics.filter((t) => completedTopics.has(t.id)).length,
    0,
  );
  const overallPct = totalTopicCount > 0 ? Math.round((masteredCount / totalTopicCount) * 100) : 0;
  const ringCircumference = 2 * Math.PI * 26;

  return (
    <AppLayout>
      <div className="min-h-screen" style={{ backgroundColor: '#F4F5F7' }}>
        <header className="px-5 pt-14 pb-5">
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-ink leading-tight">Study Guide</h1>
          <p className="text-slate-500 text-[15px] mt-1">
            Flashcards for every {currentModality?.shortName ?? 'registry'} topic
          </p>
        </header>

        <main className="px-5 pb-24">
          {content.categories.length > 0 && (
            <div className="mb-7">
              <GuideSearch
                categories={content.categories as GuideCategory[]}
                terms={keyTerms}
                questions={searchQuestions}
                query={searchQuery}
                onQueryChange={setSearchQuery}
                onOpen={(ref) => {
                  setReturnStack([]);
                  setKnownTopics(new Set());
                  setUnknownTopics(new Set());
                  setSelectedCategory(ref.category as Category);
                  setCurrentCardIndex(ref.index);
                  setIsFlipped(false);
                  setTermSheet(null);
                }}
              />
            </div>
          )}
          {!searching && (<>
          {/* Deck summary */}
          <div className="surface rounded-[24px] p-5 mb-7 flex items-center gap-5">
            <div className="relative w-[64px] h-[64px] shrink-0">
              <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                <circle cx="32" cy="32" r="26" fill="none" stroke="#EEF0F3" strokeWidth="7" />
                <circle
                  cx="32" cy="32" r="26" fill="none" stroke="url(#guideRing)" strokeWidth="7" strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - overallPct / 100)}
                  style={{ transition: 'stroke-dashoffset 0.6s ease' }}
                />
                <defs>
                  <linearGradient id="guideRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#059669" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[14px] font-extrabold text-ink">{overallPct}%</span>
            </div>
            <div className="min-w-0">
              <p className="text-[16px] font-bold text-ink leading-tight">
                {masteredCount} of {totalTopicCount} topics mastered
              </p>
              <p className="text-[13px] text-slate-500 mt-1 leading-snug">
                {masteredCount === 0 ? 'Pick a chapter below to start your first deck.' : 'Keep going — one chapter at a time.'}
              </p>
            </div>
          </div>

          <p className="eyebrow mb-3">Chapters</p>
          {content.categories.length === 0 && (
            <div className="surface rounded-[22px] p-6 text-center">
              <p className="text-[15px] font-bold text-ink">Flashcards coming soon</p>
              <p className="text-[13px] text-slate-500 mt-1">There is no flashcard deck for this section yet.</p>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {content.categories.map((category, idx) => {
              const style = CATEGORY_STYLE[category.id] ?? { icon: iconMap[category.icon] || BookOpen, gradient: gradientFor(idx) };
              const totalTopics = category.topics.length;
              const completedCount = category.topics.filter((t) => completedTopics.has(t.id)).length;
              const pct = totalTopics > 0 ? (completedCount / totalTopics) * 100 : 0;
              const done = completedCount === totalTopics && totalTopics > 0;

              return (
                <button
                  key={category.id}
                  onClick={() => setSelectedCategory(category)}
                  className="surface rounded-[22px] p-4 text-left active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center gap-4">
                    <GradientIcon icon={style.icon} gradient={style.gradient} size={46} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">
                        Chapter {String(idx + 1).padStart(2, '0')}
                      </p>
                      <p className="text-[15px] font-bold text-ink leading-tight mt-0.5">{category.title}</p>
                    </div>
                    {done
                      ? <CheckCircle2 size={18} style={{ color: '#2ea873' }} className="shrink-0" />
                      : <ChevronRight size={18} className="text-slate-300 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-3 mt-3.5">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, background: gradientCss(style.gradient) }}
                      />
                    </div>
                    <span className="text-[11.5px] font-semibold text-slate-400 shrink-0">
                      {completedCount}/{totalTopics} {totalTopics === 1 ? 'topic' : 'topics'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          </>)}
        </main>
      </div>
    </AppLayout>
  );
}

// End-of-deck summary, so finishing the last card clearly does something
function DeckComplete({
  known,
  again,
  total,
  onReviewAgain,
  onRestart,
  onBack,
}: {
  known: number;
  again: number;
  total: number;
  onReviewAgain: () => void;
  onRestart: () => void;
  onBack: () => void;
}) {
  useEffect(() => {
    if (again > 0 || known === 0) return;
    let cancelled = false;
    (async () => {
      const confetti = (await import('canvas-confetti')).default;
      if (cancelled) return;
      confetti({ particleCount: 80, spread: 80, startVelocity: 38, origin: { x: 0.5, y: 0.35 }, colors: ['#3abc83', '#4fd49a', '#2ea873', '#f59e0b', '#ffffff'], disableForReducedMotion: true });
    })();
    return () => { cancelled = true; };
  }, [again, known]);

  return (
    <div className="surface rounded-[28px] px-6 pt-8 pb-6 text-center card-rise">
      <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center" style={{ backgroundColor: '#e8f8f2' }}>
        <CheckCircle2 size={28} style={{ color: '#2ea873' }} />
      </div>
      <h2 className="text-[24px] font-extrabold text-ink mt-4 tracking-[-0.02em]">Deck complete</h2>
      <p className="text-[14.5px] text-slate-500 mt-1">
        {again === 0 ? `You got all ${total} cards.` : `You went through all ${total} cards.`}
      </p>
      <div className="grid grid-cols-2 gap-3 mt-5">
        <div className="rounded-2xl p-4" style={{ backgroundColor: '#e8f8f2' }}>
          <p className="text-[26px] font-extrabold" style={{ color: '#2ea873' }}>{known}</p>
          <p className="text-[12px] font-semibold text-slate-500">Got it</p>
        </div>
        <div className="rounded-2xl p-4" style={{ backgroundColor: '#FEF3E2' }}>
          <p className="text-[26px] font-extrabold" style={{ color: '#E08E0B' }}>{again}</p>
          <p className="text-[12px] font-semibold text-slate-500">To review</p>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 mt-6">
        {again > 0 && (
          <button onClick={onReviewAgain} className="btn-primary h-12 rounded-2xl text-[15px] font-bold active:scale-[0.98] transition-transform">
            Review the {again} “Again” {again === 1 ? 'card' : 'cards'}
          </button>
        )}
        <button onClick={onRestart} className={cn('h-12 rounded-2xl text-[15px] font-bold active:scale-[0.98] transition-transform', again > 0 ? 'btn-secondary' : 'btn-primary')}>
          Restart deck
        </button>
        <button onClick={onBack} className="h-11 rounded-2xl text-[14px] font-semibold text-slate-500">
          Back to topics
        </button>
      </div>
    </div>
  );
}
