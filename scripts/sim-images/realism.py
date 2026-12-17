#!/usr/bin/env python3
"""Physically flavoured B-mode rendering for the simulated images.

Instead of painting grey levels directly, a scene describes tissue as two maps on the output
canvas (H x W):
  echo  - backscatter strength (0 = fluid, ~1 = liver, >2 = strong reflector such as a stone or bone)
  atten - attenuation per pixel (1 = soft tissue, ~0.1 = fluid, 20+ = stone/bone)
The image is formed along the beam lines (polar for curved/endocavity/phased probes, straight for
linear): complex speckle filtered by an anisotropic point-spread function that widens away from the
focus, specular echoes at interfaces facing the beam, energy lost along each beam (so stones shadow
and fluid enhances), time-gain compensation, log compression, then scan conversion to the screen.
"""
import numpy as np
from scipy import ndimage

RNG = np.random.default_rng(11)


def probe_geometry(probe, W, H):
    if probe == 'linear':
        return dict(kind='linear', x0=180, x1=W - 180, y0=80, y1=720)
    if probe == 'endo':
        return dict(kind='polar', apex=(W / 2, 40), r0=30, r1=720, half=62)
    if probe == 'phased':
        return dict(kind='polar', apex=(W / 2, 40), r0=12, r1=720, half=40)
    return dict(kind='polar', apex=(W / 2, -200), r0=270, r1=880, half=34)


def _polar_coords(g, nb, ns):
    """Cartesian (x, y) of every (beam, sample) and the screen mask."""
    if g['kind'] == 'linear':
        xs = np.linspace(g['x0'], g['x1'], nb)
        ys = np.linspace(g['y0'], g['y1'], ns)
        X, Y = np.meshgrid(xs, ys, indexing='ij')
        return X, Y
    th = np.radians(np.linspace(-g['half'], g['half'], nb))
    r = np.linspace(g['r0'], g['r1'], ns)
    TH, R = np.meshgrid(th, r, indexing='ij')
    return g['apex'][0] + R * np.sin(TH), g['apex'][1] + R * np.cos(TH)


def render(echo, atten, probe='curved', focus=0.45, dyn_range=52.0, gain=0.0, seed=None,
           speckle_scale=1.0, nb=None, ns=900):
    """Return (gray image 0..1, field-of-view mask) on the H x W canvas."""
    rng = np.random.default_rng(seed) if seed is not None else RNG
    H, W = echo.shape
    g = probe_geometry(probe, W, H)
    nb = nb or (520 if g['kind'] == 'linear' else 440)
    X, Y = _polar_coords(g, nb, ns)
    # sample the tissue maps along the beams (slightly smoothed so edges are not pixel-hard)
    e = ndimage.map_coordinates(ndimage.gaussian_filter(echo, 1.2), [Y, X], order=1, mode='nearest')
    a = ndimage.map_coordinates(ndimage.gaussian_filter(atten, 1.0), [Y, X], order=1, mode='nearest')
    z = np.linspace(0, 1, ns)[None, :]
    # 1. diffuse scattering: complex speckle shaped by the point-spread function
    sc = (rng.standard_normal((nb, ns)) + 1j * rng.standard_normal((nb, ns))) * np.clip(e, 0, None)   # amplitude ~ echo: fluid ~30 dB below tissue
    axial = 1.1 * speckle_scale
    bands = []
    for lat in (0.9, 1.6, 2.6, 3.8):  # lateral blur grows away from the focus
        b = ndimage.gaussian_filter(sc.real, (lat * speckle_scale, axial)) + 1j * ndimage.gaussian_filter(sc.imag, (lat * speckle_scale, axial))
        bands.append(np.abs(b))
    dist = np.abs(z - focus) / max(focus, 1 - focus)
    wts = np.clip(dist * 3, 0, 2.999)
    i0 = np.floor(wts).astype(int)
    fr = wts - i0
    stack = np.stack(bands)
    i0b = np.broadcast_to(i0, (nb, ns))
    frb = np.broadcast_to(fr, (nb, ns))
    diffuse = np.take_along_axis(stack, i0b[None], 0)[0] * (1 - frb) + np.take_along_axis(stack, np.minimum(i0b + 1, 3)[None], 0)[0] * frb
    # 2. specular echoes where the tissue changes along the beam (interfaces facing the beam are brightest)
    le = np.log(np.clip(ndimage.gaussian_filter(e, (1.0, 1.4)), 0.02, None))
    grad = np.abs(np.diff(le, axis=1, prepend=le[:, :1]))
    spec = ndimage.gaussian_filter(np.clip(grad, 0, 1.2), (1.2, 0.9)) * 0.55
    spec *= 0.6 + 0.8 * rng.random((nb, ns)) ** 2
    # 3. energy lost along each beam: attenuation and reflection at strong interfaces
    step = 3.6 / ns
    loss = np.cumsum(a * step, axis=1) - a * step * 0.85                   # a reflector shows before it blocks the sound behind it
    T = np.exp(-loss)
    # time-gain compensation: undo the loss expected in plain soft tissue
    tgc = np.exp(np.cumsum(np.full((1, ns), step), axis=1))
    focal = 1 + 0.18 * np.exp(-((z - focus) / 0.12) ** 2)
    inten = T * tgc * focal * (diffuse * 0.55 + spec)
    near = np.exp(-z / 0.03) * 0.25 * rng.random((nb, ns))          # faint near-field haze
    inten = inten + near
    db = 20 * np.log10(inten + 1e-4) + gain
    img = np.clip((db + dyn_range - 6) / dyn_range, 0, 1) ** 1.35
    # scan conversion back to the screen
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if g['kind'] == 'linear':
        bi = (xx - g['x0']) / (g['x1'] - g['x0']) * (nb - 1)
        si = (yy - g['y0']) / (g['y1'] - g['y0']) * (ns - 1)
    else:
        dx, dy = xx - g['apex'][0], yy - g['apex'][1]
        rr = np.hypot(dx, dy)
        th = np.degrees(np.arctan2(dx, dy))
        bi = (th + g['half']) / (2 * g['half']) * (nb - 1)
        si = (rr - g['r0']) / (g['r1'] - g['r0']) * (ns - 1)
    mask = (bi >= 0) & (bi <= nb - 1) & (si >= 0) & (si <= ns - 1)
    out = ndimage.map_coordinates(img, [np.clip(bi, 0, nb - 1), np.clip(si, 0, ns - 1)], order=1)
    return np.where(mask, out, 0.0), mask


def body_wall(echo, probe, W=1024, H=768, thick=1.0):
    """Skin line, subcutaneous fat and striated muscle across the near field, following the probe face."""
    g = probe_geometry(probe, W, H)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if g['kind'] == 'linear':
        d = yy - g['y0']
    else:
        d = np.hypot(xx - g['apex'][0], yy - g['apex'][1]) - g['r0']
    t = thick * (0.6 if probe == 'endo' else 1.0)
    out = echo.copy()
    out = np.where(d < 7 * t, 1.7, out)                                                    # skin
    fat = (d >= 7 * t) & (d < 40 * t)
    out = np.where(fat, 0.38 + 0.25 * (np.sin(xx / 23 + yy / 31) > 0.85), out)            # fat with thin septa
    mus = (d >= 40 * t) & (d < 78 * t)
    out = np.where(mus, 0.62 + 0.35 * (np.sin(d / 4.2) > 0.6), out)                        # striated muscle
    out = np.where((d >= 78 * t) & (d < 84 * t), 1.6, out)                                 # fascia / peritoneal line
    return out


def atten_from_echo(echo):
    """Reasonable default attenuation: fluid passes sound, stones/bone block it."""
    a = np.ones_like(echo)
    a = np.where(echo < 0.12, 0.12, a)
    a = np.where(echo > 2.4, 40.0, a)
    return a
