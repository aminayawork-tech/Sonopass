#!/usr/bin/env python3
"""Spec-driven simulated ultrasound images (original, drawn in code).

A spec is a small JSON object describing what the image should show; render(spec, path) draws it.
Scene types: spectral, color-long, duplex, vein-compression, bmode-artifact, aorta.
See SCHEMA below for the accepted values.

Usage: python3 scripts/sim-images/scenes.py <specs.json> <out_dir>
   specs.json: [{"id": "...", "scene": {...}}, ...]  ->  <out_dir>/<id>.jpg
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spi_sim import (W, H, RNG, arrow, bmode, colorbar, ellipse, font, grid, header, label,  # noqa: E402
                     rect_mask, sector_mask, speckle, to_rgb, tube, velocity_color, abdomen_echo)

SCHEMA = {
    'spectral.waveform': ['low-resistance', 'high-resistance-triphasic', 'biphasic', 'monophasic-damped', 'tardus-parvus',
                          'stenotic', 'post-stenotic-turbulent', 'venous-phasic', 'venous-continuous', 'venous-pulsatile',
                          'venous-reflux', 'to-and-fro', 'reversed-diastolic', 'steal-partial', 'steal-complete', 'no-flow',
                          'absent-diastolic'],
    'color-long.finding': ['normal', 'aliasing', 'stenosis', 'occlusion', 'thrombus-partial', 'thrombus-occlusive', 'plaque',
                           'aneurysm', 'pseudoaneurysm', 'dissection-flap', 'stent', 'avf', 'flow-reversal'],
    'vein-compression.state': ['compressed', 'not-compressed', 'partial'],
    'bmode-artifact.artifact': ['reverberation', 'comet-tail', 'ring-down', 'mirror-image', 'acoustic-shadow', 'enhancement',
                                'edge-shadow', 'side-lobe', 'slice-thickness', 'speed-error', 'refraction-duplication',
                                'twinkle'],
    'aorta.view': ['long', 'trans'],
}


# ---------------- spectral ----------------

def _wave(kind, t, psv, edv):
    """Velocity (cm/s, + toward) at time t (0..1) of one cycle."""
    g = lambda c, s: np.exp(-((t - c) / s) ** 2)
    dia = lambda: edv * (1 + 0.35 * np.cos(np.pi * t) ** 2 * (t > .5)) * (0.85 + 0.25 * np.exp(-((t - .32) / .12) ** 2)) * (1 - 0.2 * t)
    if kind == 'low-resistance':
        return np.maximum(psv * g(.12, .065), edv * (1.0 + 0.15 * np.cos(2 * np.pi * t)) + psv * .18 * g(.33, .08))
    if kind == 'high-resistance-triphasic':
        return psv * g(.1, .045) - psv * .25 * g(.23, .045) + psv * .12 * g(.35, .06)
    if kind == 'biphasic':
        return psv * g(.11, .055) - psv * .2 * g(.25, .055)
    if kind == 'monophasic-damped':
        return psv * g(.16, .09) + edv * .6
    if kind == 'tardus-parvus':
        return psv * (1 / (1 + np.exp(-(t - .17) / .035))) * np.exp(-np.maximum(t - .3, 0) / .5) + edv * .5
    if kind in ('stenotic', 'post-stenotic-turbulent'):
        return np.maximum(psv * g(.13, .08), edv * (1.0 + 0.15 * np.cos(2 * np.pi * t)) + psv * .12 * g(.35, .1))
    if kind == 'venous-phasic':
        return -(edv + (psv - edv) * (.5 + .5 * np.sin(2 * np.pi * t)))
    if kind == 'venous-continuous':
        return -np.full_like(t, psv)
    if kind == 'venous-pulsatile':
        return -psv * (0.55 + 0.45 * np.cos(2 * np.pi * t * 2)) + psv * .15 * g(.4, .03)
    if kind == 'to-and-fro':
        return psv * g(.15, .07) - edv * g(.55, .16)
    if kind == 'reversed-diastolic':
        return psv * g(.12, .06) - edv * g(.45, .25)
    if kind == 'absent-diastolic':
        return psv * g(.12, .065)
    if kind == 'steal-partial':
        return psv * g(.11, .055) - psv * .55 * g(.24, .045) + edv * g(.45, .2)
    if kind == 'steal-complete':
        return -(psv * g(.12, .06) + edv * g(.4, .2))
    return np.zeros_like(t)


def spectral(spec, out):
    kind = spec.get('waveform', 'low-resistance')
    psv = float(spec.get('psv', 90)); edv = float(spec.get('edv', 25))
    scale = float(spec.get('scale', max(40, abs(psv) * 1.35)))
    venous = kind.startswith('venous')
    baseline = spec.get('baseline') or ('middle' if kind == 'venous-reflux' or spec.get('aliasing') else 'high' if venous or kind == 'steal-complete' else 'low' if kind in ('low-resistance', 'stenotic', 'monophasic-damped', 'tardus-parvus', 'absent-diastolic', 'post-stenotic-turbulent') else 'middle')
    x0, x1, top, bot = 60, W - 120, 150, 720
    base = {'low': bot - 70, 'middle': (top + bot) // 2, 'high': top + 120}[baseline]
    up_px, dn_px = base - top, bot - base
    px_per = (dn_px if venous and kind != 'venous-reflux' else up_px) / scale
    cols = np.arange(x0, x1)
    cycle = 300.0 if not venous else 380.0
    t = ((cols - x0) / cycle) % 1.0
    if kind == 'venous-reflux':
        tt = (cols - x0) / (x1 - x0)
        v = np.where(tt < .35, -psv * .7 * np.exp(-((tt - .18) / .06) ** 2) - 4, np.where(tt < .5, 0, psv * np.exp(-((tt - .5) / .9)) * (tt > .5)))
        v = np.where(tt > .92, 0, v)
    elif kind == 'no-flow':
        v = np.zeros_like(t)
    else:
        v = _wave(kind, t, psv, edv)
    if venous and kind != 'venous-reflux':
        v = v * (1 + 0.04 * RNG.standard_normal(v.shape))
    img = np.zeros((H, W), np.float32)
    turb = kind in ('stenotic', 'post-stenotic-turbulent') or spec.get('broadening')
    aliasing = spec.get('aliasing', False)
    for i, c in enumerate(cols):
        vv = v[i]
        if abs(vv) < 0.5:
            continue
        segs = []
        if aliasing and vv > scale:
            segs.append((top, base, 1))
            over = (vv - scale) * px_per
            segs.append((bot - over, bot, 1))
        elif vv >= 0:
            segs.append((base - vv * px_per, base, 1))
        else:
            segs.append((base, base + (-vv) * px_per, -1))
        for a, b, sgn in segs:
            a, b = int(max(top, a)), int(min(bot, b))
            n = b - a
            if n <= 0:
                continue
            k = np.arange(n)
            edge = (k < 7) if sgn > 0 else (k > n - 8)
            fill = np.full(n, 0.12 if not turb else 0.75)
            if venous:
                fill = np.full(n, 0.55)
            col = np.where(edge, 0.95, fill) * (0.55 + 0.6 * RNG.random(n))
            img[a:b, c] = np.maximum(img[a:b, c], np.clip(col, 0, 1))
        if turb and vv > 0:  # broadening fills the window and adds a little below the baseline
            n = int(min(dn_px, 18 + RNG.random() * 14))
            img[base:base + n, c] = np.maximum(img[base:base + n, c], 0.35 * RNG.random(n))
    img = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    rgb = to_rgb(img).astype(np.float32)

    def draw(d):
        d.line([(x0, base), (x1, base)], fill=(150, 150, 150), width=2)
        step = _nice_step((up_px + dn_px) / px_per / 1.6)
        k = -int(dn_px / px_per // step)
        while k * step * px_per <= up_px + 1:
            yy = base - k * step * px_per
            if top - 2 <= yy <= bot + 2:
                d.text((x1 + 16, yy - 11), f'{int(k * step)}', fill=(210, 210, 210), font=font(20))
            k += 1
        d.text((x1 + 10, top - 42), 'cm/s', fill=(170, 170, 170), font=font(20))
        extra = list(spec.get('readout', []))
        if spec.get('angle') is not None:
            extra.append(f"Angle {spec['angle']}°")
        header(d, spec.get('title', ''), 'PW Doppler', ())
        for i, r in enumerate(extra):
            d.text((22, 58 + 30 * i), r, fill=(255, 214, 0), font=font(22))
        for a in spec.get('arrows', []):
            ax, ay = x0 + a[0] * (x1 - x0), top + a[1] * (bot - top)
            arrow(d, (ax - 50, ay + 70), (ax, ay))
    _save(rgb, out, draw)


def _nice_step(scale):
    for s in (10, 20, 25, 50, 100, 200):
        if scale / s <= 6:
            return s
    return 250


# ---------------- vessels in long axis (colour) ----------------

def _linear_bg(h, w, top=80, bottom=700):
    m, depth = rect_mask(h, w, 170, top, w - 170, bottom)
    echo = np.full((h, w), 0.95, np.float32) + 0.25 * speckle(h, w, 6)
    return m, depth, echo


def color_long(spec, out, region=None, rgb_in=None):
    h, w = H, W
    finding = spec.get('finding', 'normal')
    scale = float(spec.get('scale', 40))
    flow = 1 if spec.get('flow', 'right') == 'right' else -1
    toward = float(spec.get('toward', 1))         # +1 shows red, -1 blue
    top, bottom = (80, 700) if region is None else region
    m, depth, echo = _linear_bg(h, w, top, bottom)
    cy = (top + bottom) / 2
    y, x = grid(h, w)
    R = 62 if region is None else 44
    radius = np.full(w, R, np.float32)
    xs = np.arange(w)
    if finding == 'stenosis':
        radius = R * (1 - 0.65 * np.exp(-((xs - w * 0.47) / 55) ** 2))
    if finding == 'aneurysm':
        radius = R * (1 + 0.9 * np.exp(-((xs - w * 0.5) / 120) ** 2))
    dist = np.abs(y - cy) / radius[None, :]
    lumen = dist < 0.92
    wall = (dist >= 0.92) & (dist < 1.12)
    echo = np.where(lumen, 0.04, echo)
    echo = np.where(wall, 1.9, echo)
    plaque = np.zeros((h, w), bool)
    thrombus = np.zeros((h, w), bool)
    if finding in ('plaque', 'stenosis'):
        plaque = lumen & (y < cy - R * 0.35 * (1 if finding == 'plaque' else 0.2)) & (np.abs(x - w * 0.47) < 120) & (y - (cy - R) < 26 + 30 * np.exp(-((x - w * .47) / 70) ** 2))
        if finding == 'stenosis':
            plaque = lumen & (np.abs(y - cy) > radius[None, :] * 0.0) & (dist > 0.0) & ~(np.abs(y - cy) < radius[None, :] * 0.92) & (np.abs(x - w * 0.47) < 140)
        echo = np.where(plaque, 1.3, echo)
    if finding == 'stenosis':                      # plaque filling the narrowed segment
        outer = np.abs(y - cy) / R
        pl = (outer < 0.92) & (dist >= 0.92)
        echo = np.where(pl, 1.15 + 0.4 * speckle(h, w, 2), echo)
    if finding in ('thrombus-partial', 'thrombus-occlusive'):
        if finding == 'thrombus-occlusive':
            thrombus = lumen.copy()
        else:
            wob = 22 * (speckle(h, w, 25)[0:1, :] - 0.3) / 0.3
            edge = cy + R * 0.92 - (R * 1.15) * np.exp(-((x - w * 0.5) / 170) ** 4) + wob
            thrombus = lumen & (y > edge)
        echo = np.where(thrombus, 0.32 + 0.3 * speckle(h, w, 3), echo)
    if finding == 'occlusion':
        occ = lumen & (x > w * 0.5)
        echo = np.where(occ, 0.3 + 0.3 * speckle(h, w, 3), echo)
    if finding == 'dissection-flap':
        flap = np.abs(y - (cy - 6 + 8 * np.sin(x / 60))) < 3
        echo = np.where(flap & lumen, 1.8, echo)
    if finding == 'stent':
        st = (np.abs(dist - 0.86) < 0.05) & ((x // 18 + (y // 18)) % 2 == 0)
        echo = np.where(st, 2.2, echo)
    g = bmode(h, w, m, depth, echo, atten=0.35)
    rgb = to_rgb(g).astype(np.float32) if rgb_in is None else np.where(m[..., None], to_rgb(g).astype(np.float32), rgb_in)
    # flow velocities
    bx0, bx1, by0, by1 = 290, w - 290, top + 70, bottom - 70
    box = (x >= bx0 + (y - by0) * 0.35) & (x <= bx1 + (y - by0) * 0.35) & (y >= by0) & (y <= by1)
    vmax = float(spec.get('vmax', scale * 0.75))
    v = toward * vmax * (1 - np.clip(dist, 0, 1) ** 2)
    if finding == 'stenosis':
        throat = np.exp(-((x - w * 0.47) / 70) ** 2)
        jet = np.exp(-((x - (w * 0.47 + 120)) / 110) ** 2) * (x > w * 0.47)
        sp = speckle(h, w, 3)
        v = v + toward * scale * (1.4 * throat + 1.2 * jet) * (1 - 0.3 * np.clip(dist, 0, 1)) + scale * 2.2 * jet * (sp - sp.mean())
    if finding == 'aliasing':
        v = v * 1.6
    if finding == 'flow-reversal':
        v = -v
    flowing = lumen & ~plaque & ~thrombus
    if finding == 'occlusion':
        flowing &= x < w * 0.5 - 6
    if finding == 'thrombus-occlusive':
        flowing &= np.zeros_like(flowing)
    if finding == 'aneurysm':
        swirl = np.sign(y - cy) * (np.abs(x - w * .5) < 170) * 0.9
        v = np.where(np.abs(x - w * .5) < 170, toward * vmax * 0.6 * (0.3 + swirl), v)
    if finding == 'dissection-flap':
        v = np.where(y < cy - 6 + 8 * np.sin(x / 60), v * 0.55, v)     # slower false lumen
    col = velocity_color(v, scale)
    rgb = np.where((flowing & box)[..., None], col, rgb)
    if finding == 'dissection-flap':
        fl = (np.abs(y - (cy - 6 + 8 * np.sin(x / 60))) < 3) & lumen & m
        rgb = np.where(fl[..., None], np.float32(235), rgb)
    if finding == 'pseudoaneurysm':
        sac = ellipse(h, w, w * 0.52, cy - R - 95, 85, 70) < 1
        neck = (np.abs(x - w * 0.52) < 9) & (y < cy - R * 0.8) & (y > cy - R - 30)
        yinyang = np.where(x < w * 0.52, scale * 0.7, -scale * 0.7) * (1 - ellipse(h, w, w * 0.52, cy - R - 95, 85, 70))
        rgb = np.where((sac & box)[..., None], velocity_color(yinyang, scale), rgb)
        rgb = np.where((neck)[..., None], velocity_color(np.full((h, w), scale * 0.95), scale * 0.9), rgb)
    if finding == 'avf':
        vein = (np.abs(y - (cy - 160)) < 40) & m
        rgb = np.where(vein[..., None], 0.0, rgb)
        mos = velocity_color(scale * 3 * (speckle(h, w, 4) - 0.35), scale)
        conn = (np.abs(x - w * 0.5) < 30) & (y > cy - 160) & (y < cy)
        rgb = np.where(((vein | conn) & box)[..., None], mos, rgb)

    def draw(d):
        sh = (by1 - by0) * 0.35
        d.polygon([(bx0, by0), (bx1, by0), (bx1 + sh, by1), (bx0 + sh, by1)], outline=(230, 230, 230))
        if region is None:
            header(d, spec.get('title', ''), 'Linear  7.5 MHz', ())
            for i, r in enumerate(spec.get('readout', [])):
                d.text((22, 58 + 30 * i), r, fill=(255, 214, 0), font=font(22))
            colorbar(d, W - 100, 250, 240, f'{scale:g} cm/s')
    if region is not None:
        return rgb, draw
    _save(rgb, out, draw)


def gate_point(spec):
    """Centre of the sample gate in the duplex image (pixels). gate_pos: 0 = mid-stream, 1 = on the far wall."""
    gy = 220 + float(spec.get('gate_pos', 0)) * 44 * 0.95
    return W // 2 + (gy - 70) * 0.2, gy


def duplex(spec, out):
    """Colour image on top, spectral trace below."""
    tmp = out + '.spec.png'
    s2 = dict(spec)
    s2['title'] = ''
    s2['scale'] = float(spec.get('spectral_scale', max(40, abs(float(spec.get('psv', 90))) * 1.35)))
    s2['readout'] = []
    s2['angle'] = None
    spectral(s2, tmp)
    spec_img = np.asarray(Image.open(tmp).convert('RGB')).astype(np.float32)
    os.remove(tmp)
    rgb = np.zeros((H, W, 3), np.float32)
    rgb, draw_top = color_long({**spec, 'finding': spec.get('finding', 'normal')}, None, region=(60, 380), rgb_in=rgb)
    lower = np.asarray(Image.fromarray(spec_img.astype(np.uint8)).crop((0, 130, W, H)).resize((W, H - 392))).astype(np.float32)
    rgb[392:] = lower

    def draw(d):
        draw_top(d)
        header(d, spec.get('title', ''), 'Duplex  Linear', ())
        for i, r in enumerate(spec.get('readout', [])):
            d.text((22, 58 + 30 * i), r, fill=(255, 214, 0), font=font(22))
        gxp, gyp = gate_point(spec)
        d.line([(W // 2, 70), (W // 2 + 60, 370)], fill=(255, 255, 255), width=2)             # Doppler line
        d.line([(gxp - 12, gyp - 10), (gxp + 12, gyp - 10)], fill=(0, 255, 120), width=4)      # sample gate
        d.line([(gxp - 12, gyp + 10), (gxp + 12, gyp + 10)], fill=(0, 255, 120), width=4)
        ang = math.radians(float(spec.get('cursor_angle', 0)))                                  # angle-correct cursor
        dx, dy = 46 * math.cos(ang), -46 * math.sin(ang)
        d.line([(gxp - dx, gyp - dy), (gxp + dx, gyp + dy)], fill=(255, 214, 0), width=3)
    _save(rgb, out, draw)


# ---------------- vein compression (transverse) ----------------

def vein_compression(spec, out):
    h, w = H, W
    state = spec.get('state', 'compressed')
    thrombus = spec.get('thrombus', 'none')
    rgb = np.zeros((h, w, 3), np.float32)
    panels = [('Without compression', False), ('With compression', True)]
    for i, (_, pressed) in enumerate(panels):
        x0 = 30 + i * 500
        m, depth = rect_mask(h, w, x0, 110, x0 + 460, 690)
        echo = np.full((h, w), 0.95, np.float32) + 0.25 * speckle(h, w, 6)
        art = ellipse(h, w, x0 + 300, 400, 42, 42)
        squash = 1.0
        if pressed:
            squash = {'compressed': 0.06, 'partial': 0.5, 'not-compressed': 0.97}[state]
        vein = ellipse(h, w, x0 + 165, 410 + (1 - squash) * 20, 72, 60 * squash + 1)
        echo = np.where(art < 1, 0.04, echo)
        echo = np.where(np.abs(art - 1) < 0.12, 1.8, echo)
        echo = np.where(vein < 1, 0.05, echo)
        echo = np.where(np.abs(vein - 1) < 0.1, 1.4, echo)
        if thrombus != 'none' and squash > 0.3:
            thr = vein < (0.85 if thrombus == 'acute' else 0.7)
            echo = np.where(thr, (0.25 if thrombus == 'acute' else 0.85) + 0.25 * speckle(h, w, 3), echo)
        if pressed:  # the probe flattens the near field
            echo = np.where((np.abs(grid(h, w)[1] - (x0 + 230)) < 230) & (grid(h, w)[0] < 140), 1.1, echo)
        g = bmode(h, w, m, depth, echo, atten=0.35)
        rgb = np.where(m[..., None], to_rgb(g).astype(np.float32), rgb)

    def draw(d):
        header(d, spec.get('title', ''), 'Linear  9 MHz', ())
        for i, (t, _) in enumerate(panels):
            d.text((40 + i * 500, 70), t, fill=(235, 235, 235), font=font(22))
        if spec.get('labels', True):
            for i in range(2):
                d.text((30 + i * 500 + 290, 330), 'A', fill=(255, 214, 0), font=font(26))
                d.text((30 + i * 500 + 150, 320), 'V', fill=(255, 214, 0), font=font(26))
    _save(rgb, out, draw)


# ---------------- B-mode artifacts ----------------

def bmode_artifact(spec, out):
    h, w = H, W
    art = spec.get('artifact', 'reverberation')
    probe = spec.get('probe', 'curved')
    y, x = grid(h, w)
    if probe == 'linear':
        m, depth = rect_mask(h, w, 180, 80, w - 180, 720)
    elif probe == 'phased':
        m, depth = sector_mask(h, w, (w / 2, 60), 10, 700, 38)
    else:
        m, depth = sector_mask(h, w, (w / 2, -200), 270, 880, 34)
    echo, org = abdomen_echo(h, w, w / 2, 470, 330, 260)
    extra_draw = []
    if probe == 'linear' and art == 'reverberation':
        echo = np.full((h, w), 0.95, np.float32) + 0.25 * speckle(h, w, 6)
        lum = np.abs(y - 400) < 95
        echo = np.where(lum, 0.04, echo)
        echo = np.where((np.abs(y - 400) >= 95) & (np.abs(y - 400) < 108), 1.9, echo)
        sup = np.abs(y - 150) < 8                                     # bright superficial interface
        echo = np.where(sup, 2.3, echo)
        for k, yy in enumerate((345, 410, 475)):                      # equally spaced, fading with depth
            band = lum & (np.abs(y - yy) < 5)
            echo = np.where(band, 2.4 - k * 0.55, echo)
    elif art == 'reverberation':
        for k in range(6):
            band = np.abs(y - (180 + k * 70)) < 6
            echo = np.where(band & (np.abs(x - w / 2) < 170), 2.2 - k * 0.28, echo)
        echo = np.where((y > 180) & (np.abs(x - w / 2) < 170) & (y < 560), echo * 0.6, echo)
    elif art in ('comet-tail', 'ring-down'):
        cx = w / 2 + 30
        tail = (np.abs(x - cx) < (5 if art == 'comet-tail' else 9)) & (y > 330) & (y < 330 + (210 if art == 'comet-tail' else 360))
        echo = np.where(tail, 2.4 - (y - 330) / (260 if art == 'comet-tail' else 420), echo)
        if art == 'comet-tail':
            echo = np.where(ellipse(h, w, w / 2 + 30, 300, 120, 70) < 1, 0.05, echo)   # gallbladder with a bright wall focus
    elif art == 'mirror-image':
        dia = np.abs(y - (430 + 0.0004 * (x - w / 2) ** 2)) < 9
        echo = np.where(dia, 2.6, echo)
        les = ellipse(h, w, w / 2 - 40, 330, 55, 45) < 1
        mir = ellipse(h, w, w / 2 - 40, 560, 55, 45) < 1
        echo = np.where(les | mir, 1.9, echo)
    elif art in ('acoustic-shadow', 'twinkle'):
        gb = ellipse(h, w, w / 2, 330, 160, 90) < 1
        echo = np.where(gb, 0.04, echo)
        stone = ellipse(h, w, w / 2 + 20, 385, 30, 22) < 1
        echo = np.where(stone, 3.0, echo)
        sh = (np.abs(x - (w / 2 + 20)) < 28) & (y > 405)
        echo = np.where(sh, 0.06, echo)
    elif art == 'enhancement':
        cyst = ellipse(h, w, w / 2, 360, 90, 75) < 1
        echo = np.where(cyst, 0.03, echo)
        enh = (np.abs(x - w / 2) < 80) & (y > 435)
        echo = np.where(enh, echo * 1.9, echo)
    elif art == 'edge-shadow':
        cyst = ellipse(h, w, w / 2, 360, 110, 90)
        echo = np.where(cyst < 1, 0.03, echo)
        for s in (-1, 1):
            band = (np.abs(x - (w / 2 + s * 108)) < 10) & (y > 360)
            echo = np.where(band, 0.05, echo)
    elif art == 'side-lobe':
        gb = ellipse(h, w, w / 2, 360, 180, 100) < 1
        echo = np.where(gb, 0.04, echo)
        haze = gb & (ellipse(h, w, w / 2 + 120, 360, 80, 60) < 1)
        echo = np.where(haze, 0.6 + 0.3 * speckle(h, w, 3), echo)
    elif art == 'slice-thickness':
        cyst = ellipse(h, w, w / 2, 380, 130, 90) < 1
        echo = np.where(cyst, 0.03, echo)
        lay = cyst & (y > 380 + 40)
        echo = np.where(lay, 0.35 + 0.2 * speckle(h, w, 3), echo)
    elif art == 'speed-error':
        dia = np.abs(y - (470 + np.where(np.abs(x - w / 2) < 90, 28, 0))) < 8
        echo = np.where(dia, 2.6, echo)
        fat = ellipse(h, w, w / 2, 320, 90, 60) < 1
        echo = np.where(fat, 1.5, echo)
    elif art == 'refraction-duplication':
        for dx in (-55, 55):
            echo = np.where(ellipse(h, w, w / 2 + dx, 470, 40, 34) < 1, 0.05, echo)
            echo = np.where(np.abs(ellipse(h, w, w / 2 + dx, 470, 40, 34) - 1) < 0.15, 1.5, echo)
    g = bmode(h, w, m, depth, echo, atten=0.5)
    rgb = to_rgb(g).astype(np.float32)
    if art == 'twinkle':
        tw = (np.abs(x - (w / 2 + 20)) < 30) & (y > 360) & (y < 600)
        noise = RNG.random((h, w)) > 0.5
        rgb = np.where((tw & noise)[..., None], velocity_color(30 * (RNG.random((h, w)) * 2 - 1) * 2, 25), rgb)

    def draw(d):
        header(d, spec.get('title', ''), {'linear': 'Linear', 'phased': 'Phased', 'curved': 'Curved'}[probe] + '  4.0 MHz', ())
        for a in spec.get('arrows', []):
            ax, ay = a[0] * W, a[1] * H
            arrow(d, (ax - 70, ay - 60), (ax - 8, ay - 6))
    _save(rgb, out, draw)


# ---------------- aorta ----------------

def aorta(spec, out):
    h, w = H, W
    view = spec.get('view', 'long')
    diam = float(spec.get('diameter_cm', 2.0))
    px_cm = 70.0
    thrombus = spec.get('thrombus', False)
    m, depth = sector_mask(h, w, (w / 2, -200), 270, 880, 34)
    y, x = grid(h, w)
    echo = np.full((h, w), 0.95, np.float32) + 0.5 * (speckle(h, w, 14) - 0.3)
    r = diam * px_cm / 2
    cy = 440
    if view == 'long':
        bulge = np.exp(-((x - w / 2) / 150) ** 2) if diam > 3 else 0
        rad = (1.0 * px_cm) * (1 - bulge) + r * bulge if diam > 3 else np.full_like(x, r)
        dist = np.abs(y - cy) / rad
    else:
        dist = np.sqrt(ellipse(h, w, w / 2, cy, r, r))
    lumen = dist < 1.0
    wall_px = 9.0 / (r if view == 'trans' else 70.0)
    echo = np.where(lumen, 0.04, echo)
    echo = np.where((dist >= 1.0) & (dist < 1.0 + wall_px), 1.8, echo)
    if thrombus:
        if view == 'trans':
            flow = ellipse(h, w, w / 2 + 0.12 * r, cy - 0.22 * r, 0.6 * r, 0.58 * r) < 1   # eccentric flow channel
        else:
            flow = np.abs(y - (cy - 0.25 * r * bulge)) < (rad * 0.62 if np.ndim(rad) else rad * 0.62)
        thr = lumen & ~flow
        echo = np.where(thr, 0.4 + 0.25 * speckle(h, w, 3), echo)
    spine = (y > cy + r + 70) & (np.abs(x - w / 2) < 70) & (y < cy + r + 100)
    echo = np.where(spine, 2.8, echo)                                                   # vertebral body (shadows)
    from anatomy import _render
    g = _render(echo, 'curved', seed=int(diam * 10))

    def draw(d):
        header(d, spec.get('title', 'AORTA ' + ('SAG' if view == 'long' else 'TRV')), 'Curved  3.5 MHz', ())
        if spec.get('calipers', True):
            ya, yb = cy - r, cy + r
            xc = w / 2
            for yy in (ya, yb):
                d.line([(xc - 10, yy), (xc + 10, yy)], fill=(255, 214, 0), width=3)
                d.line([(xc, yy - 10), (xc, yy + 10)], fill=(255, 214, 0), width=3)
            d.line([(xc, ya), (xc, yb)], fill=(255, 214, 0), width=1)
            d.text((22, 58), f'D  {diam:.1f} cm', fill=(255, 214, 0), font=font(24))
    _save(to_rgb(g), out, draw)


# ---------------- output ----------------

def _save(rgb, out, draw=None):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    if draw:
        draw(ImageDraw.Draw(im))
    if out.endswith('.png'):
        im.save(out, optimize=True)
    else:
        im.convert('RGB').save(out, quality=86, optimize=True, progressive=True)


from anatomy import abd_organ, ob  # noqa: E402

RENDER = {'abd-organ': abd_organ, 'ob': ob, 'spectral': spectral, 'color-long': color_long, 'duplex': duplex, 'vein-compression': vein_compression,
          'bmode-artifact': bmode_artifact, 'aorta': aorta}


def render(scene, out):
    RENDER[scene['type']](scene, out)


if __name__ == '__main__':
    specs = json.load(open(sys.argv[1]))
    out_dir = sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    for s in specs:
        render(s['scene'], os.path.join(out_dir, s['id'] + '.jpg'))
        print('wrote', s['id'])
