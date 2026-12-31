"""Hi-fi stereo part renderers: 3D height fields, path traced, front view, light from the top.

Part 1: shared imports/helpers and the individual part renderers.
"""
import sys
import os
import math
import numpy as np
from functools import partial
from multiprocessing import Pool
from PIL import Image

from render_faders import shade, smooth, tone, periodic
from render_vst import rrect, photo


def col(X, rgb):
    """Return a copy of rgb broadcast to X.shape + (3,)."""
    return np.broadcast_to(np.array(rgb, float), X.shape + (3,)).copy()


def knob(big, alu, ss=3, rays=14):
    """Big/small volume or bouton knob."""
    if big:
        w = h = 200
        scale = 2
        R = 92.0
        side_w = 8.0
        bevel_w = 3.0
        Hf = 16.0
        dish = 0.7
        knurl_amp = 1.0
    else:
        w = h = 100
        scale = 3
        R = 44.0
        side_w = 4.0
        bevel_w = 1.5
        Hf = 8.0
        dish = 0.35
        knurl_amp = 0.5

    face_r = R - side_w
    bevel_r = face_r

    base_rgb = (0.80, 0.80, 0.81) if alu else (0.035, 0.035, 0.035)
    metal_v = 1.0 if alu else 0.55
    rough_v = 0.27 if alu else 0.34

    def height(X, Y):
        r = np.hypot(X, Y)
        theta = np.arctan2(Y, X)

        z_face = Hf - dish * (1.0 - (r / face_r) ** 2) + 0.035 * np.sin(r * 5.2)
        t = np.clip((r - face_r) / side_w, 0.0, 1.0)
        z_edge = Hf + 0.035 * np.sin(face_r * 5.2)
        z_side = z_edge * (1.0 - t) + knurl_amp * np.cos(140.0 * theta) * 4.0 * t * (1.0 - t)
        z = np.where(r <= face_r, z_face, np.where(r <= R, z_side, 0.0))
        return z

    def material(X, Y):
        r = np.hypot(X, Y)
        base = col(X, base_rgb)
        metal = np.full(X.shape, metal_v, dtype=float)
        rough = np.full(X.shape, rough_v, dtype=float)

        bevel = np.abs(r - bevel_r) <= bevel_w * 0.5
        base[bevel] = 0.75
        metal[bevel] = 1.0
        rough[bevel] = 0.18
        return base, metal, rough

    def keep(X, Y):
        return np.hypot(X, Y) <= R

    seed = 7 + (0 if big else 4) + (1 if alu else 0)
    img = photo(w, h, scale, height, material, keep, reach=14, ss=ss, rays=rays, grain=0.004, seed=seed)
    # a lathe leaves rings: they send the light back in two bright fans, up and down the face, and two fainter ones across
    u = (np.arange(w * scale) + 0.5) / scale - w / 2
    X, Y = np.meshgrid(u, u)
    a, r = np.arctan2(X, -Y), np.hypot(X, Y)
    fan = np.exp(-(np.sin(a - 0.22) / 0.30) ** 2) + 0.45 * np.exp(-(np.cos(a - 0.22) / 0.22) ** 2)
    on = smooth(1.0, 9.0, r) * (1 - smooth(face_r - 1.5, face_r, r))
    gain = 1 + (0.62 * fan - 0.20) * on if alu else 1 + (1.5 * fan - 0.1) * on
    side = smooth(face_r, face_r + 1, r) * (0.34 if alu else 0.03) * (0.75 - 0.5 * Y / R + 0.35 * np.cos(70 * a))
    img[..., :3] = np.clip(img[..., :3] * gain[..., None] + side[..., None], 0, 1)
    return img


def corne(ss=3, rays=14):
    W, H = 200, 110

    def _u(X, Y):
        return (np.abs(X / 89.0) ** 5 + np.abs(Y / 44.0) ** 5) ** (1.0 / 5.0)

    def _hex(X, Y, cx, cy, r):
        dx = np.abs(X - cx)
        dy = np.abs(Y - cy)
        return np.maximum(dx, 0.5 * dx + (np.sqrt(3.0) / 2.0) * dy) <= r

    def _screw(X, Y):
        m = np.zeros_like(X, dtype=bool)
        for sx in (-92.0, 92.0):
            for sy in (-47.0, 47.0):
                m |= _hex(X, Y, sx, sy, 3.2)
        return m

    def height(X, Y):
        u = _u(X, Y)
        t = np.clip(1.0 - u, 0.0, None)
        zh = 4.0 - 30.0 * t ** 0.55
        z = np.where(u < 1.0, zh, 4.0)
        z = np.where(u < 0.16, -34.0, z)
        fin = (np.abs(np.abs(X) - 30.0) < 0.8) & (u >= 0.25) & (u <= 0.9)
        z = np.where(fin, np.maximum(z, -6.0), z)
        z = np.where(_screw(X, Y), 4.8, z)
        return z

    def material(X, Y):
        u = _u(X, Y)
        base = np.zeros(X.shape + (3,), dtype=float)
        metal = np.zeros_like(X, dtype=float)
        rough = np.zeros_like(X, dtype=float)
        base[...] = (0.035, 0.035, 0.038)
        rough[...] = 0.38
        frame = u >= 1.0
        base[frame] = (0.06, 0.06, 0.062)
        rough[frame] = 0.5
        throat = u < 0.16
        base[throat] = (0.004, 0.004, 0.004)
        rough[throat] = 0.5
        scr = _screw(X, Y)
        base[scr] = (0.5, 0.5, 0.52)
        metal[scr] = 1.0
        rough[scr] = 0.28
        return base, metal, rough

    def keep(X, Y):
        return rrect(X, Y, 98.0, 53.0, 9.0) <= 0.0

    return photo(W, H, 2, height, material, keep, 26, ss=ss, rays=rays, grain=0.008, seed=41)


def tinted(part, rgb, ss=3, rays=14):
    """The same metal, anodised: the light stays, the colour changes."""
    img = part(ss=ss, rays=rays)
    img[..., :3] = np.clip(img[..., :3] * np.array(rgb), 0, 1)
    return img


def key(alu, ss=3, rays=14):
    """Rectangular push key."""
    w, h, scale = 64, 30, 3

    base_rgb = (0.78, 0.78, 0.78) if alu else (0.012, 0.012, 0.013)
    metal_v = 1.0 if alu else 0.0
    rough_v = 0.30 if alu else 0.22

    def height(X, Y):
        d = rrect(X, Y, 30.0, 13.0, 2.5)
        inside = d <= 0.0
        e = -d
        edge = smooth(0.0, 1.5, e)

        rho = np.sqrt((X / 30.0) ** 2 + (Y / 13.0) ** 2)
        holl = 0.35 * (1.0 - smooth(0.0, 0.85, rho))
        z = np.where(inside, (6.0 - holl) * edge, 0.0)
        return z

    def material(X, Y):
        base = col(X, base_rgb)
        if alu:
            br = 0.020 * (np.sin(Y * 7.3 + 0.4 * np.sin(X * 0.11))
                          + 0.5 * np.sin(Y * 17.1 + 0.2 * X))
            base *= (1.0 + br)[..., None]
        metal = np.full(X.shape, metal_v, dtype=float)
        rough = np.full(X.shape, rough_v, dtype=float)
        return base, metal, rough

    def keep(X, Y):
        return rrect(X, Y, 30.0, 13.0, 2.5) <= 0.0

    img = photo(w, h, scale, height, material, keep, reach=12, ss=ss, rays=rays, grain=0.002, seed=11 + (1 if alu else 0))
    if alu: img[..., :3] = np.clip(img[..., :3] * 1.42, 0, 1)  # as bright as the front it sits in
    return img


def tirette(ss=3, rays=14):
    """Equaliser slider cap."""
    w, h, scale = 22, 34, 3

    def height(X, Y):
        d = rrect(X, Y, 9.5, 15.0, 1.5)
        inside = d <= 0.0
        e = -d
        edge = smooth(0.0, 1.0, e)

        d_h = rrect(X, Y, 7.0, 2.0, 1.0)
        h_in = smooth(0.0, 1.0, -d_h)

        ridge = 0.0
        xmask = 1.0 - smooth(7.0, 8.5, np.abs(X))
        for c in (-9.5, -7.0, -4.5, 4.5, 7.0, 9.5):
            ridge += 0.5 * np.exp(-((Y - c) / 0.6) ** 2) * xmask

        z = (9.0 - 1.2 * h_in) * edge + ridge * edge
        return np.where(inside, z, 0.0)

    def material(X, Y):
        base = col(X, (0.03, 0.03, 0.03))
        metal = np.zeros(X.shape, dtype=float)
        rough = np.full(X.shape, 0.36, dtype=float)

        line = rrect(X, Y, 6.5, 0.8, 0.8) <= 0.0
        base[line] = 0.9
        metal[line] = 0.0
        rough[line] = 0.45
        return base, metal, rough

    def keep(X, Y):
        return rrect(X, Y, 9.5, 15.0, 1.5) <= 0.0

    return photo(w, h, scale, height, material, keep, reach=12,
                 ss=ss, rays=rays, grain=0.010, seed=13)


def bobine(ss=3, rays=14):
    """Cassette reel hub seen through the window."""
    w = h = 90
    scale = 3
    R_out = 23.0
    R_in = 16.0
    R_tooth = 11.0
    H = 5.0

    def height(X, Y):
        r = np.hypot(X, Y)
        theta = np.arctan2(Y, X)
        c = np.cos(6.0 * theta)

        ring = smooth(15.5, 16.2, r) * (1.0 - smooth(22.3, 23.0, r))
        tooth_rad = smooth(10.5, 11.5, r) * (1.0 - smooth(15.8, 16.5, r))
        tooth_ang = smooth(0.35, 0.55, c)
        tooth = tooth_rad * tooth_ang

        return H * np.maximum(ring, tooth)

    def material(X, Y):
        base = col(X, (0.82, 0.81, 0.78))
        metal = np.zeros(X.shape, dtype=float)
        rough = np.full(X.shape, 0.42, dtype=float)
        return base, metal, rough

    def keep(X, Y):
        r = np.hypot(X, Y)
        theta = np.arctan2(Y, X)
        c = np.cos(6.0 * theta)
        ring = (r >= R_in) & (r <= R_out)
        teeth = (r >= R_tooth) & (r < R_in) & (c > 0.5)
        return ring | teeth

    return photo(w, h, scale, height, material, keep, reach=12,
                 ss=ss, rays=rays, grain=0.010, seed=17)


def brushed(alu, w=900, h=240, seed=5, ss=1, rays=1):
    """Brushed sheet texture, periodic left/right via FFT along width."""
    W = int(w * ss)
    H = int(h * ss)
    rng = np.random.default_rng(seed)
    normal = rng.standard_normal((H, W)).astype(float)

    g = np.fft.rfft(normal, axis=1)
    k = np.arange(g.shape[1], dtype=float)
    filt = np.exp(-(k / 2.2) ** 2) + 0.3 * np.exp(-(k / 16.0) ** 2)
    g *= filt[None, :]
    out = np.fft.irfft(g, n=W, axis=1)

    mean = 0.74 if alu else 0.085
    std = 0.028 if alu else 0.010
    out = (out - out.mean()) / out.std() * std + mean

    y = np.linspace(0.0, 1.0, H)[:, None]
    light = 1.10 + (0.93 - 1.10) * y

    if alu:
        tint = np.array([1.0, 1.0, 1.0])
    else:
        tint = np.array([1.0, 0.99, 0.97])

    rgb = out[..., None] * tint[None, None, :] * light[..., None]
    rgb = np.clip(rgb, 0.0, 1.0)
    alpha = np.ones((H, W, 1), dtype=float)
    return np.concatenate([rgb, alpha], axis=2)

def speaker(kind, paper=None, ss=3, rays=14):
    if kind == "woofer":
        w = h = 260
        outer = 126.0
        ring_rgb = (0.14, 0.145, 0.15)
        cone_rgb = (0.045, 0.045, 0.045)
        reach = 24
        seed = 21
    elif kind == "medium":
        w = h = 130
        outer = 62.0
        ring_rgb = (0.17, 0.17, 0.18)
        cone_rgb = (0.30, 0.24, 0.15)
        reach = 18
        seed = 22
    else:
        raise ValueError(kind)

    if paper:
        cone_rgb = paper
    k = outer / 126.0
    ring_in = 112.0 * k
    sur_in = 92.0 * k
    cap_r = 34.0 * k
    depth = 26.0 * k
    ring_z = 4.0 * k
    sur_bump = 7.0 * k
    cap_bulge = 10.0 * k
    screw_r = 119.0 * k
    hex_r = 4.2 * k
    cone_rough = 0.75
    cap_rough = 0.45

    def screw_mask(X, Y):
        m = np.zeros(X.shape, dtype=bool)
        for i in range(8):
            a = 2.0 * np.pi * i / 8.0 + 0.15
            cx = screw_r * np.cos(a)
            cy = screw_r * np.sin(a)
            dx = X - cx
            dy = Y - cy
            hd = np.maximum(np.abs(dx), 0.5 * np.abs(dx) + 0.8660254 * np.abs(dy))
            m |= hd < hex_r
        return m

    def height(X, Y):
        r = np.hypot(X, Y)
        th = np.arctan2(Y, X)
        z = np.zeros_like(r)

        ring = (r >= ring_in) & (r <= outer)
        z = np.where(ring, ring_z + 0.18 * k * np.sin(th * 3.0 + r * 0.35 / k), z)

        sur = (r >= sur_in) & (r < ring_in)
        t = np.clip((r - sur_in) / (ring_in - sur_in), 0.0, 1.0)
        zs = ring_z * t + 5.0 * k * np.sin(np.pi * t)
        z = np.where(sur, zs, z)

        cone = (r >= cap_r) & (r < sur_in)
        tc = np.clip((sur_in - r) / (sur_in - cap_r), 0.0, 1.0)
        fibre = (0.11 * np.sin(th * 44.0 + 0.4 * np.sin(r * 0.45 / k)) + 0.07 * np.sin(r * 2.2 / k)) * k
        zc = -depth * tc + fibre * np.sin(np.pi * tc)
        z = np.where(cone, zc, z)

        cap = r < cap_r
        dome = np.sqrt(np.maximum(0.0, 1.0 - (r / cap_r) ** 2))
        zcap = -depth + cap_bulge * dome
        z = np.where(cap, zcap, z)

        z = np.where(screw_mask(X, Y), ring_z + 1.1 * k, z)
        return z

    def material(X, Y):
        r = np.hypot(X, Y)
        th = np.arctan2(Y, X)
        base = col(X, (0.0, 0.0, 0.0))
        metal = np.zeros_like(r)
        rough = np.ones_like(r) * 0.8

        ring = (r >= ring_in) & (r <= outer)
        f = 0.92 + 0.08 * np.sin(th[ring] * 3.0 + r[ring] * 0.35 / k)
        base[ring] = np.array(ring_rgb)[None, :] * f[:, None]
        metal[ring] = 0.85
        rough[ring] = 0.42

        sur = (r >= sur_in) & (r < ring_in)
        base[sur] = np.array((0.015, 0.015, 0.017))
        metal[sur] = 0.0
        rough[sur] = 0.62

        cone = (r >= cap_r) & (r < sur_in)
        tex = 1.0 + 0.12 * np.sin(th * 44.0 + 0.4 * np.sin(r * 0.45 / k)) + 0.07 * np.sin(r * 2.2 / k)
        base[cone] = np.array(cone_rgb)[None, :] * tex[cone, None]
        metal[cone] = 0.0
        rough[cone] = cone_rough

        cap = r < cap_r
        base[cap] = np.array((0.03, 0.03, 0.032))
        metal[cap] = 0.0
        rough[cap] = cap_rough

        sm = screw_mask(X, Y)
        base[sm] = np.array((0.34, 0.35, 0.37))
        metal[sm] = 1.0
        rough[sm] = 0.28
        return base, metal, rough

    def keep(X, Y):
        return np.hypot(X, Y) < outer

    return photo(w, h, 2, height, material, keep, reach, ss=ss, rays=rays, grain=0.008, seed=seed)


def tweeter(ss=3, rays=14):
    w = h = 110
    half = 52.0
    cr = 8.0

    def keep(X, Y):
        return rrect(X, Y, half, half, cr) < 0.0

    def height(X, Y):
        s = rrect(X, Y, half, half, cr)
        r = np.hypot(X, Y)
        z = 2.0 + 0.8 * (1.0 - smooth(-6.0, 0.0, s))

        horn = (r >= 15.5) & (r <= 34.0)
        t = np.clip((r - 15.5) / (34.0 - 15.5), 0.0, 1.0)
        z = np.where(horn, z + 3.5 * np.sin(np.pi * t), z)

        dome = r < 15.0
        zd = 2.8 + 9.5 * np.sqrt(np.maximum(0.0, 1.0 - (r / 15.0) ** 2))
        z = np.where(dome, zd, z)

        for cx, cy in ((-38.0, -38.0), (38.0, -38.0), (-38.0, 38.0), (38.0, 38.0)):
            m = np.hypot(X - cx, Y - cy) < 3.2
            z = np.where(m, 3.8, z)
        return z

    def material(X, Y):
        r = np.hypot(X, Y)
        base = col(X, (0.025, 0.025, 0.028))
        metal = np.full(r.shape, 0.75)
        rough = np.full(r.shape, 0.40)

        horn = (r >= 15.5) & (r <= 34.0)
        base[horn] = np.array((0.09, 0.09, 0.10))
        metal[horn] = 0.88
        rough[horn] = 0.30

        dome = r < 15.0
        base[dome] = np.array((0.88, 0.90, 0.92))
        metal[dome] = 1.0
        rough[dome] = 0.22

        for cx, cy in ((-38.0, -38.0), (38.0, -38.0), (-38.0, 38.0), (38.0, 38.0)):
            m = np.hypot(X - cx, Y - cy) < 3.2
            base[m] = np.array((0.55, 0.56, 0.58))
            metal[m] = 1.0
            rough[m] = 0.25
        return base, metal, rough

    return photo(w, h, 2, height, material, keep, 14, ss=ss, rays=rays, grain=0.008, seed=31)


def vis(ss=3, rays=14):
    W = H = 40

    def height(X, Y):
        r = np.hypot(X, Y)
        dome = 1.0 + 4.0 * (1.0 - (r / 16.0) ** 2)
        hex_norm = np.maximum(
            np.maximum(np.abs(X), np.abs(0.5 * X + 0.8660254037844386 * Y)),
            np.abs(0.5 * X - 0.8660254037844386 * Y)
        )
        hexm = hex_norm <= 6.5
        z = np.where(r <= 16.0, dome, 0.4)
        z = np.where(r > 18.5, 0.0, z)
        z = np.where(hexm, -2.0, z)
        return z

    def material(X, Y):
        r = np.hypot(X, Y)
        hex_norm = np.maximum(
            np.maximum(np.abs(X), np.abs(0.5 * X + 0.8660254037844386 * Y)),
            np.abs(0.5 * X - 0.8660254037844386 * Y)
        )
        hexm = hex_norm <= 6.5
        washer = (r > 16.0) & (r <= 18.5)
        base = np.zeros(X.shape + (3,), dtype=float)
        base[...] = 0.72
        base[washer] = (0.01, 0.01, 0.01)
        base[hexm] = (0.004, 0.004, 0.004)
        metal = np.ones(X.shape, dtype=float)
        metal[washer | hexm] = 0.0
        rough = np.full(X.shape, 0.2, dtype=float)
        rough[washer] = 0.55
        rough[hexm] = 0.6
        return base, metal, rough

    def inside(X, Y):
        r = np.hypot(X, Y)
        return r <= 18.5

    return photo(W, H, 3, height, material, inside, reach=8, ss=ss, rays=rays, grain=0.004, seed=17)


def prise(ss=3, rays=14):
    W = H = 72

    def height(X, Y):
        r = np.hypot(X, Y)
        theta = np.arctan2(Y, X)
        z = np.zeros_like(r)
        hole = r <= 12.0
        lip = (r > 12.0) & (r <= 14.0)
        ring = (r > 14.0) & (r <= 24.0)
        nut = (r > 24.0) & (r <= 31.0)
        z = np.where(hole, -30.0, z)
        z = np.where(lip, 6.5, z)
        z = np.where(ring, 5.0 + 1.5 * (24.0 - r) / 10.0, z)
        z = np.where(nut, 5.0 + 0.35 * np.cos(48.0 * theta), z)
        z = np.where(r > 31.0, 0.0, z)
        return z

    def material(X, Y):
        r = np.hypot(X, Y)
        hole = r <= 12.0
        base = np.zeros(X.shape + (3,), dtype=float)
        base[...] = 0.72
        base[hole] = (0.004, 0.004, 0.004)
        metal = np.ones(X.shape, dtype=float)
        metal[hole] = 0.0
        rough = np.full(X.shape, 0.2, dtype=float)
        rough[hole] = 0.6
        return base, metal, rough

    def inside(X, Y):
        r = np.hypot(X, Y)
        return r <= 31.0

    return photo(W, H, 3, height, material, inside, reach=10, ss=ss, rays=rays, grain=0.004, seed=19)


def pied(ss=3, rays=14):
    W = 200
    H = 26

    def height(X, Y):
        dx = np.maximum(np.abs(X) - (98.0 - 3.0), 0.0)
        dy = np.maximum(np.abs(Y + 5.0) - (6.0 - 3.0), 0.0)
        plate = (
            (np.hypot(dx, dy) <= 3.0)
            & (np.abs(X) <= 98.0)
            & (np.abs(Y + 5.0) <= 6.0)
        )
        crossbar = (np.abs(X) <= 60.0) & (Y >= 1.0) & (Y <= 11.0)
        t = np.clip((Y + 11.0) / 2.0, 0.0, 1.0)
        z_plate = 1.0 - 0.35 * np.sqrt(np.maximum(0.0, 1.0 - t * t))
        z = np.where(plate, z_plate, 0.0)
        z = np.where(crossbar, np.maximum(z, 0.8), z)
        return z

    def material(X, Y):
        base = np.zeros(X.shape + (3,), dtype=float)
        base[...] = 0.02
        metal = np.zeros(X.shape, dtype=float)
        rough = np.full(X.shape, 0.35, dtype=float)
        return base, metal, rough

    def inside(X, Y):
        dx = np.maximum(np.abs(X) - (98.0 - 3.0), 0.0)
        dy = np.maximum(np.abs(Y + 5.0) - (6.0 - 3.0), 0.0)
        plate = (
            (np.hypot(dx, dy) <= 3.0)
            & (np.abs(X) <= 98.0)
            & (np.abs(Y + 5.0) <= 6.0)
        )
        crossbar = (np.abs(X) <= 60.0) & (Y >= 1.0) & (Y <= 11.0)
        return plate | crossbar

    return photo(W, H, 3, height, material, inside, reach=8, ss=ss, rays=rays, grain=0.004, seed=23)


PARTS = {
    "vis": vis,
    "prise": prise,
    "pied": pied,
    "volume-noir": partial(knob, True, False),
    "volume-alu": partial(knob, True, True),
    "bouton-noir": partial(knob, False, False),
    "bouton-alu": partial(knob, False, True),
    "touche-noire": partial(key, False),
    "touche-alu": partial(key, True),
    "tirette": tirette,
    "bobine": bobine,
    "woofer": partial(speaker, "woofer"),
    "medium": partial(speaker, "medium"),
    "tweeter": tweeter,
    "brosse-noir": partial(brushed, False),
    "brosse-alu": partial(brushed, True),
}

CHAMPAGNE, TITANE, IVOIRE = (1.0, 0.89, 0.70), (0.52, 0.48, 0.43), (1.12, 1.07, 0.95)
for nom, teinte in (("champagne", CHAMPAGNE), ("titane", TITANE), ("ivoire", IVOIRE)):
    PARTS["volume-" + nom] = partial(tinted, partial(knob, True, True), teinte)
    PARTS["bouton-" + nom] = partial(tinted, partial(knob, False, True), teinte)
    PARTS["touche-" + nom] = partial(tinted, partial(key, True), teinte)
    if nom != "ivoire":
        PARTS["brosse-" + nom] = partial(tinted, partial(brushed, True), (0.40, 0.37, 0.33) if nom == "titane" else teinte)  # darker than the knobs: cream letters must read 7:1
for nom, papier in (("blanc", (0.72, 0.71, 0.68)), ("kevlar", (0.62, 0.42, 0.05)), ("noir", (0.03, 0.03, 0.032))):
    PARTS["medium-" + nom] = partial(speaker, "medium", papier)
    if nom != "noir":
        PARTS["woofer-" + nom] = partial(speaker, "woofer", papier)
PARTS["corne"] = corne

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "hifi")
os.makedirs(OUT, exist_ok=True)


def save(name, ss=3, rays=14):
    img = PARTS[name](ss=ss, rays=rays)
    arr = (np.clip(img, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    path = os.path.join(OUT, name + ".webp")
    Image.fromarray(arr, "RGBA").save(path, "WEBP", quality=92, method=6, exact=True)
    return path


def test():
    k = PARTS["bouton-alu"](ss=2, rays=6)
    H, W = k.shape[:2]
    assert k[H // 2, W // 2, 3] > 0.5
    assert k[0, 0, 3] < 0.5

    kn = PARTS["bouton-noir"](ss=2, rays=6)
    ma = k[..., :3][k[..., 3] > 0.5].mean()
    mn = kn[..., :3][kn[..., 3] > 0.5].mean()
    assert ma > mn

    wimg = PARTS["medium"](ss=1, rays=5)
    H, W = wimg.shape[:2]
    assert wimg[H // 2, W // 2, 3] > 0.5

    yy, xx = np.mgrid[0:H, 0:W]
    rad = np.hypot(xx - (W - 1) / 2.0, yy - (H - 1) / 2.0) / 2.0
    alpha = wimg[..., 3]
    cone_m = (rad >= 20.0) & (rad <= 40.0) & (alpha > 0.5)
    ring_m = (rad >= 57.0) & (rad <= 61.0) & (alpha > 0.5)
    cone_l = wimg[..., :3][cone_m].mean()
    ring_l = wimg[..., :3][ring_m].mean()
    assert cone_l > ring_l, "a paper cone, brighter than its ring"

    b = PARTS["brosse-alu"](ss=2, rays=6)
    assert np.abs(b[:, 0, :3] - b[:, -1, :3]).mean() < 0.02

    print("ok")


def main():
    if "--test" in sys.argv:
        return test()
    names = sys.argv[1:] or list(PARTS)
    with Pool(3) as pool:
        pool.map(save, names)


if __name__ == "__main__":
    main()
