# Image specs for scenes.py

Each image is described by a `scene` object. `scripts/sim-images/scenes.py` draws it (original, simulated image).
Only the types and values below exist. All text on the image is short (titles like "RT ICA", readouts like "PSV 310 cm/s").

## spectral (PW Doppler trace)
```json
{"type": "spectral", "title": "RT ICA PROX", "waveform": "<one below>", "psv": 310, "edv": 120,
 "scale": 400, "angle": 60, "readout": ["PSV 310 cm/s", "EDV 120 cm/s"], "aliasing": false, "broadening": false,
 "baseline": "low|middle|high (optional)", "arrows": [[0.3, 0.8]]}
```
- `waveform`: low-resistance (ICA, vertebral, renal, hepatic artery), high-resistance-triphasic (peripheral arteries at rest),
  biphasic, monophasic-damped (distal to disease), tardus-parvus (delayed upstroke, low peak), stenotic (high PSV + EDV,
  fills the window), post-stenotic-turbulent (broadening), venous-phasic (normal respiratory phasicity, below baseline),
  venous-continuous (non-phasic: proximal obstruction), venous-pulsatile (right heart failure / TR), venous-reflux
  (augmentation below baseline, then retrograde flow above baseline after release), to-and-fro (pseudoaneurysm neck),
  reversed-diastolic, absent-diastolic, steal-partial (mid-systolic notch/partial reversal), steal-complete (fully reversed),
  no-flow.
- `psv`/`edv` in cm/s (for venous: psv = peak, edv = trough magnitude). `scale` = top of the scale in cm/s.
- `aliasing: true` makes peaks above `scale` wrap below the baseline.
- `readout` lines appear in yellow at the top left (use for measured values the question needs).
- `arrows`: optional [x, y] fractions of the trace area to point at something (e.g. clutter at the baseline).

## color-long (colour Doppler, vessel in long axis, linear probe)
```json
{"type": "color-long", "title": "RT ICA", "finding": "<one below>", "scale": 40, "toward": 1, "readout": []}
```
- `finding`: normal, aliasing (scale too low: centre wraps to the other colour), stenosis (narrowing with plaque, aliased jet,
  post-stenotic mosaic), occlusion (no colour beyond the midpoint, echoes in lumen), thrombus-partial (clot on the wall,
  colour flows around it), thrombus-occlusive (no colour, echoes fill lumen), plaque, aneurysm (focal dilatation, swirling
  colour), pseudoaneurysm (sac with yin-yang colour and a neck), dissection-flap, stent, avf (artery-vein connection with
  mosaic in the vein), flow-reversal.
- `toward`: 1 shows flow as red, -1 as blue. `scale` = colour scale (cm/s).

## duplex (colour image on top + spectral trace below)
Same fields as color-long plus the spectral fields (`waveform`, `psv`, `edv`, `scale`, `readout`).

## vein-compression (two transverse panels: without / with probe compression)
```json
{"type": "vein-compression", "title": "LT POP V TRV", "state": "compressed|not-compressed|partial",
 "thrombus": "none|acute|chronic", "labels": true}
```
Labels show A (artery) and V (vein). acute thrombus = hypoechoic, chronic = echogenic.

## bmode-artifact (grayscale)
```json
{"type": "bmode-artifact", "title": "RUQ", "artifact": "<one below>", "probe": "curved|linear|phased", "arrows": [[0.5, 0.6]]}
```
- `artifact`: reverberation, comet-tail, ring-down, mirror-image (bright curved reflector with a duplicated mass below it),
  acoustic-shadow (gallstone with shadow), enhancement (cyst with brighter tissue below), edge-shadow, side-lobe
  (false echoes inside the gallbladder), slice-thickness (false debris in a cyst), speed-error (step in the diaphragm behind
  a fatty mass), refraction-duplication (a structure shown twice side by side), twinkle (colour twinkle behind a stone).
- `arrows`: optional [x, y] fractions of the whole image (arrow tip position).

## aorta (abdominal aorta, curved probe)
```json
{"type": "aorta", "view": "long|trans", "diameter_cm": 5.4, "thrombus": true, "calipers": true, "title": "AORTA TRV"}
```

## Output item (one per question)
```json
{"id": "<question id>", "exam": "exam1", "question": "<reworded stem that refers to the image>",
 "caption": "<short description shown under the image, e.g. 'Spectral Doppler of the right ICA'>",
 "scene": {...}, "why": "<one line: why this image matches the question and keeps the same correct answer>"}
```

## abd-organ (abdomen, curved probe, realistic B-mode)
```json
{"type": "abd-organ", "organ": "<organ>", "finding": "<finding>", "title": "GB LONG", "readout": [], "arrows": [[0.5, 0.6]],
 "length_label": "15.8 cm (spleen only)"}
```
- gallbladder: normal, stones (bright, dependent, shadowing), sludge (layering low-level echoes), polyp (non-dependent, no shadow),
  wall-thickening (thick layered wall + pericholecystic fluid), wes (wall-echo-shadow: contracted GB full of stones).
- liver: normal, cyst (anechoic, posterior enhancement), hemangioma (well-defined hyperechoic), metastases (multiple target lesions),
  fatty (bright liver, poor penetration), cirrhosis (small nodular liver surrounded by ascites).
- kidney: normal, hydronephrosis (dilated calyces and pelvis), stone (bright with shadow), cyst (simple cortical cyst),
  angiomyolipoma (small very hyperechoic mass), mass (solid, heterogeneous cortical mass).
- spleen: normal, splenomegaly (with calipers and `length_label`).
- bladder: normal, wall-thickening, stone (shadowing), debris (layering).
- morison: normal, free-fluid (anechoic stripe between liver and right kidney).

## ob (OB/GYN, endovaginal for early pregnancy/ovary/uterus/cervix, curved otherwise)
```json
{"type": "ob", "view": "<view>", "finding": "<finding>", "title": "UTERUS SAG", "label": "CRL 1.1 cm", "readout": [], "arrows": []}
```
- early-pregnancy: normal (gestational sac only), yolk-sac, embryo (with CRL calipers; `label`), subchorionic (crescent of
  hypoechoic blood next to the sac), anembryonic (large empty sac with MSD calipers), ectopic (empty uterus with endometrial
  stripe, adnexal tubal ring, free fluid).
- uterus: normal, fibroid (hypoechoic whorled mass with edge shadows), iud (bright line with shadow in the cavity),
  thick-endometrium (calipers; `label`).
- ovary: normal (few small follicles), simple-cyst, hemorrhagic (lacy/reticular internal echoes), endometrioma (uniform
  low-level "ground glass"), dermoid (echogenic plug with "tip of the iceberg" shadow and dermoid mesh lines),
  polycystic (many peripheral follicles, bright central stroma).
- cervix: normal (long closed canal with CL calipers), funneling (internal os opened into a funnel, shorter CL).
- fetal-head: normal (transverse head with BPD calipers), lemon (frontal scalloping of the skull), ventriculomegaly
  (enlarged atrium with dangling choroid plexus, calipers).
- placenta: normal (fundal placenta), previa (placenta covering the internal os), abruption (hypoechoic collection behind
  the placenta).
- twins: dichorionic (thick membrane with lambda/twin-peak sign), monochorionic (thin membrane, T sign).
