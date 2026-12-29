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
  'spi-sound-wave-basics': 112,
  'spi-frequency-period-wavelength': 100,
  'spi-propagation-speed': 98,
  'spi-amplitude-power-intensity': 97,
  'spi-attenuation': 95,
  'spi-reflection-impedance-refraction': 111,
  'spi-pulse-duration-spatial-pulse-length': 91,
  'spi-prf-prp': 90,
  'spi-duty-factor': 87,
  'spi-range-equation': 80,
  'spi-axial-resolution': 77,
  'spi-piezoelectric-effect': 87,
  'spi-matching-layer-backing-material': 82,
  'spi-bandwidth-quality-factor': 76,
  'spi-beam-anatomy-focusing': 77,
  'spi-lateral-elevational-resolution': 78,
  'spi-transducer-arrays-steering': 88,
  'spi-receiver-functions': 82,
  'spi-output-power-vs-receiver-gain': 75,
  'spi-temporal-resolution-frame-rate': 76,
  'spi-dynamic-range-compression': 79,
  'spi-preprocessing-vs-postprocessing': 76,
  'spi-harmonic-imaging-contrast-agents': 76,
  'spi-advanced-imaging-modes': 78,
  'spi-reverberation-comet-tail-ring-down': 86,
  'spi-mirror-image': 79,
  'spi-shadowing-enhancement': 85,
  'spi-side-lobe-grating-lobe-slice-thickness': 80,
  'spi-refraction-propagation-speed-error': 77,
  'spi-range-ambiguity': 77,
  'spi-color-spectral-doppler-artifacts': 80,
  'spi-doppler-equation-angle': 85,
  'spi-continuous-wave-vs-pulsed-wave': 80,
  'spi-aliasing-the-nyquist-limit': 85,
  'spi-spectral-analysis': 82,
  'spi-color-doppler': 78,
  'spi-power-doppler': 76,
  'spi-pressure-flow-resistance': 89,
  'spi-laminar-vs-turbulent-flow': 82,
  'spi-bernoulli-continuity': 82,
  'spi-venous-hemodynamics': 79,
  'spi-thermal-bioeffects-ti': 84,
  'spi-mechanical-bioeffects-mi': 81,
  'spi-alara-acoustic-intensities': 82,
  'spi-quality-assurance-phantoms': 79,
  'spi-sensitivity-specificity-predictive-values': 93,
  'ab-couinaud-liver-segments': 101,
  'ab-diffuse-liver-disease': 90,
  'ab-benign-liver-masses': 97,
  'ab-malignant-liver-lesions': 96,
  'ab-portal-hypertension-and-tips': 91,
  'ab-liver-transplant-doppler': 93,
  'ab-normal-biliary-anatomy': 88,
  'ab-gallstones-and-sludge': 88,
  'ab-acute-cholecystitis': 92,
  'ab-gallbladder-wall-lesions': 87,
  'ab-biliary-obstruction': 95,
  'ab-pancreatic-anatomy': 88,
  'ab-acute-pancreatitis': 87,
  'ab-chronic-pancreatitis-and-pseudocyst': 90,
  'ab-pancreatic-adenocarcinoma': 78,
  'ab-pancreatic-cystic-and-neuroendocrine-tumors': 91,
  'ab-normal-spleen-and-variants': 83,
  'ab-splenomegaly': 81,
  'ab-splenic-infarct-and-trauma': 83,
  'ab-focal-splenic-lesions': 74,
  'ab-normal-kidney-and-congenital-variants': 87,
  'ab-renal-cysts-and-bosniak': 80,
  'ab-hydronephrosis-and-urolithiasis': 80,
  'ab-medical-renal-disease': 78,
  'ab-solid-renal-masses': 80,
  'ab-renal-transplant-complications': 88,
  'ab-bladder-and-adrenal-masses': 85,
  'ab-aorta-and-visceral-branches': 96,
  'ab-aortic-aneurysm-and-dissection': 91,
  'ab-ivc-and-hepatic-veins': 89,
  'ab-renal-artery-stenosis-doppler': 84,
  'ab-retroperitoneal-masses-and-fibrosis': 84,
  'ab-bowel-wall-layers-and-ibd': 86,
  'ab-acute-appendicitis': 80,
  'ab-hypertrophic-pyloric-stenosis': 89,
  'ab-intussusception': 83,
  'ab-ascites-and-abscess': 81,
  'ab-abdominal-wall-hernias-and-masses': 95,
  'ab-thyroid-anatomy-and-thyroiditis': 86,
  'ab-thyroid-nodules-and-ti-rads': 82,
  'ab-parathyroid-neck-nodes-and-salivary-glands': 86,
  'ab-acute-scrotum': 83,
  'ab-testicular-masses-and-varicocele': 94,
  'ab-prostate-basics': 85,
  'ab-patient-preparation-and-infection-control': 95,
  'ab-ultrasound-guided-biopsy-and-paracentesis': 85,
  'ab-contrast-enhanced-ultrasound-basics': 80,
  'ab-scanning-protocols-and-measurement-technique': 90,
  'ab-critical-findings-communication': 81,
  'br-breast-zones-and-layers': 79,
  'br-cooper-ligaments': 73,
  'br-terminal-ductal-lobular-unit': 78,
  'br-lymphatic-drainage': 81,
  'br-physiologic-changes-across-life': 82,
  'br-normal-variants-and-mimics': 81,
  'br-patient-positioning': 72,
  'br-clock-face-labeling': 75,
  'br-radial-and-antiradial-scanning': 74,
  'br-transducer-and-focal-zone-optimization': 74,
  'br-spatial-compounding-and-harmonics': 73,
  'br-breast-elastography': 78,
  'br-breast-doppler-settings': 72,
  'br-simple-cyst': 70,
  'br-complicated-and-complex-cystic-masses': 80,
  'br-fibroadenoma': 75,
  'br-fibrocystic-change': 70,
  'br-intraductal-papilloma': 71,
  'br-mastitis-abscess-and-galactocele': 75,
  'br-fat-necrosis-and-lipoma': 76,
  'br-gynecomastia': 76,
  'br-suspicious-sonographic-features': 71,
  'br-invasive-ductal-carcinoma': 71,
  'br-invasive-lobular-carcinoma': 74,
  'br-ductal-carcinoma-in-situ': 70,
  'br-inflammatory-breast-cancer': 77,
  'br-circumscribed-carcinomas': 74,
  'br-staging-basics': 73,
  'br-bi-rads-mass-descriptors': 79,
  'br-associated-features-and-special-cases': 73,
  'br-bi-rads-assessment-categories': 69,
  'br-mammographic-correlation': 80,
  'br-mri-correlation-and-second-look-ultrasound': 77,
  'br-reporting-and-follow-up': 77,
  'br-normal-lymph-node': 68,
  'br-abnormal-lymph-node-features': 74,
  'br-axillary-levels': 71,
  'br-breast-implant-types': 77,
  'br-intracapsular-rupture': 67,
  'br-extracapsular-rupture': 71,
  'br-core-and-vacuum-assisted-biopsy': 78,
  'br-fine-needle-aspiration': 62,
  'br-cyst-aspiration': 71,
  'br-clip-and-marker-placement': 72,
  'br-preoperative-localization': 74,
  'br-procedure-complications': 77,
  'br-informed-consent-and-communication': 76,
};

// Free members can watch these videos; every other video is Pro. Each one is on a lesson that is
// free too (the first of its module). The Doppler equation is the first step of the RVT
// study path, sound wave basics the first step of the SPI one, liver
// segments of the Abdomen one, and breast zones of the Breast one.
const FREE_VIDEOS = new Set(['vasc-doppler-equation', 'vasc-carotid-anatomy', 'spi-sound-wave-basics', 'ab-couinaud-liver-segments', 'br-breast-zones-and-layers']);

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
