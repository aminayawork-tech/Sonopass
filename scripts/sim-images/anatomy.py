#!/usr/bin/env python3
"""Simulated abdominal and OB/GYN ultrasound scenes (original, drawn in code).

Scene types (see SPEC.md):
  abd-organ: organ = gallbladder | liver | kidney | spleen | bladder | morison, with a finding
  ob:        view  = early-pregnancy | fetal-head | placenta | ovary | uterus | cervix | twins, with a finding
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spi_sim import W, H, RNG, arrow, bmode, ellipse, font, grid, header, sector_mask, speckle, to_rgb  # noqa: E402
from realism import render as _physics_render, atten_from_echo, body_wall  # noqa: E402


def _render(echo, probe, atten=None, **kw):
    """B-mode image formed along the beams (see realism.py), with a body wall in the near field."""
    echo = body_wall(echo, probe)
    g, _ = _physics_render(echo, atten if atten is not None else atten_from_echo(echo), probe, **kw)
    return g


def _save(rgb, out, draw=None):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    if draw:
        draw(ImageDraw.Draw(im))
    im.convert('RGB').save(out, quality=86, optimize=True, progressive=True)


def _field(probe='curved'):
    h, w = H, W
    if probe == 'endo':
        return sector_mask(h, w, (w / 2, 40), 30, 720, 62)
    if probe == 'linear':
        y, x = grid(h, w)
        m = (x >= 180) & (x <= w - 180) & (y >= 80) & (y <= 720)
        return m, np.clip((y - 80) / 640, 0, 1)
    return sector_mask(h, w, (w / 2, -200), 270, 880, 34)


def _soft_tissue(h, w, base=0.95):
    return np.full((h, w), base, np.float32) + 0.5 * (speckle(h, w, 14) - 0.3)


def _blob(h, w, cx, cy, rx, ry, rot=0.0, wob=0.08, seed_blur=22):
    """Irregular, organic-looking shape: an ellipse with a wobbly edge. Returns the ellipse field."""
    return ellipse(h, w, cx, cy, rx, ry, rot) + wob * (speckle(h, w, seed_blur) - 0.3) / 0.3


def _shadow(echo, x, y, cx, top, half, strength=0.06):
    """Shadows now come from attenuation in the renderer; kept so scene code reads naturally."""
    return echo


def _calipers(d, p0, p1, label=None, at=None):
    for (px, py) in (p0, p1):
        d.line([(px - 10, py), (px + 10, py)], fill=(255, 214, 0), width=3)
        d.line([(px, py - 10), (px, py + 10)], fill=(255, 214, 0), width=3)
    d.line([p0, p1], fill=(255, 214, 0), width=1)
    if label:
        d.text(at or (p1[0] + 14, p1[1] - 12), label, fill=(255, 214, 0), font=font(22))


# ---------------- abdomen ----------------

def abd_organ(spec, out):
    h, w = H, W
    organ = spec.get('organ', 'gallbladder')
    f = spec.get('finding', 'normal')
    m, depth = _field(spec.get('probe', 'curved'))
    y, x = grid(h, w)
    echo = _soft_tissue(h, w)
    liver = _blob(h, w, w / 2 - 60, 420, 420, 300, 0.1, 0.05) < 1
    echo = np.where(liver, 0.8 + 0.08 * (speckle(h, w, 20) - 0.3), echo)
    marks = []
    if organ == 'gallbladder':
        gb = _blob(h, w, w / 2 + 20, 400, 190, 85, -0.15, 0.03, 30)
        lumen = gb < 1
        wall = (gb >= 1) & (gb < (1.45 if f == 'wall-thickening' else 1.12))
        echo = np.where(wall, 1.5, echo)
        if f == 'wall-thickening':
            echo = np.where(wall & (gb > 1.12) & (gb < 1.3), 0.35 + 0.25 * speckle(h, w, 2), echo)   # oedematous middle layer
            peri = (_blob(h, w, w / 2 + 20, 330, 210, 60, -0.15, 0.06, 12) < 1) & (gb >= 1.45) & (y < 360)
            echo = np.where(peri, 0.05, echo)                                                          # pericholecystic fluid
        echo = np.where(lumen, 0.03, echo)
        if f == 'stones':
            for k, (sx, sy, r) in enumerate(((w / 2 + 40, 455, 20), (w / 2 + 85, 462, 16), (w / 2 - 5, 458, 15))):
                echo = np.where(ellipse(h, w, sx, sy, r, r * 0.8) < 1, 3.0, echo)
                echo = _shadow(echo, x, y, sx, sy + r * 0.8, r * 0.9)
        if f == 'sludge':
            sl = lumen & (y > 420 + 8 * np.sin(x / 50))
            echo = np.where(sl, 0.45 + 0.2 * speckle(h, w, 3), echo)
        if f == 'polyp':
            echo = np.where(ellipse(h, w, w / 2 + 40, 340, 16, 13) < 1, 1.5, echo)       # on the non-dependent wall, no shadow
        if f == 'wes':
            echo = np.where(wall, 1.7, echo)                                                    # W: wall
            echo = np.where((gb < 1) & (gb >= 0.84), 0.03, echo)                               # thin line of bile
            arc = (gb < 0.84) & (gb >= 0.74) & (y < 400)
            echo = np.where(arc, 2.9, echo)                                                     # E: echo of the stones
            echo = np.where((gb < 0.74), 0.6, echo)                                             # S: shadowed
    elif organ == 'liver':
        if f == 'cyst':
            c = ellipse(h, w, w / 2 - 20, 430, 70, 62)
            echo = np.where(c < 1, 0.02, echo)
        if f == 'hemangioma':
            echo = np.where(_blob(h, w, w / 2 + 30, 440, 62, 54, 0, 0.04, 6) < 1, 1.9, echo)
        if f == 'metastases':
            for (cx, cy, r) in ((w / 2 - 120, 380, 44), (w / 2 + 70, 330, 36), (w / 2 + 20, 520, 50), (w / 2 + 170, 470, 30)):
                e = ellipse(h, w, cx, cy, r, r)
                echo = np.where(e < 1, 1.35, echo)
                echo = np.where(e < 0.45, 0.65, echo)
                echo = np.where((e >= 1) & (e < 1.35), 0.2, echo)                    # hypoechoic halo (target)
        if f == 'fatty':
            echo = np.where(liver, 1.6 + 0.1 * (speckle(h, w, 20) - 0.3), echo)
        if f == 'cirrhosis':
            small = _blob(h, w, w / 2 - 60, 420, 300, 230, 0.1, 0.22, 10) < 1
            echo = np.where(liver & ~small, 0.04, echo)                               # ascites around a small nodular liver
            echo = np.where(small, 0.95 + 0.35 * (speckle(h, w, 6) - 0.3), echo)
    elif organ == 'kidney':
        k = _blob(h, w, w / 2, 450, 250, 120, 0.15, 0.04, 26)
        echo = np.where((k >= 1) & (k < 1.3), 1.35, echo)                             # perirenal fat
        echo = np.where(k < 1, 0.62, echo)                                            # cortex
        sinus = k < 0.38
        echo = np.where(sinus, 1.55, echo)
        if f == 'hydronephrosis':
            for ang in (-0.9, -0.3, 0.3, 0.9, 0):
                cal = ellipse(h, w, w / 2 + 120 * math.sin(ang), 450 + 45 * math.cos(ang) - 30, 38, 26, ang)
                echo = np.where(cal < 1, 0.03, echo)
            echo = np.where(ellipse(h, w, w / 2, 470, 90, 40, 0.15) < 1, 0.03, echo)    # dilated pelvis
        if f == 'stone':
            echo = np.where(ellipse(h, w, w / 2 + 40, 440, 18, 14) < 1, 3.2, echo)
            echo = _shadow(echo, x, y, w / 2 + 40, 454, 17)
        if f == 'cyst':
            echo = np.where(ellipse(h, w, w / 2 - 170, 420, 62, 58) < 1, 0.02, echo)
        if f == 'angiomyolipoma':
            echo = np.where(_blob(h, w, w / 2 - 165, 420, 30, 26, 0, 0.05, 5) < 1, 2.3, echo)       # very bright, no shadow
        if f == 'mass':
            echo = np.where(_blob(h, w, w / 2 - 150, 440, 80, 70, 0, 0.1, 8) < 1, 0.75 + 0.3 * (speckle(h, w, 4) - 0.3), echo)
    elif organ == 'spleen':
        L = 330 if f == 'splenomegaly' else 230
        sp = _blob(h, w, w / 2, 430, L, 130, -0.2, 0.03, 30)
        echo = 0.55 + 0.35 * (speckle(h, w, 14) - 0.3)
        echo = np.where(np.abs(y - (300 + 0.0007 * (x - w / 2) ** 2)) < 8, 1.8, echo)           # diaphragm
        echo = np.where(sp < 1, 1.05 + 0.05 * (speckle(h, w, 20) - 0.3), echo)
        echo = np.where((sp >= 1) & (sp < 1.07), 1.6, echo)                                      # capsule
        marks.append(('len', (w / 2 - (330 if f == 'splenomegaly' else 230) * 0.97, 470), (w / 2 + (330 if f == 'splenomegaly' else 230) * 0.97, 390), spec.get('length_label')))
    elif organ == 'bladder':
        b = _blob(h, w, w / 2, 400, 230, 170, 0, 0.03, 30)
        echo = np.where(b < 1, 0.02, echo)
        thick = f == 'wall-thickening'
        echo = np.where((b >= 1) & (b < (1.35 if thick else 1.1)), 1.3, echo)
        if f == 'stone':
            echo = np.where(ellipse(h, w, w / 2 + 30, 548, 22, 18) < 1, 3.0, echo)
            echo = _shadow(echo, x, y, w / 2 + 30, 566, 20)
        if f == 'debris':
            echo = np.where((b < 1) & (y > 500), 0.4 + 0.2 * speckle(h, w, 3), echo)
    elif organ == 'morison':
        k = _blob(h, w, w / 2 + 110, 540, 230, 110, -0.25, 0.04, 26)
        echo = np.where(k < 1, 0.62, echo)
        echo = np.where(k < 0.38, 1.5, echo)
        if f == 'free-fluid':
            stripe = (k >= 1) & (k < 1.45) & (y < 560) & (x < w / 2 + 300)
            echo = np.where(stripe, 0.03, echo)
    att = atten_from_echo(echo)
    if organ == 'liver' and f == 'fatty':
        att = np.where(liver, 2.4, att)                                                   # poor penetration
    g = _render(echo, spec.get('probe', 'curved'), att, seed=hash(spec.get('title', '')) % 1000)
    rgb = to_rgb(g).astype(np.float32)
    if organ == 'kidney' and f == 'stone' and spec.get('twinkle'):
        from spi_sim import velocity_color
        col = (np.abs(x - (w / 2 + 40)) < 16) & (y > 432) & (y < 640)
        rnd = RNG.random((h, w))
        tw = col & (rnd > 0.45)
        rgb = np.where(tw[..., None], velocity_color((RNG.random((h, w)) * 2 - 1) * 60, 25), rgb)

    def draw(d):
        header(d, spec.get('title', ''), 'Curved  4.0 MHz', ())
        for i, r in enumerate(spec.get('readout', [])):
            d.text((22, 58 + 30 * i), r, fill=(255, 214, 0), font=font(22))
        for mk in marks:
            if mk[0] == 'len':
                _calipers(d, mk[1], mk[2], mk[3])
        for a in spec.get('arrows', []):
            ax, ay = a[0] * W, a[1] * H
            arrow(d, (ax - 70, ay - 60), (ax - 8, ay - 6))
    _save(rgb, out, draw)


# ---------------- OB/GYN ----------------

def ob(spec, out):
    h, w = H, W
    view = spec.get('view', 'early-pregnancy')
    f = spec.get('finding', 'normal')
    endo = view in ('early-pregnancy', 'ovary', 'uterus', 'cervix') and spec.get('probe', 'endo') == 'endo'
    m, depth = _field('endo' if endo else 'curved')
    y, x = grid(h, w)
    echo = _soft_tissue(h, w, 0.9)
    cal = []
    if view in ('early-pregnancy', 'uterus'):
        ut = _blob(h, w, w / 2, 380, 330, 210, 0.05, 0.03, 30)
        echo = np.where(ut < 1, 0.78 + 0.1 * (speckle(h, w, 10) - 0.3), echo)
        endom = _blob(h, w, w / 2, 380, 250, 32 if f != 'thick-endometrium' else 60, 0.05, 0.02, 30)
        echo = np.where(endom < 1, 1.35, echo)
    if view == 'early-pregnancy':
        if f != 'ectopic':
            gs = ellipse(h, w, w / 2 + 20, 375, 120, 88)
            echo = np.where((gs >= 1) & (gs < 1.35), 1.7, echo)                   # bright decidual ring
            if f in ('normal', 'yolk-sac', 'embryo', 'subchorionic'):
                echo = np.where(gs < 1, 0.03, echo)
            if f == 'anembryonic':
                gs2 = ellipse(h, w, w / 2 + 20, 375, 170, 120)
                echo = np.where((gs2 >= 1) & (gs2 < 1.25), 1.7, echo)
                echo = np.where(gs2 < 1, 0.03, echo)
                cal.append(((w / 2 - 150, 375), (w / 2 + 190, 375), spec.get('label', 'MSD')))
            if f in ('yolk-sac', 'embryo', 'subchorionic'):
                ys = ellipse(h, w, w / 2 - 30, 360, 22, 22)
                echo = np.where(np.abs(ys - 1) < 0.25, 1.9, echo)
            if f in ('embryo', 'subchorionic'):
                emb = ellipse(h, w, w / 2 + 45, 395, 46, 18, 0.2) < 1
                echo = np.where(emb, 1.1, echo)
            if f == 'embryo':
                cal.append(((w / 2 + 2, 384), (w / 2 + 89, 408), spec.get('label', 'CRL')))
            if f == 'subchorionic':
                echo = np.where((_blob(h, w, w / 2 - 120, 330, 80, 30, 0.4, 0.05, 6) < 1) & ~(gs < 1.35), 0.12, echo)
        else:
            ring = ellipse(h, w, w / 2 + 300, 560, 45, 38)
            echo = np.where(m & (np.abs(ring - 1) < 0.35), 1.6, echo)               # adnexal tubal ring
            echo = np.where(ring < 0.6, 0.05, echo)
            echo = np.where(_blob(h, w, w / 2 - 170, 610, 170, 45, 0.1, 0.12, 8) < 1, 0.05, echo)     # free fluid in the cul-de-sac
    if view == 'uterus':
        if f == 'fibroid':
            fb = ellipse(h, w, w / 2 + 140, 300, 90, 80)
            echo = np.where(fb < 1, 0.5 + 0.35 * (speckle(h, w, 4) - 0.3), echo)
            for sx in (w / 2 + 52, w / 2 + 228):
                echo = np.where((np.abs(x - sx) < 5) & (y > 300), echo * 0.35, echo)
        if f == 'iud':
            echo = np.where((np.abs(y - 380 - 0.02 * (x - w / 2)) < 6) & (np.abs(x - w / 2) < 150), 3.0, echo)
            echo = np.where((np.abs(x - w / 2) < 150) & (y > 386), echo * 0.45, echo)
        if f == 'thick-endometrium':
            cal.append(((w / 2, 320), (w / 2, 440), spec.get('label', 'ET')))
    if view == 'ovary':
        ov = _blob(h, w, w / 2, 400, 180, 140, 0.1, 0.04, 26)
        echo = np.where(ov < 1, 0.8, echo)
        if f == 'normal':
            for (cx, cy, r) in ((w / 2 - 60, 380, 22), (w / 2 + 50, 430, 18)):
                echo = np.where(ellipse(h, w, cx, cy, r, r) < 1, 0.03, echo)
        if f == 'simple-cyst':
            c = ellipse(h, w, w / 2, 400, 120, 105)
            echo = np.where(c < 1, 0.02, echo)
        if f == 'hemorrhagic':
            c = ellipse(h, w, w / 2, 400, 120, 105) < 1
            n1 = speckle(h, w, 5)
            z = (n1 - n1.mean()) / n1.std()
            lace = (np.abs(z) < 0.1) | (np.abs(z - 1.1) < 0.08)                           # thin interlacing strands
            echo = np.where(c, np.where(lace, 0.85, 0.04), echo)
        if f == 'endometrioma':
            c = ellipse(h, w, w / 2, 400, 120, 105) < 1
            echo = np.where(c, 0.42 + 0.06 * speckle(h, w, 2), echo)                 # uniform low-level "ground glass"
        if f == 'dermoid':
            c = ellipse(h, w, w / 2, 400, 125, 110) < 1
            echo = np.where(c, 0.25, echo)
            plug = ellipse(h, w, w / 2 - 10, 360, 60, 50) < 1
            echo = np.where(plug, 2.4, echo)
            echo = _shadow(echo, x, y, w / 2 - 10, 405, 55, 0.08)                     # "tip of the iceberg"
            echo = np.where(c & (np.abs(y - 450 - 6 * np.sin(x / 7)) < 3) & (np.abs(x - w / 2) < 100), 1.8, echo)
        if f == 'polycystic':
            for k in range(13):
                a = 2 * math.pi * k / 13
                echo = np.where(ellipse(h, w, w / 2 + 145 * math.cos(a), 400 + 110 * math.sin(a), 18, 16) < 1, 0.03, echo)
            echo = np.where(ellipse(h, w, w / 2, 400, 95, 70) < 1, 1.15, echo)       # bright central stroma
    if view == 'ovary' and spec.get('label') and f != 'polycystic':
        cal.append(((w / 2 - 118, 400), (w / 2 + 118, 400), spec.get('label')))
    if view == 'cervix':
        cx_ = _blob(h, w, w / 2, 380, 320, 95, -0.1, 0.03, 30)
        echo = np.where(m & (cx_ >= 1) & (cx_ < 1.6), 0.55, echo)
        echo = np.where(cx_ < 1, 1.1 + 0.08 * (speckle(h, w, 10) - 0.3), echo)
        canal = (np.abs(y - (380 - 0.1 * (x - w / 2))) < 5) & (np.abs(x - w / 2) < 230)
        echo = np.where(canal, 1.7, echo)
        if f == 'funneling':
            fun = ellipse(h, w, w / 2 + 230, 360, 110, 60) < 1
            echo = np.where(fun, 0.03, echo)
        cal.append(((w / 2 - 230, 403), (w / 2 + (120 if f == 'funneling' else 230), 357), spec.get('label', 'CL')))
    if view == 'fetal-head':
        th = np.arctan2(y - 400, x - w / 2)
        r_norm = np.sqrt(((x - w / 2) / 230) ** 2 + ((y - 400) / 190) ** 2)
        if f == 'lemon':
            dent = 0.09 * (np.exp(-((th + 2.2) / 0.28) ** 2) + np.exp(-((th + 0.94) / 0.28) ** 2))
            r_norm = r_norm / (1 - dent)
        skull = r_norm ** 2
        echo = np.where(skull < 1, 0.55, echo)
        echo = np.where(np.abs(skull - 1) < 0.08, 2.2, echo)                         # bright skull that still lets sound through
        echo = np.where((np.abs(x - w / 2) < 3) & (skull < 0.95), 1.6, echo)          # midline falx
        if f == 'ventriculomegaly':
            vent = ellipse(h, w, w / 2 + 90, 390, 95, 55, 0.2) < 1
            echo = np.where(vent, 0.04, echo)
            echo = np.where(ellipse(h, w, w / 2 + 120, 400, 40, 22, 0.2) < 1, 1.6, echo)   # dangling choroid plexus
            cal.append(((w / 2 + 25, 360), (w / 2 + 25, 418), spec.get('label', 'Atrium')))
        if f == 'normal':
            cal.append(((w / 2 - 230, 400), (w / 2 + 226, 400), spec.get('label', 'BPD')))
    if view == 'placenta':
        echo = _soft_tissue(h, w, 0.9)
        ut = ellipse(h, w, w / 2, 360, 300, 230)
        echo = np.where((ut >= 1) & (ut < 1.25), 0.95, echo)                              # myometrium
        echo = np.where(ut < 1, 0.05, echo)                                               # amniotic fluid
        echo = np.where(ellipse(h, w, w / 2 - 40, 320, 120, 90, 0.3) < 1, 0.8, echo)      # fetal part
        echo = np.where(ellipse(h, w, w / 2, 640, 75, 48) < 1, 0.95, echo)                 # cervix
        echo = np.where((np.abs(x - w / 2) < 4) & (y > 600) & (y < 685), 1.7, echo)      # endocervical canal
        band = (ut < 1) & (ut > 0.5)
        pl = band & ((y > 455) if f == 'previa' else (y < 275))
        echo = np.where(pl, 1.45 + 0.35 * (speckle(h, w, 5) - 0.3), echo)
        echo = np.where(pl & (speckle(h, w, 9) > 0.62), 0.35, echo)                        # placental lakes
        if f == 'abruption':
            echo = np.where(_blob(h, w, w / 2 - 230, 210, 110, 40, 0.1, 0.05, 6) < 1, 0.35, echo)
    if view == 'twins':
        for cx_ in (w / 2 - 170, w / 2 + 170):
            echo = np.where(ellipse(h, w, cx_, 400, 150, 170) < 1, 0.05, echo)
        mem = (np.abs(x - w / 2) < (14 if f == 'dichorionic' else 4)) & (y > 250) & (y < 570)
        echo = np.where(mem, 1.6, echo)
        if f == 'dichorionic':
            lam = (np.abs(x - w / 2) < (250 - y) * 0.6) & (y > 200) & (y < 250)
            echo = np.where(lam, 1.6, echo)                                               # lambda (twin peak) sign
    g = _render(echo, 'endo' if endo else 'curved', seed=hash(spec.get('title', '')) % 1000)
    rgb = to_rgb(g).astype(np.float32)

    def draw(d):
        header(d, spec.get('title', ''), 'Endovaginal  7 MHz' if endo else 'Curved  4.0 MHz', ())
        for i, r in enumerate(spec.get('readout', [])):
            d.text((22, 58 + 30 * i), r, fill=(255, 214, 0), font=font(22))
        for p0, p1, lab in cal:
            _calipers(d, p0, p1, lab)
        for a in spec.get('arrows', []):
            ax, ay = a[0] * W, a[1] * H
            arrow(d, (ax - 70, ay - 60), (ax - 8, ay - 6))
    _save(rgb, out, draw)
