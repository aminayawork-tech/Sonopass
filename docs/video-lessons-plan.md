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
