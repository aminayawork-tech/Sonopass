'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Search, X, ChevronRight, ChevronDown, Link2, BookA, ListChecks, Check } from 'lucide-react';

// Search for the Study Guide: finds the flashcards that cover a term across every chapter, and shows a
// term map (the term → the cards about it → the cards those connect to, plus related terms to explore).

export type GuideTopic = {
  id: string;
  title: string;
  frontClue?: string;
  corePiece?: string;
  whyLock?: string;
  registryApplication?: string;
  content?: string;
  quickSummary?: string;
  checkpoint?: { pearl?: string; reflection?: string } | string;
  connectionEdges?: ({ piece?: string; title: string; link: string } | string)[];
  keyTerms: string[];
};
export type GuideCategory = { id: string; title: string; topics: GuideTopic[] };
export type GuideRef = { category: GuideCategory; index: number };
// Key terms from the registry's questions (public/glossary/<registry>/key-terms.json)
export type KeyTerm = { term: string; aliases?: string[]; definition: string; category?: string; questionIds?: string[] };
// A practice question (mock exams and study mode share the same bank)
export type SearchQuestion = {
  id: string;
  source: string;
  question: string;
  options: { letter: string; text: string }[];
  correctAnswer: string;
  explanation?: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (q: string) => norm(q).split(' ').filter((w) => w.length > 0);
// Every word of the query appears in the text (so "carotid artery" finds "internal carotid artery")
const hasAll = (text: string | undefined, ws: string[]) => {
  if (!text) return false;
  const t = ` ${norm(text)} `;
  return ws.every((w) => t.includes(` ${w}`));
};

function bodyText(t: GuideTopic): string[] {
  const cp = typeof t.checkpoint === 'string' ? [t.checkpoint] : [t.checkpoint?.pearl ?? '', t.checkpoint?.reflection ?? ''];
  return [t.frontClue, t.corePiece, t.whyLock, t.registryApplication, t.content, t.quickSummary, ...cp].filter(Boolean) as string[];
}

type Hit = { ref: GuideRef; score: number; terms: string[]; snippet: string | null };

// A short piece of text around the first match, for the result list
function snippetFor(t: GuideTopic, ws: string[]): string | null {
  for (const text of bodyText(t)) {
    const lower = text.toLowerCase();
    const first = ws.map((w) => lower.indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
    if (first === undefined) continue;
    if (!hasAll(text, ws)) continue;
    const start = Math.max(0, first - 50);
    const end = Math.min(text.length, first + 90);
    return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
  }
  return null;
}

function Highlight({ text, ws }: { text: string; ws: string[] }) {
  if (ws.length === 0) return <>{text}</>;
  const re = new RegExp(`(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  // split with a capturing group: odd positions are the matches
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1
          ? <mark key={i} className="bg-yellow-100 text-ink rounded px-0.5">{p}</mark>
          : <span key={i}>{p}</span>,
      )}
    </>
  );
}

function findByTitle(categories: GuideCategory[], title: string): GuideRef | null {
  const want = norm(title);
  for (const category of categories) {
    const index = category.topics.findIndex((t) => norm(t.title) === want);
    if (index >= 0) return { category, index };
  }
  for (const category of categories) {
    const index = category.topics.findIndex((t) => norm(t.title).includes(want) || want.includes(norm(t.title)));
    if (index >= 0) return { category, index };
  }
  return null;
}

export function connectionTargets(categories: GuideCategory[], topic: GuideTopic) {
  return (topic.connectionEdges ?? [])
    .map((edge) => {
      const title = typeof edge === 'string' ? edge.split(':')[0] : edge.title;
      const link = typeof edge === 'string' ? edge.slice(title.length + 1).trim() : edge.link;
      return { title, link, ref: findByTitle(categories, title) };
    });
}

export default function GuideSearch({
  categories,
  terms = [],
  questions = [],
  query,
  onQueryChange,
  onOpen,
}: {
  categories: GuideCategory[];
  terms?: KeyTerm[];
  questions?: SearchQuestion[];
  query: string;
  onQueryChange: (q: string) => void;
  onOpen: (ref: GuideRef) => void;
}) {
  const ws = useMemo(() => words(query), [query]);
  const active = norm(query).length >= 2;

  const hits = useMemo<Hit[]>(() => {
    if (!active) return [];
    const out: Hit[] = [];
    for (const category of categories) {
      category.topics.forEach((topic, index) => {
        const terms = topic.keyTerms.filter((k) => hasAll(k, ws));
        let score = 0;
        if (hasAll(topic.title, ws)) score += 100;
        if (terms.length) score += 60 + terms.length * 5;
        const snippet = snippetFor(topic, ws);
        if (snippet) score += 20;
        if (score > 0) out.push({ ref: { category, index }, score, terms, snippet });
      });
    }
    return out.sort((a, b) => b.score - a.score);
  }, [categories, ws, active]);

  // The map: cards that are really about the term (title or key term), up to 5
  const core = hits.filter((h) => h.score >= 60).slice(0, 5);
  const coreIds = new Set(core.map((h) => h.ref.category.topics[h.ref.index].id));
  // Related terms: other key terms on those cards, most shared first
  const related = useMemo(() => {
    const counts = new Map<string, number>();
    for (const h of core) {
      for (const k of h.ref.category.topics[h.ref.index].keyTerms) {
        if (hasAll(k, ws)) continue;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k]) => k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hits]);
  const matchedTerms = Array.from(new Set(core.flatMap((h) => h.terms))).slice(0, 6);

  // Definitions: key terms whose name or alias matches (exact names first)
  const definitions = useMemo(() => {
    if (!active) return [];
    const q = norm(query);
    const scored = terms
      .map((t) => {
        const names = [t.term, ...(t.aliases ?? [])];
        const exact = names.some((n) => norm(n) === q || norm(n.replace(/\s*\(.*\)\s*$/, '')) === q);
        const starts = names.some((n) => norm(n).startsWith(q));
        const hit = names.some((n) => hasAll(n, ws));
        return { t, score: exact ? 3 : starts ? 2 : hit ? 1 : 0 };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.t.term.length - b.t.term.length);
    return scored.slice(0, 4).map((x) => x.t);
  }, [terms, query, ws, active]);

  // Practice questions that use the word (question, answers or explanation)
  const questionHits = useMemo(() => {
    if (!active) return [];
    return questions
      .map((q) => {
        const inStem = hasAll(q.question, ws);
        const inAnswers = q.options.some((o) => hasAll(o.text, ws));
        const inExplanation = hasAll(q.explanation, ws);
        const score = (inStem ? 3 : 0) + (inAnswers ? 2 : 0) + (inExplanation ? 1 : 0);
        return { q, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.q);
  }, [questions, ws, active]);
  const nothing = hits.length === 0 && definitions.length === 0 && questionHits.length === 0;

  return (
    <div>
      <label className="relative block">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search a term, e.g. syncope or carotid"
          aria-label="Search the study guide"
          className="w-full h-12 pl-11 pr-11 rounded-2xl bg-white surface text-[15px] text-ink placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#2ea873]/40"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center"
          >
            <X size={14} className="text-slate-500" />
          </button>
        )}
      </label>

      {active && (
        <div className="mt-5">
          {definitions.length > 0 && (
            <>
              <p className="eyebrow mb-3">Definition</p>
              <div className="flex flex-col gap-2.5 mb-7">
                {definitions.map((t) => (
                  <div key={t.term} className="surface rounded-[22px] p-4">
                    <div className="flex items-start gap-3">
                      <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: '#FEF9C3' }}>
                        <BookA size={17} className="text-yellow-700" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[16px] font-extrabold text-ink leading-tight"><Highlight text={t.term} ws={ws} /></p>
                          {t.category && <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500">{t.category}</span>}
                        </div>
                        <p className="text-[14px] text-slate-600 leading-relaxed mt-1.5">{t.definition}</p>
                        {t.aliases && t.aliases.length > 0 && (
                          <p className="text-[12px] text-slate-400 mt-1.5">Also: {t.aliases.join(', ')}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {nothing ? (
            <div className="surface rounded-[22px] p-6 text-center">
              <p className="text-[15px] font-bold text-ink">Nothing mentions “{query.trim()}”</p>
              <p className="text-[13px] text-slate-500 mt-1">Try a shorter word, or check the spelling.</p>
            </div>
          ) : (
            <>
              {core.length > 0 && (
                <>
                  <p className="eyebrow mb-3">Term map</p>
                  <div className="surface rounded-[24px] p-4 mb-7">
                    {/* Center: the term */}
                    <div className="flex justify-center">
                      <div className="px-4 py-2.5 rounded-2xl text-white text-[15px] font-extrabold text-center" style={{ background: 'linear-gradient(135deg, #0E1726 0%, #1B2A44 100%)' }}>
                        {query.trim()}
                        {matchedTerms.length > 0 && (
                          <p className="text-[11.5px] font-semibold text-slate-400 mt-0.5 leading-snug">{matchedTerms.join(' · ')}</p>
                        )}
                      </div>
                    </div>
                    {/* Branches: cards about it, and what each connects to */}
                    <div className="mt-1 ml-5 border-l-2 border-slate-200 pl-0">
                      {core.map((h) => {
                        const topic = h.ref.category.topics[h.ref.index];
                        const links = connectionTargets(categories, topic).filter((l) => l.ref && !coreIds.has(l.ref.category.topics[l.ref.index].id)).slice(0, 3);
                        return (
                          <div key={topic.id} className="relative pt-4">
                            <span className="absolute left-0 top-[34px] w-4 border-t-2 border-slate-200" />
                            <div className="pl-5">
                              <MapNode onClick={() => onOpen(h.ref)} tone="green">
                                <span className="block text-[14px] font-bold leading-snug"><Highlight text={topic.title} ws={ws} /></span>
                                <span className="block text-[11.5px] font-semibold opacity-70 mt-0.5">{h.ref.category.title}</span>
                              </MapNode>
                              {links.length > 0 && (
                                <div className="ml-4 mt-1 border-l-2 border-dashed border-violet-200">
                                  {links.map((l) => (
                                    <div key={l.title} className="relative pt-2">
                                      <span className="absolute left-0 top-[22px] w-3 border-t-2 border-dashed border-violet-200" />
                                      <div className="pl-4">
                                        <MapNode onClick={() => l.ref && onOpen(l.ref)} tone="violet">
                                          <span className="flex items-center gap-1.5 text-[13px] font-bold leading-snug"><Link2 size={12} className="shrink-0" />{l.title}</span>
                                          {l.link && <span className="block text-[11.5px] font-medium opacity-75 mt-0.5 leading-snug">{l.link}</span>}
                                        </MapNode>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {related.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <p className="text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase mb-2">Related terms · tap to explore</p>
                        <div className="flex flex-wrap gap-1.5">
                          {related.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => onQueryChange(k)}
                              className="px-3 py-1.5 rounded-full text-[13px] font-semibold bg-slate-100 text-slate-600 active:scale-95 transition-transform"
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {hits.length > 0 && (<>
              <p className="eyebrow mb-3">{hits.length} {hits.length === 1 ? 'card' : 'cards'} mention it</p>
              <div className="flex flex-col gap-2.5">
                {hits.slice(0, 30).map((h) => {
                  const topic = h.ref.category.topics[h.ref.index];
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => onOpen(h.ref)}
                      className="surface rounded-[20px] p-4 text-left active:scale-[0.98] transition-transform"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">{h.ref.category.title}</p>
                          <p className="text-[15px] font-bold text-ink leading-tight mt-0.5"><Highlight text={topic.title} ws={ws} /></p>
                          {h.terms.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {h.terms.slice(0, 4).map((k) => (
                                <span key={k} className="px-2 py-0.5 rounded-full text-[11.5px] font-semibold" style={{ backgroundColor: '#e8f8f2', color: '#1f8a5c' }}>{k}</span>
                              ))}
                            </div>
                          )}
                          {h.snippet && (
                            <p className="text-[13px] text-slate-500 leading-relaxed mt-2"><Highlight text={h.snippet} ws={ws} /></p>
                          )}
                        </div>
                        <ChevronRight size={18} className="text-slate-300 shrink-0 mt-1" />
                      </div>
                    </button>
                  );
                })}
              </div>
              </>)}

              {questionHits.length > 0 && (
                <>
                  <p className="eyebrow mt-7 mb-3">{questionHits.length} practice {questionHits.length === 1 ? 'question uses' : 'questions use'} it</p>
                  <QuestionList questions={questionHits} ws={ws} />
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function QuestionList({ questions, ws }: { questions: SearchQuestion[]; ws: string[] }) {
  const [shown, setShown] = useState(8);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2.5">
      {questions.slice(0, shown).map((q) => {
        const isOpen = open === q.id;
        return (
          <div key={q.id} className="surface rounded-[20px] overflow-hidden">
            <button type="button" onClick={() => setOpen(isOpen ? null : q.id)} className="w-full text-left p-4 flex items-start gap-3">
              <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-indigo-50">
                <ListChecks size={15} className="text-indigo-600" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">{q.source}</span>
                <span className={`block text-[14px] font-semibold text-ink leading-snug mt-0.5 ${isOpen ? '' : 'line-clamp-3'}`}><Highlight text={q.question} ws={ws} /></span>
              </span>
              <ChevronDown size={18} className={`text-slate-300 shrink-0 mt-1 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="px-4 pb-4 -mt-1">
                <div className="flex flex-col gap-1.5">
                  {q.options.map((o) => {
                    const right = o.letter === q.correctAnswer;
                    return (
                      <div key={o.letter} className={`rounded-xl px-3 py-2 text-[13.5px] leading-snug flex gap-2 ${right ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'bg-slate-50 text-slate-600'}`}>
                        <span className="font-bold shrink-0">{o.letter}</span>
                        <span className="flex-1"><Highlight text={o.text} ws={ws} /></span>
                        {right && <Check size={15} className="text-emerald-600 shrink-0 mt-0.5" />}
                      </div>
                    );
                  })}
                </div>
                {q.explanation && (
                  <div className="mt-3 rounded-xl bg-blue-50/60 px-3 py-2.5">
                    <p className="text-[11px] font-bold tracking-[0.1em] text-blue-700 uppercase mb-1">Explanation</p>
                    <p className="text-[13.5px] text-slate-700 leading-relaxed"><Highlight text={q.explanation} ws={ws} /></p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      {questions.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + 8)} className="btn-secondary h-11 rounded-2xl text-[14px] font-bold">
          Show more questions
        </button>
      )}
    </div>
  );
}

function MapNode({ children, onClick, tone }: { children: ReactNode; onClick: () => void; tone: 'green' | 'violet' }) {
  const style = tone === 'green'
    ? { backgroundColor: '#e8f8f2', color: '#14724b' }
    : { backgroundColor: '#f3effe', color: '#5b3fc4' };
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left rounded-2xl px-3.5 py-2.5 flex items-center gap-2 active:scale-[0.98] transition-transform"
      style={style}
    >
      <span className="flex-1 min-w-0">{children}</span>
      <ChevronRight size={15} className="shrink-0 opacity-60" />
    </button>
  );
}
