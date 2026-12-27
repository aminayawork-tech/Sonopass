// Narrated video lessons (marketing/video-lessons). The MP4s live in public/lesson-videos and are
// served from the website; scripts/prune-mobile-out.js drops them from the store apps so the
// download stays small, and the apps stream them from WEB_ORIGIN. Posters ship in the app.
import { WEB_ORIGIN, isNativeApp } from './platform';

// Lesson id → length in seconds, for the first set (16:9)
const VIDEOS: Record<string, number> = {
  'vasc-energy-resistance': 104,
  'vasc-flow-patterns': 100,
  'vasc-waveform-phasicity': 100,
  'vasc-resistance-beds': 124,
  'vasc-stenosis-flow': 111,
  'vasc-arch-ue-arteries': 115,
  'vasc-abd-aorta-branches': 109,
  'vasc-le-arteries': 112,
};

// The explainer videos (720×1106, tall). They have their own file names because store apps already
// installed only know the 16:9 player: those keep playing the old files until they update.
const TALL: Record<string, number> = {
  'vasc-doppler-equation': 114,
  'vasc-aliasing-prf': 106,
  'vasc-spectral-broadening': 97,
  'vasc-color-power-artifacts': 99,
  'vasc-indices-safety': 115,
  'vasc-arch-ue-arteries': 124,
  'vasc-abd-aorta-branches': 122,
  'vasc-le-arteries': 114,
  'vasc-carotid-anatomy': 112,
  'vasc-carotid-protocol': 100,
  'vasc-carotid-stenosis': 126,
  'vasc-carotid-plaque': 126,
  'vasc-vertebral-steal': 120,
  'vasc-tcd': 131,
  'vasc-energy-resistance': 102,
  'vasc-flow-patterns': 109,
  'vasc-resistance-beds': 108,
  'vasc-waveform-phasicity': 114,
  'vasc-stenosis-flow': 98,
  'vasc-pad-claudication': 114,
  'vasc-abi-tbi': 115,
  'vasc-segmental-pvr': 120,
  'vasc-exercise-hyperemia': 117,
  'vasc-acute-ischemia': 113,
  'vasc-aneurysm-pseudo': 111,
  'vasc-graft-stent': 113,
  'vasc-ue-raynaud': 113,
  'vasc-nonathero': 117,
  'vasc-deep-leg-veins': 111,
  'vasc-superficial-veins': 109,
  'vasc-perforators-arm-veins': 121,
  'vasc-venous-doppler': 106,
  'vasc-hydrostatic-calf-pump': 112,
  'vasc-valves-reflux-timing': 99,
  'vasc-dvt-compression': 104,
  'vasc-acute-chronic-thrombus': 103,
  'vasc-calf-superficial-thrombosis': 104,
  'vasc-ue-central-dvt': 105,
  'vasc-cvi-ceap': 102,
  'vasc-vein-mapping-ablation': 111,
  'vasc-renal-duplex': 119,
  'vasc-mesenteric': 113,
  'vasc-aorta-evar-endoleak': 109,
  'vasc-hepatic-portal': 106,
  'vasc-dialysis-access': 103,
  'vasc-key-criteria': 111,
  'vasc-critical-findings': 113,
  'vasc-tardus-parvus': 121,
};

// Free members can watch these videos; every other video is Pro. Each one is on a lesson that is
// free too (the first of its module). The Doppler equation is the first step of the RVT study path.
const FREE_VIDEOS = new Set(['vasc-doppler-equation', 'vasc-carotid-anatomy']);

export function videoIsFree(lessonId: string): boolean {
  return FREE_VIDEOS.has(lessonId);
}

export interface LessonVideo {
  src: string;
  poster: string;
  seconds: number;
  tall: boolean;
}

export function hasVideo(lessonId: string): boolean {
  return lessonId in TALL || lessonId in VIDEOS;
}

export function lessonVideo(lessonId: string): LessonVideo | null {
  const tall = lessonId in TALL;
  const seconds = tall ? TALL[lessonId] : VIDEOS[lessonId];
  if (!seconds) return null;
  const file = tall ? `${lessonId}-tall` : lessonId;
  const origin = isNativeApp() ? WEB_ORIGIN : '';
  return {
    src: `${origin}/lesson-videos/${file}.mp4`,
    poster: `/lesson-videos/${file}.jpg`,
    seconds,
    tall,
  };
}

export function formatLength(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
