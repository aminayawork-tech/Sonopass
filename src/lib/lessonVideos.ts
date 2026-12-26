// Narrated video lessons (marketing/video-lessons). The MP4s live in public/lesson-videos and are
// served from the website; scripts/prune-mobile-out.js drops them from the store apps so the
// download stays small, and the apps stream them from WEB_ORIGIN. Posters ship in the app.
import { WEB_ORIGIN, isNativeApp } from './platform';

// Lesson id → length in seconds
const VIDEOS: Record<string, number> = {
  'vasc-carotid-anatomy': 160,
  'vasc-carotid-protocol': 132,
  'vasc-carotid-stenosis': 142,
  'vasc-carotid-plaque': 137,
  'vasc-vertebral-steal': 135,
  'vasc-tcd': 155,
  'vasc-energy-resistance': 104,
  'vasc-flow-patterns': 100,
  'vasc-waveform-phasicity': 100,
  'vasc-tardus-parvus': 94,
  'vasc-resistance-beds': 124,
  'vasc-stenosis-flow': 111,
  'vasc-arch-ue-arteries': 115,
  'vasc-abd-aorta-branches': 109,
  'vasc-le-arteries': 112,
};

// Free members can watch the videos in these modules; every other video is Pro
const FREE_VIDEO_MODULES = new Set(['vasc-cerebro']);

export function videoIsFree(moduleId: string): boolean {
  return FREE_VIDEO_MODULES.has(moduleId);
}

export interface LessonVideo {
  src: string;
  poster: string;
  seconds: number;
}

export function hasVideo(lessonId: string): boolean {
  return lessonId in VIDEOS;
}

export function lessonVideo(lessonId: string): LessonVideo | null {
  const seconds = VIDEOS[lessonId];
  if (!seconds) return null;
  const origin = isNativeApp() ? WEB_ORIGIN : '';
  return {
    src: `${origin}/lesson-videos/${lessonId}.mp4`,
    poster: `/lesson-videos/${lessonId}.jpg`,
    seconds,
  };
}

export function formatLength(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
