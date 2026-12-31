"""Photographs of fader caps that never existed: a modelled cap (shoulders, a hollow for the finger, grip ridges, a painted
line) in satin plastic or brushed aluminium, lit by soft boxes and seen from above. One picture per size and per direction of
travel, because the light always comes from the top of the screen.

  python3 scripts/render_faders.py [folder] [names]     writes public/faders/*.webp (the caps, two round knobs, the name plate)
  python3 scripts/render_faders.py --test       checks the model and the light"""
import sys, os
from multiprocessing import Pool
import numpy as np
from PIL import Image

SS = 8        # sub-pixels per side
RAYS = 24     # light paths per sub-pixel: 1536 per pixel of the picture
# picture: travel (v: up and down, h: left and right), length along the travel, width across it (CSS pixels), ridges per side, pixels per CSS pixel
CAPS = {
    "noir-h-s": ("h", 13, 22, 2, 2), "noir-h-m": ("h", 17, 30, 3, 2), "alu-h-m": ("h", 17, 30, 3, 2), "alu-h-l": ("h", 22, 40, 4, 2),
    "noir-v-s": ("v", 14, 22, 2, 2), "noir-v-m": ("v", 20, 30, 3, 2), "noir-v-l": ("v", 26, 40, 4, 2),
    "noir-v-x": ("v", 36, 60, 4, 3), "alu-h-x": ("h", 32, 60, 4, 3),   # for a thumb, on a phone
    **{f"{c}-v-s": ("v", 13, 20, 2, 3) for c in ("blanc", "vert", "rouge", "jaune", "gris", "bleu", "orange")},   # the levers of a CS-80, the sliders of a Buchla
    **{f"{c}-v-l": ("v", 20, 26, 0, 3) for c in ("blanc", "brun", "ebene")},   # the drawbars of an organ
}
FINISH = {  # base colour, metal, roughness across and along the brushing, grain
    "noir": dict(base=(0.030, 0.031, 0.034), metal=0.0, rough=(0.33, 0.33), grain=0.012),
    "alu": dict(base=(0.80, 0.805, 0.815), metal=1.0, rough=(0.20, 0.40), grain=0.03),
    **{k: dict(base=c, metal=0.0, rough=(0.36, 0.36), grain=0.010) for k, c in {   # coloured plastics
        "blanc": (0.62, 0.62, 0.61), "vert": (0.015, 0.21, 0.13), "rouge": (0.42, 0.018, 0.012), "jaune": (0.62, 0.40, 0.012), "gris": (0.16, 0.165, 0.17), "bleu": (0.022, 0.10, 0.30),
        "orange": (0.62, 0.13, 0.01), "azur": (0.035, 0.27, 0.62), "sable": (0.11, 0.065, 0.032), "brun": (0.075, 0.028, 0.012), "ebene": (0.012, 0.012, 0.012), "ivoire": (0.60, 0.53, 0.38)}.items()},
}
# the round knobs of the synthesizers: skirt (radius, height, how it leans), number of flutes and their depth, cap (radius, height, metal), dish
KNOBS = {
    "alu": None, "noir": None,
    "moog": dict(skirt=(33, 9, 0.5), flutes=(20, 1.5), cap=(21, 16, True)),        # black fluted skirt, spun aluminium on top: Moog, Sequential, Oberheim
    "korg": dict(skirt=(31, 7, 0.9), flutes=(0, 0), cap=(19, 19, False)),          # a black cone with a flat top
    **{c: dict(skirt=(30, 13, 0.25), flutes=(9, 2.6), cap=(0, 0, False), finish=c) for c in ("bleu", "orange", "rouge")},   # nine wide flutes: Buchla
    "rubis": dict(skirt=(33, 8, 0.6), flutes=(0, 0), cap=(20, 13, True), finish="rouge"),      # a red ring around turned aluminium: Europa
    **{k: dict(skirt=(32, 8, 0.7), flutes=(0, 0), cap=(24, 14, False), finish=f) for k, f in (("azur", "azur"), ("citron", "jaune"), ("sable", "sable"), ("carmin", "rouge"))},   # Malström, Grain, Humana
    "ivoire": dict(skirt=(33, 8, 0.7), flutes=(0, 0), cap=(22, 17, False), finish="ivoire"),
    "roue": dict(skirt=(36, 12, 0.2), flutes=(60, 0.35), cap=(31, 13.5, True)),        # the big wheel of a Synclavier; the page draws its hollow, which turns
}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def profile(t, c, T, C, ridges):
    """Height of the cap, t along the travel and c across it, all in CSS pixels."""
    a, w = np.abs(t), np.abs(c)
    end, side = T / 2 - 0.15 * T, C / 2 - 0.11 * T            # where the faces start
    top = 0.42 * T - 0.135 * T * np.cos(np.clip(a / end, 0, 1) * np.pi / 2) ** 1.5   # the finger rests in the hollow
    lo, hi = 0.13 * T, end - 0.02 * T                         # grip: rounded ridges between the line and the shoulders
    grip = 0.5 - 0.5 * np.cos(2 * np.pi * np.clip((a - lo) / (hi - lo), 0, 1) * ridges)
    top = top + 0.30 * (hi - lo) / max(1, ridges) * (ridges > 0) * (grip - 0.5) * smooth(side - 0.02 * T, side - 0.10 * T, w) * ((a > lo) & (a < hi))
    face_t, face_c = 0.42 * T - (a - end) * 0.95, 0.42 * T - (w - side) * 1.05   # the four faces lean outwards
    k = 0.05 * T                                              # and every edge is rounded
    def smin(p, q): h = np.clip(0.5 + 0.5 * (q - p) / k, 0, 1); return q + (p - q) * h - k * h * (1 - h)
    return smin(smin(top, face_t), face_c)


def inside(t, c, T, C):
    r = 0.13 * T
    x, y = np.maximum(np.abs(t) - (T / 2 - r), 0), np.maximum(np.abs(c) - (C / 2 - r), 0)
    return np.hypot(x, y) <= r


def studio(d, metal):
    """What the room sends back from the direction d: a long soft box above the screen, a weaker one below, the ceiling."""
    a, b = np.degrees(np.arctan2(-d[..., 1], d[..., 2])), np.degrees(np.arctan2(d[..., 0], np.hypot(d[..., 1], d[..., 2])))
    box = lambda a0, a1, b0, b1, s: smooth(a0 - s, a0 + s, a) * smooth(a1 + s, a1 - s, a) * smooth(b0 - s, b0 + s, b) * smooth(b1 + s, b1 - s, b)
    key = box(26, 88, -66, 48, 9) * (0.22 + 0.78 * smooth(92, 38, a)) * (0.7 + 0.3 * smooth(45, -50, b))
    glint, low, side = box(58, 63, -58, 40, 2.5), box(-80, -56, -46, 56, 8), box(-30, 60, -84, -60, 7)
    ceiling, floor = smooth(-80, 65, a), smooth(92, 100, np.abs(a))
    m = metal[..., 0]
    light = lambda x, r, g, bl: x[..., None] * np.array([r, g, bl])
    return (light(key * (9.5 - 6.9 * m) + glint * (15 - 12.5 * m), 1, 0.985, 0.955) + light(low * (1.7 - 1.0 * m), 0.93, 0.97, 1.06) + light(side * (2.6 - 1.7 * m), 1, 1, 1.03)
            + light((0.07 + (0.40 - 0.13 * m) * ceiling + 0.05 * m) * (1 - 0.8 * floor), 1, 1, 1.03))


def tone(x):  # film curve, then the screen
    x = np.maximum(x, 0); y = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)
    return np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.power(np.maximum(y, 1e-9), 1 / 2.4) - 0.055)


def shade(P, Nk, tx, ax, ay, f0k, basek, metalk, height, reach, slack, rays, rng):
    """Light received by the points P: ax and ay are the roughness along tx and across it."""
    total = np.zeros_like(P)

    def free(d):  # does the light reach the point, or is a shoulder or a ridge in the way?
        ok, step = np.ones(len(P), bool), np.linspace(0.06, 1, 14) ** 1.5 * reach
        for s in step:
            q = P + d * s
            ok &= q[:, 2] >= height(q[:, 0], q[:, 1]) - slack
        return ok[:, None]

    ty = np.cross(Nk, tx)
    for i in range(rays):
        u1, u2 = rng.random(len(P)), rng.random(len(P))
        # mirror part: micro-facets of the surface
        r, a = np.sqrt(u1 / (1 - u1 + 1e-6)), 2 * np.pi * u2
        m = (ax * r * np.cos(a))[:, None] * tx + (ay * r * np.sin(a))[:, None] * ty + Nk; m /= np.linalg.norm(m, axis=-1, keepdims=True)
        vm = m[:, 2:3]; d = 2 * vm * m - np.array([0, 0, 1.0])
        fres = f0k + (1 - f0k) * (1 - np.clip(vm, 0, 1)) ** 5
        lit = np.sum(d * Nk, -1, keepdims=True) > 0
        total += np.where(lit, fres * studio(d, metalk) * np.where(free(d), 1, 0.10), 0)
        # matt part
        r, a = np.sqrt(rng.random(len(P))), 2 * np.pi * rng.random(len(P))
        d = (r * np.cos(a))[:, None] * tx + (r * np.sin(a))[:, None] * ty + np.sqrt(1 - r * r)[:, None] * Nk
        total += (1 - metalk) * (1 - fres) * basek * studio(d, metalk) * np.where(free(d), 1, 0.12)
    return total / rays


def render(axis, T, C, ridges, scale, finish, ss=SS, rays=RAYS, seed=7):
    rng, F = np.random.default_rng(seed), FINISH[finish]
    W, H = (C, T) if axis == "v" else (T, C)
    n = scale * ss
    xs, ys = (np.arange(W * n) + 0.5) / n - W / 2, (np.arange(H * n) + 0.5) / n - H / 2
    X, Y = np.meshgrid(xs, ys)
    tc = (lambda x, y: (y, x)) if axis == "v" else (lambda x, y: (x, y))
    height = lambda x, y: profile(*tc(x, y), T, C, ridges)
    e = 0.04
    Z = height(X, Y)
    gx, gy = (height(X + e, Y) - height(X - e, Y)) / (2 * e), (height(X, Y + e) - height(X, Y - e)) / (2 * e)
    # grain: fine and even on plastic, long streaks across the travel on brushed metal
    g = rng.normal(size=(2, *X.shape))
    if F["metal"]:
        k = np.ones(6 * n) / np.sqrt(6 * n)
        g = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), 2 if axis == "v" else 1, g)
    gx, gy = gx + F["grain"] * g[0], gy + F["grain"] * g[1]
    N = np.stack([-gx, -gy, np.ones_like(gx)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    t, c = tc(X, Y)
    band, line = np.abs(t) < 0.10 * T, np.abs(t) < max(0.55, 0.042 * T)   # black inlay, painted line
    if finish not in ("noir", "alu"): band, line = np.abs(t) < (0.05 * T if ridges else 0), np.zeros_like(band)   # dyed by the page: only a black index
    paint, inlay = line[..., None], (band & ~line)[..., None]
    base = np.where(paint, 0.80, np.where(inlay, 0.02, np.array(F["base"])))
    metal = np.where(line | band, 0.0, F["metal"])[..., None]
    f0 = 0.045 * (1 - metal) + base * metal
    ra, rl = F["rough"]                                         # across the brushing, along it
    rx, ry = (rl, ra) if axis == "v" else (ra, rl)
    ax, ay = np.where(line | band, 0.12, (rx if F["metal"] else ra) ** 2 if not F["metal"] else rx * rx), np.where(line | band, 0.12, ra ** 2 if not F["metal"] else ry * ry)
    keep = inside(t, c, T, C)
    P, Nk = np.stack([X, Y, Z], -1)[keep], N[keep]
    ax, ay, f0k, basek, metalk = ax[keep], ay[keep], np.broadcast_to(f0, N.shape)[keep], np.broadcast_to(base, N.shape)[keep], np.broadcast_to(metal, N.shape[:2] + (1,))[keep]
    # a frame around each normal
    tx = np.cross(np.array([0.0, 1.0, 0.0]), Nk); tx /= np.linalg.norm(tx, axis=-1, keepdims=True)
    total = shade(P, Nk, tx, ax, ay, f0k, basek, metalk, height, 0.75 * T, 0.015 * T, rays, rng)
    out = np.zeros((*X.shape, 4)); out[keep, :3] = total * 0.62; out[..., 3] = keep
    out[..., :3] *= out[..., 3:]
    small = out.reshape(H * scale, ss, W * scale, ss, 4).mean((1, 3))     # light is averaged before the film curve
    rgb = tone(small[..., :3] / np.maximum(small[..., 3:], 1e-6))
    return np.concatenate([rgb, small[..., 3:]], -1)


def knob(shape, scale=2.4, ss=6, rays=RAYS, seed=7):
    """A round knob from above, in the 100 x 100 frame of HwKnob, with its shadow on the panel. The pointer is not in the
    picture: the page turns a line over it, and the light stays put."""
    finish = shape if KNOBS[shape] is None else KNOBS[shape].get("finish", "noir")
    rng, F, R, n = np.random.default_rng(seed), FINISH[finish], 32 if KNOBS[shape] is None else KNOBS[shape]["skirt"][0], round(100 * scale)
    a = (np.arange(n * ss) + 0.5) / (scale * ss) - 50
    X, Y = np.meshgrid(a, a)

    K = KNOBS[shape]
    def height(x, y):
        r, t = np.hypot(x, y), np.arctan2(y, x)
        if K:
            (sr, sh, lean), (fn, fd), (cr, ch, _) = K["skirt"], K["flutes"], K["cap"]
            q = r + (fd * (0.5 - 0.5 * np.cos(fn * t)) ** (0.6 if fn < 12 else 1) * smooth(cr + 1, sr - 2, r) if fn else 0)
            z = sh - np.clip(q - (cr + 1.5), 0, None) * lean * sh / sr - 0.55 * np.clip(q - (sr - 3), 0, None) ** 2
            if cr: z = np.maximum(z, ch - 0.45 * np.clip(r - (cr - 1.8), 0, None) ** 2 * 1.4 - 0.7 * np.clip(1 - (r / cr) ** 2, 0, 1))
            return np.where(q < sr, np.maximum(z, 0.4), 0)
        if F["metal"]:  # turned aluminium: a dish for the finger, a bevel cut with a diamond, a fine knurl on the side
            z = 15 - 1.6 * np.clip(1 - (r / 25.5) ** 2, 0, 1) - np.clip(r - 25.5, 0, 1.6) - np.clip(r - 27.1, 0, None) * 1.9 + 0.16 * np.cos(80 * t) * smooth(27.6, 28.8, r)
        else:           # moulded plastic: a flat top, a rounded edge, twenty-eight ribs for the grip
            q = r + 0.8 * (0.5 - 0.5 * np.cos(28 * t)) * smooth(23, 27, r)
            z = np.where(q < R, 14 - 0.9 * (q / 23) ** 2 - 0.16 * np.clip(q - 22.5, 0, None) ** 2, 0)
        return np.where(r < R, z, 0)

    r, e = np.hypot(X, Y), 0.05
    gx, gy = (height(X + e, Y) - height(X - e, Y)) / (2 * e), (height(X, Y + e) - height(X, Y - e)) / (2 * e)
    if F["metal"]:  # the marks of the lathe are rings
        ring = np.interp(r, np.arange(0, 80, 0.12), np.convolve(rng.normal(size=667), np.ones(3) / 3, "same")) * 0.06 * (r < 27.1)
        gx, gy = gx + ring * X / np.maximum(r, 1e-3), gy + ring * Y / np.maximum(r, 1e-3)
    else:
        gx, gy = gx + F["grain"] * rng.normal(size=X.shape), gy + F["grain"] * rng.normal(size=X.shape)
    keep = height(X, Y) > 0
    N = np.stack([-gx, -gy, np.ones_like(gx)], -1)[keep]; N /= np.linalg.norm(N, axis=-1, keepdims=True)
    top = (r < K["cap"][0])[keep][:, None] if K and K["cap"][2] else None; alu = FINISH["alu"]
    P, base, metal = np.stack([X, Y, height(X, Y)], -1)[keep], np.broadcast_to(np.array(F["base"]), N.shape), np.full((len(N), 1), F["metal"])
    if top is not None: base, metal = np.where(top, np.array(alu["base"]), base), np.where(top, 1.0, metal)
    away = np.stack([X, Y, np.zeros_like(X)], -1)[keep] + [1e-6, 0, 0]              # grooves run around: rough outwards, smooth along
    tx = away - np.sum(away * N, -1, keepdims=True) * N; tx /= np.linalg.norm(tx, axis=-1, keepdims=True)
    ax, ay = (0.50 ** 2, 0.09 ** 2) if F["metal"] else (0.27 ** 2, 0.27 ** 2)
    if top is not None: ax, ay = np.where(top[:, 0], 0.50 ** 2, ax), np.where(top[:, 0], 0.09 ** 2, ay)
    out = np.zeros((*X.shape, 4)); out[keep, :3] = shade(P, N, tx, ax, ay, 0.045 * (1 - metal) + base * metal, base, metal, height, 12, 0.3, rays, rng) * 0.62; out[..., 3] = keep
    small = out.reshape(n, ss, n, ss, 4).mean((1, 3)); alpha = small[..., 3:]
    rgb = tone(small[..., :3] / np.maximum(alpha, 1e-6))
    u = (np.arange(n) + 0.5) / scale - 50; near, far = np.hypot(u[None, :], u[:, None] - 2.5), np.hypot(u[None, :] - 0.8, u[:, None] - 9)
    dark = (1 - (1 - 0.62 * (1 - smooth(R - 4, R + 4, near))) * (1 - 0.58 * (1 - smooth(R - 14, min(R + 8, 40.5), far))))[..., None] * (1 - alpha)   # dark where it touches the panel, long and soft below: the light is above
    return np.concatenate([rgb * alpha / np.maximum(alpha + dark, 1e-6), alpha + dark], -1)


def periodic(h, w, rows, cols, seed):
    """Noise that joins at its four edges: rows and cols are the smallest sizes left along each side."""
    g = np.fft.rfft2(np.random.default_rng(seed).normal(size=(h, w))); ky, kx = np.fft.fftfreq(h) * h, np.arange(g.shape[1])
    n = np.fft.irfft2(g * np.exp(-((ky[:, None] / rows) ** 2 + (kx[None] / cols) ** 2) / 2), (h, w)); return n / np.abs(n).max()


def wood(w=640, h=256, seed=11):
    """Grain along the width, grey: the page gives it its colour (walnut, mahogany, rosewood)."""
    y = np.arange(h)[:, None] / h; rings = 19 * y + 1.5 * periodic(h, w, 2.2, 1.1, seed) + 0.22 * periodic(h, w, 16, 2, seed + 1); f = rings - np.floor(rings)
    band = 0.75 + 0.25 * periodic(h, w, 3, 1, seed + 5); v = 0.86 - 0.20 * band * f ** 2.4 * (1 - smooth(0.90, 1.0, f)) + 0.09 * periodic(h, w, 120, 1.6, seed + 2) + 0.05 * periodic(h, w, 5, 2, seed + 3)
    pores = periodic(h, w, 125, 16, seed + 4); v = v - 0.45 * np.clip(pores - 0.36, 0, 1); return np.repeat(np.clip(v, 0.2, 1)[..., None], 3, -1)


def tolex(n=180, seed=5):
    """The black grained cloth of the travelling cases, lit from the top left. Grey: the page darkens it."""
    b = periodic(n, n, 34, 34, seed); b = np.sign(b) * np.abs(b) ** 0.55; dy, dx = np.roll(b, 1, 0) - b, np.roll(b, 1, 1) - b
    return np.repeat(np.clip(0.5 + 0.85 * (dx * 0.6 + dy), 0.06, 1)[..., None], 3, -1)


def plate(w=600, h=80, seed=7):
    """Brushed aluminium for the name plates: streaks along the width that join at both ends, so that the picture repeats."""
    g = np.fft.rfft(np.random.default_rng(seed).normal(size=(h, w)), axis=1); k = np.arange(g.shape[1])
    g = np.fft.irfft(g * (np.exp(-(k / 2.2) ** 2) + 0.25 * np.exp(-(k / 14) ** 2)), w, axis=1)   # long streaks, and shorter scratches
    return np.repeat(np.clip(0.80 + 0.030 * g / g.std(), 0, 1)[..., None], 3, -1)


# Keys and pads, cut in nine by the page (border-image, 16 px at each edge) so that one picture fits every size.
# colour, bevel, how deep the finger has hollowed it, shine, grain
BLOCS = {
    "gomme": ((0.105, 0.107, 0.112), 7.0, 0.00, 0.10, 0.050), "gomme-claire": ((0.40, 0.40, 0.41), 7.0, 0.00, 0.10, 0.045),   # silicone, like the pads of a sampler
    "noire": ((0.085, 0.087, 0.092), 3.4, 0.30, 0.34, 0.012), "grise": ((0.67, 0.675, 0.68), 3.4, 0.25, 0.26, 0.012), "creme": ((0.83, 0.79, 0.68), 3.4, 0.25, 0.22, 0.010),
    "blanche": ((0.88, 0.88, 0.86), 3.4, 0.25, 0.20, 0.008), "rouge": ((0.60, 0.075, 0.06), 3.4, 0.28, 0.30, 0.010), "orange": ((1.0, 0.58, 0.2), 3.4, 0.28, 0.26, 0.010),
    "jaune": ((0.86, 0.66, 0.12), 3.4, 0.28, 0.24, 0.010), "verte": ((0.40, 0.72, 0.46), 3.4, 0.28, 0.28, 0.010), "bleue": ((0.13, 0.27, 0.50), 3.4, 0.28, 0.30, 0.010), "turquoise": ((0.36, 0.72, 0.70), 3.4, 0.22, 0.22, 0.010), "rose": ((0.90, 0.56, 0.60), 3.4, 0.22, 0.22, 0.010),
}


def block(name, size=64, scale=2, margin=4, ss=3, seed=9):
    """One moulded key seen from above: rounded edges, a hollow for the finger, the soft box above it, its shadow under it. Alpha outside."""
    base, bevel, dish, shine, grain = BLOCS[name]; k = scale * ss; n = size * k; q = (np.arange(n) + 0.5) / k; x, y = np.meshgrid(q, q); half = size / 2 - margin; rad = 6.5 if bevel > 5 else 4.0
    def sdf(x, y, h, r): a, b = np.abs(x - size / 2) - h + r, np.abs(y - size / 2) - h + r; return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r
    d = sdf(x, y, half, rad); t = np.clip(-d / bevel, 0, 1); z = 3.0 * np.sqrt(1 - (1 - t) ** 2) + dish * (((x - size / 2) / half) ** 2 + ((y - size / 2) / half) ** 2)
    z = z + grain * 1.6 * np.kron(np.random.default_rng(seed).normal(size=(size * scale, size * scale)), np.ones((ss, ss))) / scale
    gy, gx = np.gradient(z, 1 / k); m = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); nx, ny = -gx * m, -gy * m   # y grows downwards: a slope facing the top has ny < 0
    light = 0.34 + 0.62 * np.clip(-0.62 * ny - 0.18 * nx + 0.76 * m, 0, None) - 0.16 * np.clip(ny, 0, None); glow = shine * (np.exp(-((ny + 0.52) / 0.17) ** 2) + 0.30 * np.exp(-((ny + 0.05) / 0.10) ** 2) * smooth(0.95, 0.1, y / size))
    c = np.asarray(base)[None, None] * light[..., None] * 1.12 + glow[..., None] * np.array([1.0, 0.985, 0.96]); c = c * (0.55 + 0.45 * smooth(0.0, 0.22, t))[..., None]
    a = np.clip(0.5 - d * k / 1.5, 0, 1); s = sdf(x, y - 1.4, half - 0.4, rad); shadow = 0.62 * np.exp(-np.clip(s, 0, None) ** 2 / 2.6)
    al = a + shadow * (1 - a); rgb = np.where(al[..., None] > 1e-6, c * a[..., None] / np.maximum(al, 1e-6)[..., None], 0); o = np.concatenate([np.clip(rgb, 0, 1) * al[..., None], al[..., None]], -1)
    o = o.reshape(size * scale, ss, size * scale, ss, 4).mean((1, 3)); return np.concatenate([o[..., :3] / np.maximum(o[..., 3:], 1e-6), o[..., 3:]], -1)


def screw(size=22, scale=3, ss=4, angle=0.5):
    """A cross-headed screw that has been turned a few times."""
    k = scale * ss; n = size * k; q = (np.arange(n) + 0.5) / k - size / 2; x, y = np.meshgrid(q, q); r = np.hypot(x, y); R = size * 0.40; c, s = np.cos(angle), np.sin(angle); u, v = np.abs(c * x + s * y), np.abs(-s * x + c * y)
    cross = np.minimum(np.maximum(u - R * 0.62, v - R * 0.15), np.maximum(v - R * 0.62, u - R * 0.15)); z = 2.2 * np.sqrt(np.clip(1 - (r / (R * 1.25)) ** 2, 0, 1)) - 1.5 * smooth(0.35, -0.35, cross)
    gy, gx = np.gradient(z, 1 / k); m = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); nx, ny = -gx * m, -gy * m; ring = 0.025 * np.sin(r * 17)
    v = 0.30 + 0.52 * np.clip(-0.7 * ny - 0.25 * nx + 0.55 * m, 0, None) + 0.35 * np.exp(-((ny + 0.36) / 0.12) ** 2) + ring; v = v * np.where(cross < 0, 0.42, 1); a = np.clip(0.5 - (r - R) * k / 1.5, 0, 1); sh = 0.6 * np.exp(-np.clip(np.hypot(x, y - 0.7) - R, 0, None) ** 2 / 0.9)
    al = a + sh * (1 - a); o = np.stack([v * a, v * a * 0.985, v * a * 0.95, al], -1).reshape(size * scale, ss, size * scale, ss, 4).mean((1, 3)); return np.concatenate([np.clip(o[..., :3] / np.maximum(o[..., 3:], 1e-6), 0, 1), o[..., 3:]], -1)


def paint(n=200, seed=21):
    """Sheet steel sprayed and baked: the fine orange peel of a rack front, lit from the top. Grey: the page gives it its colour."""
    b = periodic(n, n, 62, 62, seed) + 0.5 * periodic(n, n, 24, 24, seed + 1); dy, dx = np.roll(b, 1, 0) - b, np.roll(b, 1, 1) - b
    return np.repeat(np.clip(0.5 + 0.30 * (dx * 0.4 + dy) / dy.std() * 0.28, 0, 1)[..., None], 3, -1)


def test():
    im = render("v", 20, 30, 3, 2, "noir", ss=4, rays=8); h, w = im.shape[:2]; lum = im[..., :3].mean(-1)
    assert (h, w) == (40, 60) and im[0, 0, 3] < 0.6 and im[h // 2, w // 2, 3] == 1, "shape"
    assert lum[h // 2 - 1:h // 2 + 1, 10:-10].min() > 0.75, "the painted line reads"
    assert np.median(lum[4:-4, 8:-8]) < 0.45, "black stays black"
    assert lum[1:5, 10:-10].mean() > lum[-5:-1, 10:-10].mean(), "lit from the top"
    al = render("v", 20, 30, 3, 2, "alu", ss=4, rays=8)[..., :3].mean(-1)
    assert np.median(al) > np.median(lum) + 0.1, "aluminium is brighter"
    k = knob("alu", scale=1, ss=3, rays=10); m = k[..., :3].mean(-1)
    assert k[50, 50, 3] > 0.99 and k[0, 0, 3] == 0 and 0 < k[90, 50, 3] < 0.99, "a knob, and its shadow below it only"
    assert m[30:40, 47:53].mean() > 1.06 * m[47:53, 30:38].mean(), "turned metal: bright towards the light, dark across it"
    n = knob("noir", scale=1, ss=3, rays=10)[45:55, 45:55, :3].mean(); assert n < 0.45 < m[45:55, 45:55].mean(), "one black, one bright"
    b = knob("moog", scale=1, ss=3, rays=10)[..., :3].mean(-1); assert b[45:55, 45:55].mean() > 0.45 > b[45:55, 22:26].mean(), "bright cap, black skirt"
    b = wood(160, 96); assert np.abs(b[0] - b[-1]).mean() < 0.2 and np.abs(b[:, 0] - b[:, -1]).mean() < 0.03 and 0.5 < b.mean() < 0.95, "wood that joins at its edges"
    p = plate(); assert abs(p[:, 0] - p[:, -1]).max() < 0.05 and 0.02 < p.std() < 0.05, "the plate repeats without a seam"
    b = block("creme"); l = b[..., :3].mean(-1); assert b.shape == (128, 128, 4) and b[0, 0, 3] < 0.05 and b[64, 64, 3] > 0.99 and l[9:13, 64].mean() > l[114:119, 64].mean() + 0.05, "a key lit from the top"
    assert np.abs(b[40:88, 64, :3] - b[64, 64, :3]).max() < 0.16, "its middle can be stretched"; assert block("noire")[64, 64, :3].mean() < 0.25 < block("grise")[64, 64, :3].mean() < 0.9, "black and grey"
    v = screw(); assert v[33, 33, 3] > 0.99 and v[0, 0, 3] < 0.05 and v[33, 33, :3].mean() < 0.5, "a screw, dark in its cross"; q = paint(); assert abs(q.mean() - 0.5) < 0.02 and 0.01 < q.std() < 0.15, "paint"
    print("ok")


PLAIN = {"plaque": plate, "bois": wood, "tolex": tolex, "vis": screw, "peinture": paint}


def save(job):
    out, name = job
    px = PLAIN[name]() if name in PLAIN else block(name[7:]) if name.startswith("touche-") else render(*CAPS[name], name.split("-")[0]) if name in CAPS else knob(name.split("-")[1])
    im = Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)); f = os.path.join(out, f"{name}.webp")
    im.save(f, "WEBP", quality=95, method=6, exact=True)
    return f"{name} {im.size[0]}x{im.size[1]} {os.path.getsize(f)} octets"


if __name__ == "__main__":
    if "--test" in sys.argv: test(); sys.exit()
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public", "faders")
    os.makedirs(out, exist_ok=True)
    with Pool(4) as pool:
        for line in pool.imap(save, [(out, n) for n in [*CAPS, *(f"bouton-{k}" for k in KNOBS), *PLAIN, *(f"touche-{k}" for k in BLOCS)] if not sys.argv[2:] or n in sys.argv[2:]]): print(line, flush=True)
