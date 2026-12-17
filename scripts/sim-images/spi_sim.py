#!/usr/bin/env python3
"""Original simulated ultrasound images for SPI questions.

Everything here is drawn from code (noise, shapes, color maps), so the images are our own work and
not copies of real scans. Each image matches one question in src/data/spi/questions.json.

Usage: python3 scripts/sim-images/spi_sim.py public/images/spi/sim
Needs Pillow and numpy.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RNG = np.random.default_rng(7)
FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
W, H = 1024, 768


def font(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


# ---------- building blocks ----------

def speckle(h, w, blur=1.1):
    """Rayleigh speckle, lightly blurred, values about 0..1."""
    n = RNG.rayleigh(0.32, (h, w))
    im = Image.fromarray(np.clip(n * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im).astype(np.float32) / 255.0


def grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return y, x


def sector_mask(h, w, apex, r0, r1, half_angle_deg):
    """Sector / curvilinear field of view. Returns (mask, depth 0..1)."""
    y, x = grid(h, w)
    dx, dy = x - apex[0], y - apex[1]
    r = np.hypot(dx, dy)
    ang = np.degrees(np.arctan2(dx, dy))
    m = (r >= r0) & (r <= r1) & (np.abs(ang) <= half_angle_deg)
    depth = np.clip((r - r0) / (r1 - r0), 0, 1)
    return m, depth


def rect_mask(h, w, x0, y0, x1, y1):
    y, x = grid(h, w)
    m = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
    depth = np.clip((y - y0) / max(1, (y1 - y0)), 0, 1)
    return m, depth


def ellipse(h, w, cx, cy, rx, ry, rot=0.0):
    y, x = grid(h, w)
    c, s = math.cos(rot), math.sin(rot)
    xr = (x - cx) * c + (y - cy) * s
    yr = -(x - cx) * s + (y - cy) * c
    return (xr / rx) ** 2 + (yr / ry) ** 2


def tube(h, w, p0, p1, radius):
    """Distance (in radii) from the centre line of a straight vessel; <1 is inside."""
    y, x = grid(h, w)
    (x0, y0), (x1, y1) = p0, p1
    vx, vy = x1 - x0, y1 - y0
    L = math.hypot(vx, vy)
    ux, uy = vx / L, vy / L
    t = (x - x0) * ux + (y - y0) * uy
    d = np.abs(-(x - x0) * uy + (y - y0) * ux) / radius
    d = np.where((t < 0) | (t > L), 9, d)
    return d, t / L


def bmode(h, w, mask, depth, echo, gain=1.0, contrast=1.0, atten=0.55, blur=1.1):
    """Grayscale image: speckle x echogenicity, depth attenuation, optional low contrast."""
    s = speckle(h, w, blur)
    img = s * echo * gain * (1 - atten * depth ** 1.3)
    img = np.clip(img, 0, 1) ** (1 / contrast)
    if contrast < 1:  # wide dynamic range: compress towards mid grey
        img = 0.18 + img * 0.55
    img = np.where(mask, img, 0)
    return img


def to_rgb(gray):
    g = (np.clip(gray, 0, 1) * 255).astype(np.uint8)
    return np.stack([g, g, g], axis=-1)


def velocity_color(v, nyq):
    """Colour Doppler map: towards = red->yellow, away = blue->cyan; wraps above the Nyquist limit."""
    v = ((v + nyq) % (2 * nyq)) - nyq          # aliasing: values past +nyq wrap to -nyq
    f = np.clip(np.abs(v) / nyq, 0, 1)
    pos = v >= 0
    r = np.where(pos, 90 + 165 * np.minimum(f * 1.6, 1), 0 + 60 * np.maximum(f - .6, 0) / .4)
    g = np.where(pos, 230 * np.maximum(f - .45, 0) / .55, 40 + 200 * np.maximum(f - .4, 0) / .6)
    b = np.where(pos, 0, 120 + 135 * np.minimum(f * 1.5, 1))
    return np.stack([r, g, b], axis=-1).astype(np.float32)


def paint(rgb, mask, color):
    out = rgb.astype(np.float32).copy()
    m = mask[..., None]
    out = np.where(m, color, out)
    return out


def colorbar(d, x, y, h, nyq_label, top='+', bottom='-'):
    for i in range(h):
        v = 1 - 2 * i / h
        c = velocity_color(np.array([[v * 0.999]]), 1.0)[0, 0]
        d.line([(x, y + i), (x + 18, y + i)], fill=tuple(int(k) for k in c))
    d.text((x - 6, y - 30), nyq_label, fill=(220, 220, 220), font=font(20))
    d.text((x - 6, y + h + 6), '-' + nyq_label, fill=(220, 220, 220), font=font(20))


def header(d, left, right='', extra=()):
    d.text((22, 16), left, fill=(235, 235, 235), font=font(26))
    if right:
        tw = d.textlength(right, font=font(22))
        d.text((W - 22 - tw, 18), right, fill=(200, 200, 200), font=font(22))
    for i, t in enumerate(extra):
        d.text((22, 56 + 30 * i), t, fill=(195, 195, 195), font=font(20, False))


def label(d, xy, text, size=40):
    x, y = xy
    d.rounded_rectangle([x - 6, y - 4, x + size * 0.75 + 6, y + size + 4], radius=8, fill=(255, 255, 255))
    d.text((x, y - 2), text, fill=(10, 10, 10), font=font(size))


def arrow(d, p0, p1, color=(255, 214, 0), width=6, head=18):
    d.line([p0, p1], fill=color, width=width)
    ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    for s in (-1, 1):
        d.line([p1, (p1[0] - head * math.cos(ang + s * 0.45), p1[1] - head * math.sin(ang + s * 0.45))], fill=color, width=width)


def save(rgb, path, draw=None):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    if draw:
        draw(ImageDraw.Draw(im))
    im.save(path, optimize=True)


def abdomen_echo(h, w, organ_cx, organ_cy, organ_rx, organ_ry):
    """Liver-like organ (mid grey, homogeneous) in brighter, more varied surrounding tissue."""
    e = np.full((h, w), 1.0, np.float32)
    e += 0.6 * (speckle(h, w, 14) - 0.3)                  # mottled fat / bowel around the organ
    wob = 0.06 * (speckle(h, w, 30) - 0.3)                # irregular, natural-looking border
    el = ellipse(h, w, organ_cx, organ_cy, organ_rx, organ_ry) + wob
    org = el < 1
    e = np.where(org, 0.8 + 0.08 * (speckle(h, w, 20) - 0.3), e)
    cap = np.abs(el - 1) < 0.025
    e = np.where(cap, 1.25, e)
    return e, org


def vessel_linear_scene(h, w, top, bottom, p0, p1, radius):
    m, depth = rect_mask(h, w, 180, top, w - 180, bottom)
    echo = np.full((h, w), 0.95, np.float32) + 0.2 * speckle(h, w, 6)
    dist, t = tube(h, w, p0, p1, radius)
    wall = (dist > 0.92) & (dist < 1.12)
    echo = np.where(dist < 0.92, 0.04, echo)
    echo = np.where(wall, 1.9, echo)
    return m, depth, echo, dist, t


# ---------- the 15 images ----------

def q021(out):
    """A: wide dynamic range (grey, flat). B: narrow dynamic range (high contrast)."""
    h, w = H, W
    rgb = np.zeros((h, w, 3), np.float32)
    for i, (x0, contrast) in enumerate(((40, 0.55), (532, 1.9))):
        hw = 452
        m, depth = sector_mask(h, w, (x0 + hw / 2, -40), 140, 700, 34)
        echo, org = abdomen_echo(h, w, x0 + hw / 2, 400, 170, 150)
        vessel = ellipse(h, w, x0 + hw / 2 + 40, 380, 34, 22) < 1
        echo = np.where(vessel, 0.05, echo)
        g = bmode(h, w, m, depth, echo, gain=1.05, contrast=contrast)
        half = np.zeros((h, w), bool)
        half[:, x0:x0 + hw] = True
        rgb = np.where((m & half)[..., None], to_rgb(g), rgb)

    def draw(d):
        header(d, 'Image A', '', ())
        d.text((532 + 18, 16), 'Image B', fill=(235, 235, 235), font=font(26))
        d.text((22, H - 40), 'Same transducer, depth and gain', fill=(170, 170, 170), font=font(20, False))
    save(rgb, out, draw)


def _linear_color(out, nyq, vmax, steer=True, angle_deg=0.0, mosaic=False, patchy=False, title='', focus_y=None, extra=()):
    h, w = H, W
    top, bottom = 90, 700
    p0, p1 = (180, 380 - 90 * math.tan(math.radians(angle_deg))), (w - 180, 380 + 90 * math.tan(math.radians(angle_deg)))
    m, depth, echo, dist, t = vessel_linear_scene(h, w, top, bottom, p0, p1, 58)
    g = bmode(h, w, m, depth, echo, atten=0.35)
    rgb = to_rgb(g).astype(np.float32)
    # colour box (steered = parallelogram, unsteered = rectangle)
    y, x = grid(h, w)
    bx0, bx1, by0, by1 = 300, 724, 230, 530
    shift = (y - by0) * (0.38 if steer else 0.0)
    box = (x >= bx0 + shift) & (x <= bx1 + shift) & (y >= by0) & (y <= by1)
    inside = (dist < 0.9) & box
    prof = vmax * (1 - dist ** 2)
    v = prof * (1 + 0.06 * RNG.standard_normal(prof.shape))
    if mosaic:
        sp = speckle(h, w, 5)
        v = 0.35 * prof + 6.0 * nyq * (sp - sp.mean())
    if patchy:  # beam near 90 degrees: weak, broken, mixed red and blue
        z = speckle(h, w, 7)
        z = (z - z.mean()) / z.std()
        v = z * 0.55 * nyq
        z2 = speckle(h, w, 12)
        inside = inside & (np.abs(z) > 0.45) & (z2 > np.percentile(z2, 35))
    col = velocity_color(v, nyq)
    rgb = np.where(inside[..., None], col, rgb)

    def draw(d):
        sh = (by1 - by0) * (0.38 if steer else 0.0)
        d.polygon([(bx0, by0), (bx1, by0), (bx1 + sh, by1), (bx0 + sh, by1)], outline=(230, 230, 230))
        header(d, title, 'Linear  7.5 MHz', extra)
        colorbar(d, W - 90, 260, 240, f'{nyq:g} cm/s')
        if focus_y:
            d.polygon([(184, focus_y - 10), (200, focus_y), (184, focus_y + 10)], fill=(255, 214, 0))
    save(rgb, out, draw)


def q030(out):
    _linear_color(out, nyq=25, vmax=29, title='CCA LONG', extra=('Color scale ±25 cm/s',))


def q033(out):
    h, w = H, W
    m, depth = sector_mask(h, w, (w / 2, -160), 260, 840, 33)
    echo, org = abdomen_echo(h, w, w / 2, 430, 330, 260)
    hvd = tube(h, w, (330, 330), (690, 520), 16)[0]
    hv = hvd < 1
    echo = np.where(hv, 0.05, echo)
    g = bmode(h, w, m, depth, echo, atten=0.5)
    rgb = to_rgb(g).astype(np.float32)
    box = (sector_mask(h, w, (w / 2, -160), 330, 740, 20)[0])
    # flash / noise: random colour speckles scattered through solid tissue
    noise = RNG.random((h, w))
    spots = Image.fromarray(((noise > 0.992) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    spots = np.asarray(spots) > 0
    sign = speckle(h, w, 10) > 0.37
    v = np.where(sign, 1.0, -1.0) * (0.3 + 0.7 * RNG.random((h, w)))
    col = velocity_color(v * 4.9, 5)
    rgb = np.where((spots & box & ~hv)[..., None], col, rgb)
    rgb = np.where((hv & box)[..., None], velocity_color(-4.2 * (1 - hvd ** 2) - 0.6, 5), rgb)

    def draw(d):
        header(d, 'LIVER', 'Curved  3.5 MHz', ('Color scale ±5 cm/s',))
        colorbar(d, W - 90, 260, 240, '5 cm/s')
    save(rgb, out, draw)


def q037(out):
    _linear_color(out, nyq=30, vmax=40, steer=False, patchy=True, title='SFA LONG', extra=('Color box not steered',))


def _phantom(out, kind):
    h, w = H, W
    if kind == 'linear':
        m, depth = rect_mask(h, w, 212, 80, 812, 720)
    else:
        m, depth = sector_mask(h, w, (w / 2, -150), 200, 860, 30)
    echo = np.full((h, w), 0.9, np.float32)
    y, x = grid(h, w)
    targets = np.zeros((h, w), bool)
    cysts = np.zeros((h, w), bool)
    labels = []
    if kind == 'linear':
        for yy in range(150, 700, 55):                      # A: vertical column of pins (depth/axial accuracy)
            targets |= ellipse(h, w, 300, yy, 5, 4) < 1
        labels.append(('A', (262, 120)))
        for i, r in enumerate((10, 16, 24, 32)):            # B: anechoic cysts of increasing size
            cysts |= ellipse(h, w, 420 + i * 95, 250, r, r) < 1
        labels.append(('B', (600, 190)))
        for i, gv in enumerate((0.35, 0.65, 1.4, 2.0)):     # C: grey-scale targets
            echo = np.where(ellipse(h, w, 430 + i * 100, 430, 34, 34) < 1, gv, echo)
        labels.append(('C', (750, 380)))
        for xx in range(380, 780, 50):                      # D: horizontal row of pins (lateral distance accuracy)
            targets |= ellipse(h, w, xx, 600, 5, 4) < 1
        labels.append(('D', (720, 630)))
    else:
        labels.append(('A', (680, 52)))                     # A: the very top, next to the transducer (dead zone)
        for yy in range(170, 640, 60):                      # B: column of pins in the middle
            targets |= ellipse(h, w, w / 2, yy, 5, 4) < 1
        labels.append(('B', (545, 260)))
        for xx in range(380, 660, 45):                      # C: row of pins (lateral resolution)
            targets |= ellipse(h, w, xx, 470, 5, 4) < 1
        labels.append(('C', (650, 430)))
        labels.append(('D', (380, 660)))                     # D: deepest region (penetration)
    echo = np.where(targets, 6.0, echo)
    echo = np.where(cysts, 0.02, echo)
    g = bmode(h, w, m, depth, echo, atten=0.6 if kind == 'sector' else 0.45)
    if kind == 'sector':                                     # ring-down just under the face: the dead zone
        dz = m & (y < 100) & (y > 46)
        g = np.where(dz, np.clip(0.7 + 0.25 * np.sin(y / 3.0) ** 2 + 0.1 * speckle(h, w, 1), 0, 1), g)

    def draw(d):
        header(d, 'QA PHANTOM', 'Linear' if kind == 'linear' else 'Phased')
        for t, xy in labels:
            label(d, xy, t)
    save(to_rgb(g), out, draw)


def q116(out):
    _phantom(out, 'linear')


def q121(out):
    _phantom(out, 'sector')


def q117(out):
    im = Image.new('RGB', (W, H), (14, 22, 38))
    d = ImageDraw.Draw(im)
    yb = 390
    d.rectangle([0, 0, W, yb], fill=(26, 40, 66))
    d.rectangle([0, yb, W, H], fill=(18, 58, 52))
    d.line([(0, yb), (W, yb)], fill=(230, 230, 230), width=4)
    cx = 512
    for yy in range(60, 720, 26):                       # the normal (dashed)
        d.line([(cx, yy), (cx, yy + 13)], fill=(190, 190, 190), width=3)
    d.text((40, 40), 'Medium 1', fill=(235, 235, 235), font=font(34))
    d.text((40, H - 80), 'Medium 2', fill=(235, 235, 235), font=font(34))
    inc = 32
    L = 300
    p_in = (cx - L * math.sin(math.radians(inc)), yb - L * math.cos(math.radians(inc)))
    arrow(d, p_in, (cx - 4, yb - 4), color=(255, 255, 255), width=7)
    d.text((p_in[0] - 70, p_in[1] - 50), 'Incident beam', fill=(235, 235, 235), font=font(26))
    # four candidate transmitted directions (angles from the normal)
    for n, a in ((1, 14), (2, 0), (3, inc), (4, 50)):
        end = (cx + 290 * math.sin(math.radians(a)), yb + 290 * math.cos(math.radians(a)))
        arrow(d, (cx + 2, yb + 6), end, color=(255, 214, 0), width=6)
        d.text((end[0] + (10 if a else -14), end[1] + 6), str(n), fill=(255, 214, 0), font=font(34))
    im.save(out, optimize=True)


def q118(out):
    h, w = H, W
    m, depth = sector_mask(h, w, (w / 2, -120), 200, 820, 18)      # narrow sector
    echo, org = abdomen_echo(h, w, w / 2, 430, 360, 250)           # organ wider than the sector
    kidd = ellipse(h, w, w / 2, 500, 240, 95, 0.12)
    echo = np.where(kidd < 1, 0.55, echo)
    echo = np.where(kidd < 0.3, 1.35, echo)
    g = bmode(h, w, m, depth, echo, atten=0.5)

    def draw(d):
        header(d, 'RUQ', 'Curved  3.5 MHz', ('Sector width 36°',))
    save(to_rgb(g), out, draw)


def _spectral(out, mode):
    h, w = H, W
    rgb = np.zeros((h, w, 3), np.float32)
    x0, x1 = 60, w - 110
    top, bot = 120, 700
    base = (top + bot) // 2 if mode != 'clutter' else 520
    vmax_px = base - top
    nyq = 100.0
    cols = np.arange(x0, x1)
    tt = ((cols - x0) / 230.0) % 1.0
    if mode == 'alias':
        vel = 150 * np.exp(-((tt - 0.12) / 0.05) ** 2) + 55 * np.exp(-((tt - 0.32) / 0.1) ** 2) + 28
    elif mode == 'weak':
        vel = 26 * np.exp(-((tt - 0.12) / 0.06) ** 2) + 9 * np.exp(-((tt - 0.32) / 0.1) ** 2) + 5
    else:
        vel = 85 * np.exp(-((tt - 0.12) / 0.04) ** 2) + 32 * np.exp(-((tt - 0.3) / 0.09) ** 2) + 18 - 8 * tt
    img = np.zeros((h, w), np.float32)
    for i, c in enumerate(cols):
        v = vel[i]
        segs = []
        if mode == 'alias' and v > nyq:
            segs.append((base - vmax_px, base))                          # clipped at the top
            over = (v - nyq) / nyq * vmax_px
            segs.append((bot - over, bot))                               # wraps in from the bottom
        else:
            segs.append((base - v / nyq * vmax_px, base))
            if mode == 'weak':                                           # bidirectional at ~90 degrees
                segs.append((base, base + v / nyq * vmax_px * 0.9))
        for a, b in segs:
            a, b = int(max(top, a)), int(min(bot, b))
            if b <= a:
                continue
            n = b - a
            env = np.linspace(1, 0.15, n) if mode != 'weak' else np.full(n, 0.6)
            col = np.clip(env * (0.5 + 0.6 * RNG.random(n)), 0, 1)
            if mode == 'normal' or mode == 'clutter':                    # clear spectral window
                win = np.arange(n) > max(10, n * 0.25)
                col = np.where(win & (np.arange(n) < n - 6), col * 0.12, col)
            img[a:b, c] = np.maximum(img[a:b, c], col)
    if mode == 'clutter':                                                # strong low-velocity band at the baseline
        band = (np.abs(np.arange(h) - base) < 14)[:, None] & (np.arange(w) >= x0)[None, :] & (np.arange(w) < x1)[None, :]
        img = np.where(band, np.clip(0.85 + 0.15 * RNG.random((h, w)), 0, 1), img)
    img = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    rgb = to_rgb(img).astype(np.float32)

    def draw(d):
        d.line([(x0, base), (x1, base)], fill=(150, 150, 150), width=2)
        for k in range(-5 if mode != 'clutter' else -2, 6):
            yy = base - k * vmax_px / 5
            if top - 2 <= yy <= bot + 2:
                d.text((x1 + 14, yy - 11), f'{int(k * nyq / 5)}', fill=(210, 210, 210), font=font(20))
        d.text((x1 + 8, top - 40), 'cm/s', fill=(170, 170, 170), font=font(20))
        title = {'alias': 'RT ICA', 'clutter': 'LT CCA', 'weak': 'RT CFA'}.get(mode, '')
        header(d, title, 'PW Doppler', ('Scale ±100 cm/s',) if mode == 'alias' else ())
        if mode == 'clutter':
            for ax in (230, 520, 790):
                arrow(d, (ax - 50, base + 110), (ax, base + 22))
    save(rgb, out, draw)


def q119(out):
    _spectral(out, 'alias')


def q123(out):
    _spectral(out, 'clutter')


def q120(out):
    h, w = H, W
    m, depth = sector_mask(h, w, (w / 2, -230), 300, 880, 32)       # curved top, diverging sides
    echo, org = abdomen_echo(h, w, w / 2 - 40, 420, 330, 240)
    gb = ellipse(h, w, w / 2 + 80, 360, 90, 50, -0.4) < 1
    echo = np.where(gb, 0.03, echo)
    g = bmode(h, w, m, depth, echo, atten=0.5)

    def draw(d):
        header(d, 'RUQ', '5.0 MHz')
    save(to_rgb(g), out, draw)


def q122(out):
    h, w = H, W
    rgb = np.zeros((h, w, 3), np.float32)
    for i, (x0, nyq) in enumerate(((20, 60), (522, 28))):
        hw = 482
        y, x = grid(h, w)
        m = (x >= x0) & (x < x0 + hw) & (y >= 120) & (y <= 660)
        dist, t = tube(h, w, (x0, 400), (x0 + hw, 400), 70)
        echo = np.full((h, w), 0.95, np.float32) + 0.2 * speckle(h, w, 6)
        echo = np.where(dist < 0.92, 0.04, echo)
        echo = np.where((dist > 0.92) & (dist < 1.12), 1.9, echo)
        g = bmode(h, w, m, np.clip((y - 120) / 540, 0, 1), echo, atten=0.35)
        part = to_rgb(g).astype(np.float32)
        box = m & (x > x0 + 70) & (x < x0 + hw - 70) & (y > 290) & (y < 510)
        v = (31 if i else 40) * (1 - dist ** 2) * (1 + 0.05 * RNG.standard_normal((h, w)))
        part = np.where((box & (dist < 0.9))[..., None], velocity_color(v, nyq), part)
        rgb = np.where(m[..., None], part, rgb)

    def draw(d):
        d.text((32, 16), 'Image A', fill=(235, 235, 235), font=font(26))
        d.text((534, 16), 'Image B', fill=(235, 235, 235), font=font(26))
        d.text((32, H - 46), 'Same vessel, same depth and color gain', fill=(170, 170, 170), font=font(20, False))
        for x0 in (90, 592):
            d.rectangle([x0, 290, x0 + 342, 510], outline=(230, 230, 230))
    save(rgb, out, draw)


def q124(out):
    h, w = H, W
    m, depth = sector_mask(h, w, (w / 2, -230), 300, 880, 32)
    echo, org = abdomen_echo(h, w, w / 2, 430, 340, 250)
    kid = ellipse(h, w, w / 2, 470, 210, 120, 0.15)
    echo = np.where(kid < 1, 0.6, echo)
    echo = np.where(kid < 0.35, 1.5, echo)                            # renal sinus
    g = bmode(h, w, m, depth, echo, atten=0.5)
    rgb = to_rgb(g).astype(np.float32)
    y, x = grid(h, w)
    # branching renal vessels in colour
    box = sector_mask(h, w, (w / 2, -230), 520, 800, 16)[0]
    for k, ang in enumerate((-1.0, -0.55, -0.15, 0.25, 0.65, 1.05)):
        p1 = (w / 2 + 185 * math.sin(ang), 470 + 95 * math.cos(ang) * 0.55)
        d = tube(h, w, (w / 2 - 6, 476), p1, 3.6 + (k % 2))[0]
        sgn = 1 if k % 2 == 0 else -1                                   # artery red, vein blue
        rgb = np.where(((d < 1) & box)[..., None], velocity_color(sgn * (8 + 10 * (1 - d ** 2)), 20), rgb)

    def draw(d):
        header(d, 'RT KIDNEY', '3.5 MHz', ('Color scale ±20 cm/s',))
        colorbar(d, W - 90, 260, 240, '20 cm/s')
    save(rgb, out, draw)


def q125(out):
    """Duplex: Doppler line almost perpendicular to the vessel, weak bidirectional spectrum."""
    h, w = H, W
    rgb = np.zeros((h, w, 3), np.float32)
    top, bottom = 70, 360
    m, depth = rect_mask(h, w, 220, top, w - 220, bottom)
    dist, t = tube(h, w, (220, 215), (w - 220, 215), 44)
    echo = np.full((h, w), 0.95, np.float32) + 0.2 * speckle(h, w, 6)
    echo = np.where(dist < 0.92, 0.04, echo)
    echo = np.where((dist > 0.92) & (dist < 1.12), 1.9, echo)
    g = bmode(h, w, m, depth, echo, atten=0.3)
    rgb = np.where(m[..., None], to_rgb(g).astype(np.float32), rgb)
    tmp = os.path.join(os.path.dirname(out), '_spec.png')
    _spectral(tmp, 'weak')
    spec = np.asarray(Image.open(tmp).convert('RGB').resize((w, 400))).astype(np.float32)
    os.remove(tmp)
    rgb[368:768] = spec[:400]

    def draw(d):
        d.rectangle([0, 368, W, 420], fill=(0, 0, 0))
        d.line([(512, top), (512, bottom)], fill=(255, 255, 255), width=2)           # Doppler line at ~90 degrees
        d.line([(500, 207), (524, 207)], fill=(0, 255, 120), width=4)
        d.line([(500, 223), (524, 223)], fill=(0, 255, 120), width=4)
        header(d, 'RT CFA', 'Duplex  Linear', ('Doppler angle ~90°',))
        d.text((W - 230, 380), 'PW Doppler', fill=(200, 200, 200), font=font(22))
    save(rgb, out, draw)


def q126(out):
    _linear_color(out, nyq=18, vmax=60, mosaic=True, title='CCA LONG', focus_y=380, extra=('Color scale ±18 cm/s', 'Focus at vessel depth'))


IMAGES = {
    'q021': q021, 'q030': q030, 'q033': q033, 'q037': q037, 'q116': q116, 'q117': q117, 'q118': q118,
    'q119': q119, 'q120': q120, 'q121': q121, 'q122': q122, 'q123': q123, 'q124': q124, 'q125': q125, 'q126': q126,
}

if __name__ == '__main__':
    out_dir = sys.argv[1]
    only = sys.argv[2:] or list(IMAGES)
    os.makedirs(out_dir, exist_ok=True)
    for name in only:
        IMAGES[name](os.path.join(out_dir, f'{name}.png'))
        print('wrote', name)
