# Video lessons: rollout plan

Sample: `marketing/video-lessons/carotid-anatomy/` (RVT · Module 1 · Lesson 1, 2:41, Matilda voice).

## What each video is

- A 2–3 minute narrated walkthrough of one mini lesson, shown at the top of the lesson page.
- The reading cards and the 3-question quick check stay underneath the video.
- Built from the lesson's existing text, so videos don't introduce new medical claims.
- Captions are always on screen, so videos work with the sound off (on a break, on a train).

## Pipeline per lesson

| Step | Who | What |
|---|---|---|
| 1. Script | Claude | ~350–400 words in 6–8 segments, from the lesson text: intro, 2–4 teaching segments, exam traps, the pearl, outro |
| 2. Scenes | Claude | Built from reusable templates (below), plus any lesson-specific diagram |
| 3. Voice | ElevenLabs API | Matilda · Eleven Multilingual v2, one request per segment |
| 4. Timing + render | Claude | Re-time to real segment lengths, render 720p, add captions file (WebVTT) |
| 5. Review | Founder | Watch at 1.5×; flag wording, pronunciation or diagram issues |

### Scene templates (built once, reused everywhere)

- **Title** and **What you'll learn**
- **Key points list** (numbered or chips)
- **Doppler waveform panel:** low- and high-resistance, triphasic, biphasic, monophasic, tardus-parvus, venous phasic, continuous, pulsatile, reflux, steal
- **Comparison table** (e.g. ICA vs ECA, benign vs malignant features)
- **Criteria table** (e.g. stenosis grading, O-RADS, BI-RADS)
- **Simulated scan image** from `scripts/sim-images` (B-mode, color, spectral) with arrows and labels
- **Labeled diagram:** hand-drawn SVG; only where a lesson needs anatomy
- **Exam traps**, **Remember** (pearl), **Outro**

Lessons that need a new anatomy diagram take longer. Most lessons can be built from the templates.

## Order

RVT follows the study path in `scripts/build-lessons.py` (PATHS): Doppler basics, Arteries, Neck and brain, Veins,
Abdomen and dialysis, Final review. Make the videos in that order.

| Phase | Registry | Lessons | Why |
|---|---|---|---|
| 1 | RVT | 48 | Largest question bank; sample already done |
| 2 | SPI | 46 | Every student takes SPI; physics suits animation |
| 3 | AB, OB/GYN | 98 | Next most popular |
| 4 | Adult Echo, Breast, Pediatric, Fetal Echo, MSK | 235 | Remaining registries |

Work goes one module at a time (5–6 lessons), each module reviewed before the next.

## In the app

- A video player at the top of the lesson page, with a poster image, captions, and a playback-speed control (1×, 1.25×, 1.5×).
- Course list shows a ▶ badge and the running time on lessons that have a video.
- **Access:** same as text lessons. Free members get the first lesson of each module (video included); Pro gets every lesson.
- New events: `video_start`, `video_complete` (watched ≥ 90%).

## Hosting

Videos are too large to ship inside the app (427 × ~4–7 MB ≈ 2–3 GB).

- **Start:** Supabase Storage, public bucket `lesson-videos`, 720p H.264 (~3–4 MB per video). Already part of the stack, and has a CDN.
- **If streaming traffic grows:** move to a video host such as Bunny Stream (cheaper bandwidth and adaptive quality). Only the URLs change.

## Voice cost

About 2,100 characters per lesson, so roughly 100,000 per registry and 900,000 for all 427 lessons. Check the ElevenLabs plan's monthly character allowance before each phase. Regenerating a single segment (for example to fix a pronunciation) costs only that segment.

## Quality rules

- Narration only says what the lesson text says. Any new fact needs a source and founder sign-off.
- Diagrams are labeled "Teaching diagram". Simulated scans are labeled "Simulated".
- Fix hard terms with phonetic respelling in the script (e.g. "brack-ee-oh-seh-FAL-ik"), never by changing the on-screen text.
- No claims about pass rates or results.

---

## RVT coverage: anatomy, waveforms, pathology

Every video follows the same teaching order where it applies: **anatomy → normal waveform →
what disease does to it → exam traps → one line to remember**. Normal and abnormal waveforms are
shown side by side so students learn to tell them apart.

| Module | Lessons | Anatomy | Waveforms | Pathology | Status |
|---|---|---|---|---|---|
| 1 Cerebrovascular | 6 | Arch → CCA → ICA/ECA, vertebral, TCD windows | ICA vs ECA vs CCA, temporal tap, steal stages, string sign | Stenosis grading (SRU table), plaque types, IMT, dissection, steal, vasospasm | Scripted · rendering |
| 2 Arterial hemodynamics | 6 | — | Triphasic → biphasic → monophasic, tardus parvus, fasting vs fed SMA, renal RI, post-stenotic turbulence | What a stenosis does before, at and after the narrowing | Scripted · rendering |
| 3 Arterial anatomy | 3 | Arch and upper extremity with naming landmarks; abdominal aorta and branches (sagittal); leg arteries with inguinal ligament and adductor hiatus | Resting arm waveform | Look-alikes: nutcracker, median arcuate ligament | Scripted · rendering |
| 4 Arterial disease and testing | 9 | Pressure-cuff levels | PVR shapes, segmental pressure drops, post-exercise ABI | PAD, ABI/TBI grading, acute ischemia, aneurysm and pseudoaneurysm (to-and-fro neck flow), graft and stent surveillance, Raynaud, nonatherosclerotic disease | Next |
| 5 Venous anatomy | 3 | Deep veins, saphenous compartment ("Egyptian eye"), perforators, arm veins | — | Duplicated femoral vein, naming traps | Next |
| 6 Venous hemodynamics | 3 | Calf muscle pump | Phasic, continuous, pulsatile; augmentation; reflux timing | Reflux thresholds by segment | Next |
| 7 Venous testing and disease | 6 | Compression points | Loss of phasicity (proximal obstruction) | Acute vs chronic DVT, calf and superficial thrombus, upper extremity DVT, CEAP, vein mapping and ablation | Next |
| 8 Abdominal and visceral | 5 | Renal, mesenteric, portal and hepatic veins, dialysis access | Renal tardus parvus, mesenteric fasting/fed, hepatic vein triphasic, portal hepatopetal | Renal stenosis criteria, mesenteric ischemia, EVAR endoleak types, portal hypertension, access stenosis | Next |
| 9 Physics and instrumentation | 5 | — | Aliasing, angle error, broadening from settings | Artifacts and how to fix them | Next |
| 10 Quick reference | 2 | — | — | Criteria tables and critical findings | Next |

### What makes these better than a talking-head course

- **Short and focused:** about 2–3 minutes per topic, one idea per screen, captions always on.
- **Waveforms drawn, not described:** every waveform the exam asks about is animated, and normal and abnormal are shown together.
- **Criteria as tables** that build line by line (SRU carotid, renal, reflux, ABI), and are then repeated in the "Remember" card.
- **Exam traps in every lesson:** the wrong answers the registry likes to offer.
- **Each video ends in a 3-question quick check.** Misses go into the review queue, so the video connects to spaced repetition.

### In the app (version 3.1)

- The video card sits on the first screen of its mini lesson; lessons with a video get a ▶ Video tag in the course list.
- MP4s and posters live in `public/lesson-videos/` and stream from the website; the store apps keep only the posters (`scripts/prune-mobile-out.js`). To add a video: copy the MP4 there, make a poster, and add its id and length to `src/lib/lessonVideos.ts`.
- Founder review of each module before it goes live.

## AB (Abdomen) coverage

Scripts for Modules 1–3 are in `specs/ab-*.json` (16 lessons). The engine adds abdomen diagrams (`engine/diagrams-abdomen.js`) and portal, hepatic vein and hepatic artery waveforms.

| Module | Lessons | Diagrams and waveforms |
|---|---|---|
| 1 Liver | Couinaud segments, diffuse disease, benign masses, malignant lesions, portal hypertension and TIPS, transplant Doppler | Couinaud map, fatty / hepatitis / cirrhosis patterns, TIPS flow, portal (hepatopetal, to-and-fro, hepatofugal), hepatic vein (triphasic vs flat), hepatic artery, tumor vs bland thrombus |
| 2 Biliary | Normal anatomy, stones and sludge, acute cholecystitis, wall lesions, obstruction | Biliary tree, Mickey Mouse sign, stone / sludge / WES, comet tail vs polyp, level of obstruction |
| 3 Pancreas | Anatomy, acute pancreatitis, chronic pancreatitis and pseudocyst, adenocarcinoma, cystic and neuroendocrine tumors | Transverse vascular landmarks, pseudocyst vs pseudoaneurysm |

Still to script: Spleen, Urinary tract and adrenals, Vasculature and retroperitoneum, GI tract and abdominal wall, Superficial structures, Patient care and procedures (33 lessons).

The outro now says the quick check is at the end of the lesson (the quiz follows the lesson cards, not the video).
