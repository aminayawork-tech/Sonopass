// Mini lessons: short courses per registry (public/lessons/<registry>.json, built by
// scripts/build-lessons.py from the study guide and the question bank). Each lesson is a few
// reading cards, a pearl, and a 3-question check. Completion is kept in the stats object so it
// syncs with the account.
import { getStats, saveStats, type UserStats } from './userStats';
import { localDay } from './review';

export interface LessonCard {
  kind: 'learn' | 'exam' | 'traps';
  text: string;
}

export interface Lesson {
  id: string;
  title: string;
  hook: string;
  minutes: number;
  cards: LessonCard[];
  pearl: string;
  think: string;
  keyTerms: string[];
  quiz: string[];
}

export interface LessonModule {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  lessons: Lesson[];
}

export interface Course {
  registry: string;
  modules: LessonModule[];
}

export interface LessonResult {
  done: string; // local YYYY-MM-DD
  score: number;
  total: number;
}

const cache = new Map<string, Promise<Course>>();

export function loadCourse(registry: string): Promise<Course> {
  let p = cache.get(registry);
  if (!p) {
    p = fetch(`/lessons/${registry}.json`).then((r) => {
      if (!r.ok) throw new Error(`No course for ${registry}`);
      return r.json() as Promise<Course>;
    });
    p.catch(() => cache.delete(registry));
    cache.set(registry, p);
  }
  return p;
}

// Free members get the first lesson of every module; Pro gets them all
export function isFreeLesson(course: Course, lessonId: string): boolean {
  return course.modules.some((m) => m.lessons[0]?.id === lessonId);
}

export function findLesson(course: Course, lessonId: string): { module: LessonModule; moduleIndex: number; lesson: Lesson; index: number } | null {
  for (let mi = 0; mi < course.modules.length; mi++) {
    const m = course.modules[mi];
    const i = m.lessons.findIndex((l) => l.id === lessonId);
    if (i >= 0) return { module: m, moduleIndex: mi, lesson: m.lessons[i], index: i };
  }
  return null;
}

export function allLessons(course: Course): Lesson[] {
  return course.modules.flatMap((m) => m.lessons);
}

export function lessonResults(stats: UserStats | null, registry: string): Record<string, LessonResult> {
  return stats?.lessons?.[registry] ?? {};
}

// The next lesson to do: the first not yet done (free members: the first free one not done)
export function nextLesson(course: Course, stats: UserStats | null, isPro: boolean): Lesson | null {
  const done = lessonResults(stats, course.registry);
  return allLessons(course).find((l) => !done[l.id] && (isPro || isFreeLesson(course, l.id))) ?? null;
}

export function lessonAfter(course: Course, lessonId: string): Lesson | null {
  const list = allLessons(course);
  const i = list.findIndex((l) => l.id === lessonId);
  return i >= 0 ? list[i + 1] ?? null : null;
}

export function completeLesson(registry: string, lessonId: string, score: number, total: number): UserStats {
  const stats = getStats();
  stats.lessons ??= {};
  const reg = (stats.lessons[registry] ??= {});
  const prev = reg[lessonId];
  reg[lessonId] = { done: prev?.done ?? localDay(), score: Math.max(score, prev?.score ?? 0), total };
  saveStats(stats);
  return stats;
}

export function mergeLessons(
  a?: Record<string, Record<string, LessonResult>>,
  b?: Record<string, Record<string, LessonResult>>
): Record<string, Record<string, LessonResult>> {
  const out: Record<string, Record<string, LessonResult>> = {};
  for (const src of [a ?? {}, b ?? {}]) {
    for (const [reg, results] of Object.entries(src)) {
      const dst = (out[reg] ??= {});
      for (const [id, r] of Object.entries(results)) {
        const prev = dst[id];
        dst[id] = prev ? { done: prev.done < r.done ? prev.done : r.done, score: Math.max(prev.score, r.score), total: r.total } : r;
      }
    }
  }
  return out;
}
