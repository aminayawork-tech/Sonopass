// Mini lessons: short courses per registry (public/lessons/<registry>.json, built by
// scripts/build-lessons.py from the study guide and the question bank). Each lesson is a few
// reading cards, a pearl, and a 3-question check. Completion is kept in the stats object so it
// syncs with the account.
import { getStats, saveStats, type UserStats } from './userStats';
import { localDay } from './review';

// Course titles use a plain word where the short name is a two-letter exam code ("BR study path")
const COURSE_NAMES: Record<string, string> = {
  AB: 'Abdomen', AE: 'Adult Echo', BR: 'Breast', PS: 'Pediatric', FE: 'Fetal Echo',
};
export function courseName(shortName: string): string {
  return COURSE_NAMES[shortName] ?? shortName;
}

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
  step?: string; // what this module does in its part, e.g. "How blood flows" (study paths only)
  lessons: Lesson[];
}

// A stage of a registry's study path: a few modules, then a checkpoint quiz (scripts/build-lessons.py)
export interface CoursePart {
  id: string;
  title: string;
  why: string;
  modules: string[];
  quiz: string[]; // question pool; each try draws CHECKPOINT_SIZE
}

export interface Course {
  registry: string;
  modules: LessonModule[];
  parts?: CoursePart[];
}

export const CHECKPOINT_SIZE = 10;
export const CHECKPOINT_PASS = 0.8;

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

// The free lesson to start with: the first one (in path order) whose video is free too, otherwise
// simply the first free lesson
export function firstFreeLesson(course: Course, videoIsFree: (id: string) => boolean): Lesson | null {
  const ordered = course.parts ? course.parts.flatMap((p) => partLessons(course, p)) : allLessons(course);
  const free = ordered.filter((l) => isFreeLesson(course, l.id));
  return free.find((l) => videoIsFree(l.id)) ?? free[0] ?? null;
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

// Study path helpers. Checkpoint results are stored beside lesson results under their own key, so
// they sync with the account the same way and never count as lessons.
export function checkpointKey(partId: string): string {
  return `checkpoint:${partId}`;
}

export function partModules(course: Course, part: CoursePart): LessonModule[] {
  return part.modules.map((id) => course.modules.find((m) => m.id === id)).filter(Boolean) as LessonModule[];
}

export function partLessons(course: Course, part: CoursePart): Lesson[] {
  return partModules(course, part).flatMap((m) => m.lessons);
}

export function partOf(course: Course, lessonId: string): { part: CoursePart; index: number; lessonNumber: number; lessonCount: number } | null {
  const parts = course.parts ?? [];
  for (let i = 0; i < parts.length; i++) {
    const list = partLessons(course, parts[i]);
    const at = list.findIndex((l) => l.id === lessonId);
    if (at >= 0) return { part: parts[i], index: i, lessonNumber: at + 1, lessonCount: list.length };
  }
  return null;
}

export function checkpointPassed(r?: LessonResult): boolean {
  return !!r && r.total > 0 && r.score / r.total >= CHECKPOINT_PASS;
}

export type PathStep = { kind: 'lesson'; lesson: Lesson } | { kind: 'checkpoint'; part: CoursePart };

export function pathHref(step: PathStep): string {
  return step.kind === 'lesson'
    ? `/lessons/lesson?id=${encodeURIComponent(step.lesson.id)}`
    : `/lessons/checkpoint?part=${encodeURIComponent(step.part.id)}`;
}

// The next thing on the path: the first lesson not done, or a part's checkpoint once its lessons are.
// Checkpoints are Pro, like the lessons they cover. Courses without parts just walk the lessons.
export function nextStep(course: Course, stats: UserStats | null, isPro: boolean): PathStep | null {
  const done = lessonResults(stats, course.registry);
  for (const part of course.parts ?? []) {
    const lesson = partLessons(course, part).find((l) => !done[l.id] && (isPro || isFreeLesson(course, l.id)));
    if (lesson) return { kind: 'lesson', lesson };
    if (isPro && !done[checkpointKey(part.id)]) return { kind: 'checkpoint', part };
  }
  if (course.parts) return null;
  const lesson = nextLesson(course, stats, isPro);
  return lesson && { kind: 'lesson', lesson };
}

// What follows a lesson: the next lesson, or the checkpoint at the end of a part
export function stepAfter(course: Course, lessonId: string): PathStep | null {
  const at = partOf(course, lessonId);
  if (at && at.lessonNumber === at.lessonCount) return { kind: 'checkpoint', part: at.part };
  const lesson = lessonAfter(course, lessonId);
  return lesson && { kind: 'lesson', lesson };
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
