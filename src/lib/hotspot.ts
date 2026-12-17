// "Tap the spot" (hotspot) questions: the answer is a point on the image instead of a letter.
// Targets are ellipses in image fractions (0..1 across the width and height of the picture).

export type HotspotTarget = { x: number; y: number; rx: number; ry: number; label?: string };

export interface AnswerableQuestion {
  type?: 'hotspot' | 'choice';
  correctAnswer: string | null;
  targets?: HotspotTarget[];
}

export function isHotspot(q: AnswerableQuestion | undefined | null): boolean {
  return !!q && q.type === 'hotspot';
}

/** A tap is saved as "x,y" (fractions of the image). */
export function encodeTap(x: number, y: number): string {
  return `${x.toFixed(4)},${y.toFixed(4)}`;
}

export function decodeTap(answer: string | undefined | null): { x: number; y: number } | null {
  if (!answer) return null;
  const [x, y] = answer.split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

export function tapHitsTarget(answer: string | undefined | null, targets: HotspotTarget[] = []): boolean {
  const p = decodeTap(answer);
  if (!p) return false;
  return targets.some((t) => ((p.x - t.x) / t.rx) ** 2 + ((p.y - t.y) / t.ry) ** 2 <= 1);
}

/** The one place that decides whether an answer is right, for every question type. */
export function isAnswerCorrect(q: AnswerableQuestion | undefined | null, answer: string | undefined | null): boolean {
  if (!q || answer == null || answer === '') return false;
  if (isHotspot(q)) return tapHitsTarget(answer, q.targets);
  return answer === q.correctAnswer;
}
