// Missed-question memory. Questions the student gets wrong (or answers with a hint) come back on a
// schedule: 1 day, 3 days, 7 days, 21 days, then they're cleared. A wrong answer sends a question
// back to the first step. Kept inside the stats object so it syncs with the account like everything else.
import type { UserStats } from './userStats';

export const REVIEW_STEPS_DAYS = [1, 3, 7, 21];

export interface ReviewItem {
  due: string;  // local YYYY-MM-DD
  step: number; // index into REVIEW_STEPS_DAYS
}

export type ReviewQueue = Record<string, ReviewItem>; // question id -> item

export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(days: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return localDay(d);
}

export function queueFor(stats: UserStats, modality: string): ReviewQueue {
  stats.review ??= {};
  return (stats.review[modality] ??= {});
}

function seenFor(stats: UserStats, modality: string): string[] {
  stats.seen ??= {};
  return (stats.seen[modality] ??= []);
}

// Updates the queue and the seen list for one answer. Mutates `stats` (the caller saves it).
export function applyReviewResult(stats: UserStats, modality: string, questionId: string, correct: boolean, hinted = false) {
  const seen = seenFor(stats, modality);
  if (!seen.includes(questionId)) seen.push(questionId);

  const queue = queueFor(stats, modality);
  const item = queue[questionId];
  if (!correct || (hinted && !item)) {
    // Missed, or only got it with help: see it again tomorrow
    queue[questionId] = { due: addDays(REVIEW_STEPS_DAYS[0]), step: 0 };
    return;
  }
  if (!item) return;
  // Only an answer on or after the due day moves it along, so answering early doesn't skip steps
  if (item.due > localDay()) return;
  const next = item.step + 1;
  if (next >= REVIEW_STEPS_DAYS.length) delete queue[questionId];
  else queue[questionId] = { due: addDays(REVIEW_STEPS_DAYS[next]), step: next };
}

export function dueIds(stats: UserStats | null, modality: string, today = localDay()): string[] {
  const queue = stats?.review?.[modality];
  if (!queue) return [];
  return Object.entries(queue)
    .filter(([, v]) => v.due <= today)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : 0))
    .map(([id]) => id);
}

export function seenIds(stats: UserStats | null, modality: string): Set<string> {
  return new Set(stats?.seen?.[modality] ?? []);
}

// Weakest category with enough answers to mean something
export function weakestCategory(stats: UserStats | null, modality: string, minAnswered = 5): { name: string; pct: number } | null {
  const cats = stats?.modalities?.[modality]?.categoryStats ?? {};
  let best: { name: string; pct: number } | null = null;
  for (const [name, c] of Object.entries(cats)) {
    if (c.answered < minAnswered) continue;
    const pct = Math.round((c.correct / c.answered) * 100);
    if (!best || pct < best.pct) best = { name, pct };
  }
  return best && best.pct < 85 ? best : null;
}

// The topic to lean on: the weakest with 5+ answers, or early on (e.g. right after the starter
// check) any topic with a miss
export function focusCategory(stats: UserStats | null, modality: string): { name: string; pct: number } | null {
  return weakestCategory(stats, modality) ?? weakestCategory(stats, modality, 1);
}

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// Smart Quick 10: up to 4 due reviews, 3 from the weakest topic, the rest new (unseen first)
export function pickSmartTen<Q extends { id: string; category: string }>(all: Q[], stats: UserStats | null, modality: string, size = 10): Q[] {
  const byId = new Map(all.map((q) => [q.id, q]));
  const picked: Q[] = [];
  const used = new Set<string>();
  const take = (q: Q | undefined) => {
    if (q && !used.has(q.id) && picked.length < size) {
      picked.push(q);
      used.add(q.id);
    }
  };

  dueIds(stats, modality).slice(0, 4).forEach((id) => take(byId.get(id)));

  const weak = focusCategory(stats, modality);
  if (weak) {
    const seen = seenIds(stats, modality);
    const pool = all.filter((q) => q.category === weak.name && !used.has(q.id));
    const fresh = shuffle(pool.filter((q) => !seen.has(q.id)));
    const rest = shuffle(pool.filter((q) => seen.has(q.id)));
    [...fresh, ...rest].slice(0, 3).forEach(take);
  }

  const seen = seenIds(stats, modality);
  const remaining = all.filter((q) => !used.has(q.id));
  [...shuffle(remaining.filter((q) => !seen.has(q.id))), ...shuffle(remaining.filter((q) => seen.has(q.id)))].forEach(take);

  return shuffle(picked);
}

// Merge two devices' queues: keep the earlier due date for a question on both
export function mergeReview(a?: Record<string, ReviewQueue>, b?: Record<string, ReviewQueue>): Record<string, ReviewQueue> {
  const out: Record<string, ReviewQueue> = {};
  for (const src of [a ?? {}, b ?? {}]) {
    for (const [m, q] of Object.entries(src)) {
      const dst = (out[m] ??= {});
      for (const [id, item] of Object.entries(q)) {
        const prev = dst[id];
        if (!prev || item.due < prev.due) dst[id] = item;
      }
    }
  }
  return out;
}

export function mergeSeen(a?: Record<string, string[]>, b?: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const src of [a ?? {}, b ?? {}]) {
    for (const [m, ids] of Object.entries(src)) out[m] = Array.from(new Set([...(out[m] ?? []), ...ids]));
  }
  return out;
}
