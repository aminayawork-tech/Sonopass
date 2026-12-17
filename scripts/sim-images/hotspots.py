#!/usr/bin/env python3
""""Tap the spot" questions for SPI and RVT, with original simulated images.

Each question's image is drawn by scenes.py / spi_sim.py, and its correct tap area (an ellipse in
image fractions) is worked out from the same geometry the drawing uses, so the target always sits on
the right structure.

Usage: python3 scripts/sim-images/hotspots.py <out_dir>   ->  images + <out_dir>/hotspots.json
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scenes import W, H, render, gate_point  # noqa: E402
import spi_sim  # noqa: E402

X0, X1, TOP, BOT = 60, W - 120, 150, 720       # spectral trace area (scenes.spectral)


def frac(x, y, rx, ry, label=None):
    t = {'x': round(x / W, 4), 'y': round(y / H, 4), 'rx': round(rx / W, 4), 'ry': round(ry / H, 4)}
    if label:
        t['label'] = label
    return t


def spectral_base(baseline):
    return {'low': BOT - 70, 'middle': (TOP + BOT) // 2, 'high': TOP + 120}[baseline]


def build():
    Q = []

    # ---------------- SPI ----------------
    Q.append(dict(
        id='spi-tap-01', registry='spi', category='Artifacts',
        scene={'type': 'bmode-artifact', 'artifact': 'acoustic-shadow', 'title': 'GB'},
        question='Tap the acoustic shadow in this image.',
        caption='Gallbladder, curved probe',
        targets=[frac(W / 2 + 20, 560, 42, 150)],
        hint='Shadowing is a dark band that starts directly behind a strong reflector or attenuator.',
        explanation='The gallstone reflects and absorbs almost all of the beam, so little sound reaches the tissue behind it and a dark band (posterior acoustic shadow) extends straight down from the stone. Shadowing helps confirm a stone; polyps and sludge usually do not shadow.'))
    Q.append(dict(
        id='spi-tap-02', registry='spi', category='Artifacts',
        scene={'type': 'bmode-artifact', 'artifact': 'mirror-image', 'title': 'RUQ'},
        question='One of the two bright masses in this image is an artifact. Tap the artifact.',
        caption='Liver and diaphragm, curved probe',
        targets=[frac(W / 2 - 40, 560, 75, 60)],
        hint='Look for a strong, curved reflector between the two masses.',
        explanation='The diaphragm acts as a strong specular reflector. Sound bounces from it to the real liver mass and back, and the system places the delayed echoes deeper, beneath the diaphragm. The deeper copy is the mirror image artifact; the real mass lies in front of the reflector.'))
    Q.append(dict(
        id='spi-tap-03', registry='spi', category='Artifacts',
        scene={'type': 'bmode-artifact', 'artifact': 'enhancement', 'title': 'LIVER'},
        question='Tap the area that shows posterior acoustic enhancement.',
        caption='Liver with a cystic lesion, curved probe',
        targets=[frac(W / 2, 570, 95, 125)],
        hint='Enhancement appears behind a structure that attenuates less than the tissue around it.',
        explanation='Fluid attenuates sound far less than liver tissue, so the beam behind the cyst is stronger than the beam beside it. Time gain compensation assumes normal tissue attenuation, so the area directly behind the cyst is displayed brighter. This is posterior acoustic enhancement.'))
    Q.append(dict(
        id='spi-tap-04', registry='spi', category='Artifacts',
        scene={'type': 'bmode-artifact', 'artifact': 'reverberation', 'title': 'ABD'},
        question='Tap the reverberation artifact.',
        caption='Abdomen, curved probe',
        targets=[frac(W / 2, 390, 185, 215)],
        hint='Look for equally spaced bright lines that weaken with depth.',
        explanation='Reverberation occurs when sound bounces back and forth between two strong parallel reflectors (or a reflector and the transducer face). Each extra round trip takes more time, so the system draws additional echoes at equal intervals deeper in the image, getting weaker with depth.'))
    sp = {'type': 'spectral', 'title': 'RT RENAL A', 'waveform': 'low-resistance', 'psv': 180, 'edv': 40, 'aliasing': True, 'scale': 120, 'angle': 60}
    base = spectral_base('middle')
    xpk = X0 + 0.12 * 300 + 300
    Q.append(dict(
        id='spi-tap-05', registry='spi', category='Doppler',
        scene=sp,
        question='Tap a part of this spectral display that shows aliasing.',
        caption='Pulsed Doppler spectral display, scale ±120 cm/s',
        targets=[frac(xpk, TOP + 40, 40, 45), frac(xpk, BOT - 45, 40, 55)],
        hint='Aliasing happens when the Doppler shift is higher than the Nyquist limit (half the PRF).',
        explanation='The systolic peaks are higher than the velocity scale allows, so their tops are cut off at the top of the display and wrap around to appear below the baseline. Raising the scale (PRF), lowering the baseline, using a lower transducer frequency or switching to CW Doppler would remove it.'))
    sp2 = {'type': 'duplex', 'title': 'RT CCA', 'finding': 'normal', 'waveform': 'low-resistance', 'psv': 85, 'edv': 25, 'scale': 40, 'gate_pos': 0.95}
    gx, gy = gate_point(sp2)
    Q.append(dict(
        id='spi-tap-06', registry='spi', category='Doppler',
        scene=sp2,
        question='This duplex setup has one mistake that will degrade the spectral waveform. Tap the mistake.',
        caption='Duplex image of the right CCA',
        targets=[frac(gx, gy, 40, 32)],
        hint='Check where the sample volume sits inside the vessel.',
        explanation='The sample gate is placed against the far wall instead of in the centre of the lumen. Sampling at the wall picks up slow flow near the wall and wall motion (clutter), which broadens the spectrum and underestimates peak velocity. For a carotid, a small gate in mid-stream gives a clean waveform.'))
    sp3 = {'type': 'duplex', 'title': 'RT CCA', 'finding': 'normal', 'waveform': 'low-resistance', 'psv': 85, 'edv': 25, 'scale': 40, 'cursor_angle': 48}
    gx3, gy3 = gate_point(sp3)
    Q.append(dict(
        id='spi-tap-07', registry='spi', category='Doppler',
        scene=sp3,
        question='This duplex setup has one mistake that will make the velocity measurement wrong. Tap the mistake.',
        caption='Duplex image of the right CCA',
        targets=[frac(gx3, gy3, 58, 50)],
        hint='The velocity calculation uses the angle you set with the angle-correct cursor.',
        explanation='The angle-correct cursor (yellow) is not parallel to the vessel wall, so the system calculates velocity with the wrong angle. Because velocity is divided by the cosine of the angle, a misaligned cursor gives a falsely high or low velocity. Align the cursor with the walls (direction of flow).'))
    Q.append(dict(
        id='spi-tap-08', registry='spi', category='Image Optimization',
        scene={'type': 'phantom-linear'},
        question='Tap the group of targets used to check vertical (depth) distance accuracy in this phantom.',
        caption='Tissue-mimicking phantom, linear probe',
        targets=[frac(300, 425, 45, 300)],
        hint='Vertical distance accuracy is checked along the beam, with targets stacked at known depths.',
        explanation='The vertical column of pin targets lies along the beam axis at known depth intervals, so measuring between them checks depth (vertical, axial) distance accuracy. A horizontal row of pins at one depth checks horizontal distance accuracy; anechoic cysts check contrast and cyst detection.'))

    # ---------------- RVT ----------------
    psv, edv = 88, 26
    scale = max(40, psv * 1.35)
    base = spectral_base('low')
    pxv = (base - TOP) / scale
    Q.append(dict(
        id='vasc-tap-01', registry='vascular', category='Cerebrovascular',
        scene={'type': 'spectral', 'title': 'RT ICA', 'waveform': 'low-resistance', 'psv': psv, 'edv': edv, 'angle': 60},
        question='Tap where peak systolic velocity (PSV) should be measured on this waveform.',
        caption='Spectral Doppler of the right ICA',
        targets=[frac(X0 + 0.12 * 300 + 300, base - psv * pxv, 34, 34), frac(X0 + 0.12 * 300, base - psv * pxv, 34, 34), frac(X0 + 0.12 * 300 + 600, base - psv * pxv, 34, 34)],
        hint='PSV is the highest point of the waveform envelope.',
        explanation='Peak systolic velocity is measured at the very top of the systolic peak, on the outer edge (envelope) of the spectrum. Measuring lower on the upstroke or inside the window would underestimate it.'))
    ve = edv * (1 + 0.15 * math.cos(2 * math.pi * 0.97))
    Q.append(dict(
        id='vasc-tap-02', registry='vascular', category='Cerebrovascular',
        scene={'type': 'spectral', 'title': 'RT ICA', 'waveform': 'low-resistance', 'psv': psv, 'edv': edv, 'angle': 60},
        question='Tap where end-diastolic velocity (EDV) should be measured on this waveform.',
        caption='Spectral Doppler of the right ICA',
        targets=[frac(X0 + 0.97 * 300, base - ve * pxv, 40, 34), frac(X0 + 0.97 * 300 + 300, base - ve * pxv, 40, 34)],
        hint='EDV is taken at the end of diastole, just before the next systolic upstroke.',
        explanation='End-diastolic velocity is measured at the last point of diastole, immediately before the next systolic upstroke. In a low-resistance vessel like the ICA there is forward flow throughout diastole, so the EDV is above the baseline.'))
    steal = {'type': 'spectral', 'title': 'LT VERT', 'waveform': 'steal-partial', 'psv': 60, 'edv': 15, 'angle': 60}
    sbase = spectral_base('middle')
    sscale = max(40, 60 * 1.35)
    spx = (sbase - TOP) / sscale
    vn = 60 * math.exp(-((0.24 - 0.11) / 0.055) ** 2) - 60 * 0.55
    Q.append(dict(
        id='vasc-tap-03', registry='vascular', category='Cerebrovascular',
        scene=steal,
        question='Tap the feature of this vertebral waveform that suggests a developing subclavian steal.',
        caption='Spectral Doppler of the left vertebral artery',
        targets=[frac(X0 + 0.24 * 300 + 300, sbase - vn * spx, 38, 40), frac(X0 + 0.24 * 300, sbase - vn * spx, 38, 40), frac(X0 + 0.24 * 300 + 600, sbase - vn * spx, 38, 40)],
        hint='Look at what happens to flow in mid-systole.',
        explanation='The mid-systolic notch, here dipping below the baseline (brief flow reversal), shows that the vertebral artery is partly supplying the arm beyond a subclavian stenosis. This is a partial (transitional) steal; complete steal shows flow fully reversed throughout the cycle.'))
    Q.append(dict(
        id='vasc-tap-04', registry='vascular', category='Arterial Disease',
        scene={'type': 'color-long', 'title': 'RT ICA', 'finding': 'stenosis', 'scale': 50},
        question='Tap where you would place the sample volume to measure the highest velocity in this stenosis.',
        caption='Colour Doppler of the right ICA',
        targets=[frac(W * 0.47 + 40, 390, 80, 45)],
        hint='Velocity is highest where the lumen is narrowest and just beyond it.',
        explanation='Flow accelerates through the narrowest part of the lumen and the jet stays fast just beyond it, which is where the colour aliases. Walking the sample volume through this zone finds the peak velocity used to grade the stenosis. Proximal and distal segments are measured for comparison.'))
    Q.append(dict(
        id='vasc-tap-05', registry='vascular', category='Cerebrovascular',
        scene={'type': 'color-long', 'title': 'RT CCA', 'finding': 'dissection-flap', 'scale': 40},
        question='Tap the intimal flap in this image.',
        caption='Colour Doppler of the right CCA',
        targets=[frac(W / 2, 384, 260, 26)],
        hint='Look for a thin, bright, linear echo inside the lumen.',
        explanation='The thin echogenic line crossing the lumen is the dissection flap (torn intima). It separates the true lumen from the false lumen, which here fills with slower flow. A flap that moves with each heartbeat is typical.'))
    Q.append(dict(
        id='vasc-tap-06', registry='vascular', category='Arterial Disease',
        scene={'type': 'color-long', 'title': 'RT CFA', 'finding': 'pseudoaneurysm', 'scale': 40},
        question='Tap the neck of this pseudoaneurysm, where you would expect to-and-fro flow.',
        caption='Colour Doppler of the right common femoral artery',
        targets=[frac(W * 0.52, 318, 32, 34)],
        hint='The neck is the narrow tract connecting the sac to the artery.',
        explanation='The neck is the short tract between the artery and the sac. Blood enters the sac in systole and leaves it in diastole through this tract, giving the classic to-and-fro Doppler signal. Neck length and width matter for treatment such as thrombin injection or compression.'))
    Q.append(dict(
        id='vasc-tap-07', registry='vascular', category='Venous Disease',
        scene={'type': 'vein-compression', 'title': 'LT POP V TRV', 'state': 'not-compressed', 'thrombus': 'acute', 'labels': False},
        question='Transverse images without and with probe compression are shown. Tap the vessel that should collapse with compression but does not.',
        caption='Transverse popliteal vessels, without and with compression',
        targets=[frac(30 + 165, 410, 80, 70), frac(530 + 165, 410, 80, 70)],
        hint='Normal veins collapse completely with gentle pressure; arteries do not.',
        explanation='The larger vessel is the popliteal vein. A normal vein collapses completely with gentle transducer pressure; failure to compress, with low-level echoes in the lumen, indicates deep vein thrombosis. The smaller round vessel is the artery, which normally keeps its shape.'))
    r = 5.4 * 70 / 2
    Q.append(dict(
        id='vasc-tap-08', registry='vascular', category='Arterial Disease',
        scene={'type': 'aorta', 'view': 'trans', 'diameter_cm': 5.4, 'thrombus': True, 'calipers': False, 'title': 'AORTA TRV'},
        question='Tap the mural thrombus in this abdominal aortic aneurysm.',
        caption='Transverse abdominal aorta',
        targets=[frac(W / 2 - 0.1 * r, 440 + 0.62 * r, 0.62 * r, 0.32 * r), frac(W / 2 - 0.62 * r, 440 + 0.1 * r, 0.3 * r, 0.5 * r)],
        hint='Thrombus is the mid-grey material lining the wall around the dark flow channel.',
        explanation='The low to mid-level echoes lining the aneurysm wall are mural thrombus; the dark eccentric channel is the flowing lumen. The aneurysm diameter is always measured outer wall to outer wall, including the thrombus, not just the flow channel.'))
    sp9 = {'type': 'duplex', 'title': 'LT SFA', 'finding': 'normal', 'waveform': 'high-resistance-triphasic', 'psv': 95, 'edv': 0, 'scale': 40, 'cursor_angle': -40}
    gx9, gy9 = gate_point(sp9)
    Q.append(dict(
        id='vasc-tap-09', registry='vascular', category='Physics & Instrumentation',
        scene=sp9,
        question='Before recording velocities in this artery, one setting needs to be corrected. Tap it.',
        caption='Duplex image of the left SFA',
        targets=[frac(gx9, gy9, 58, 50)],
        hint='Velocity is calculated from the Doppler shift and the angle you set.',
        explanation='The angle-correct cursor is not aligned with the vessel walls, so the calculated velocity uses the wrong angle and will be inaccurate. Align the cursor parallel to the walls (flow direction) and keep the Doppler angle at 60 degrees or less.'))
    return Q


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    qs = build()
    for q in qs:
        path = os.path.join(out_dir, q['id'] + '.jpg')
        if q['scene']['type'] == 'phantom-linear':
            tmp = path + '.png'
            spi_sim._phantom(tmp, 'linear')
            from PIL import Image
            Image.open(tmp).convert('RGB').save(path, quality=84, optimize=True)
            os.remove(tmp)
        else:
            render(q['scene'], path)
        print('wrote', q['id'])
    json.dump(qs, open(os.path.join(out_dir, 'hotspots.json'), 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1])
