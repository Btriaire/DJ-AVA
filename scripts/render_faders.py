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
}
FINISH = {  # base colour, metal, roughness across and along the brushing, grain
    "noir": dict(base=(0.030, 0.031, 0.034), metal=0.0, rough=(0.33, 0.33), grain=0.012),
    "alu": dict(base=(0.80, 0.805, 0.815), metal=1.0, rough=(0.20, 0.40), grain=0.03),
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
    top = top + 0.30 * (hi - lo) / ridges * (grip - 0.5) * smooth(side - 0.02 * T, side - 0.10 * T, w) * ((a > lo) & (a < hi))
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
    return (light(key * (9.5 - 8.0 * m) + glint * (15 - 12.5 * m), 1, 0.985, 0.955) + light(low * (1.7 - 1.0 * m), 0.93, 0.97, 1.06) + light(side * (2.6 - 1.7 * m), 1, 1, 1.03)
            + light((0.07 + 0.40 * ceiling + 0.09 * m) * (1 - 0.8 * floor), 1, 1, 1.03))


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


def knob(finish, scale=2.4, ss=6, rays=RAYS, seed=7):
    """A round knob from above, in the 100 x 100 frame of HwKnob, with its shadow on the panel. The pointer is not in the
    picture: the page turns a line over it, and the light stays put."""
    rng, F, R, n = np.random.default_rng(seed), FINISH[finish], 32, round(100 * scale)
    a = (np.arange(n * ss) + 0.5) / (scale * ss) - 50
    X, Y = np.meshgrid(a, a)

    def height(x, y):
        r, t = np.hypot(x, y), np.arctan2(y, x)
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
    P, base, metal = np.stack([X, Y, height(X, Y)], -1)[keep], np.broadcast_to(np.array(F["base"]), N.shape), np.full((len(N), 1), F["metal"])
    away = np.stack([X, Y, np.zeros_like(X)], -1)[keep] + [1e-6, 0, 0]              # grooves run around: rough outwards, smooth along
    tx = away - np.sum(away * N, -1, keepdims=True) * N; tx /= np.linalg.norm(tx, axis=-1, keepdims=True)
    ax, ay = (0.50 ** 2, 0.09 ** 2) if F["metal"] else (0.27 ** 2, 0.27 ** 2)
    out = np.zeros((*X.shape, 4)); out[keep, :3] = shade(P, N, tx, ax, ay, 0.045 * (1 - metal) + base * metal, base, metal, height, 12, 0.3, rays, rng) * 0.62; out[..., 3] = keep
    small = out.reshape(n, ss, n, ss, 4).mean((1, 3)); alpha = small[..., 3:]
    rgb = tone(small[..., :3] / np.maximum(alpha, 1e-6))
    u = (np.arange(n) + 0.5) / scale - 50; far = np.hypot(u[None, :], u[:, None] - 5)
    dark = (0.7 * (1 - smooth(R - 9, R + 9, far)))[..., None] * (1 - alpha)          # the shadow falls below, the light is above
    return np.concatenate([rgb * alpha / np.maximum(alpha + dark, 1e-6), alpha + dark], -1)


def plate(w=600, h=80, seed=7):
    """Brushed aluminium for the name plates: streaks along the width that join at both ends, so that the picture repeats."""
    g = np.fft.rfft(np.random.default_rng(seed).normal(size=(h, w)), axis=1); k = np.arange(g.shape[1])
    g = np.fft.irfft(g * (np.exp(-(k / 2.2) ** 2) + 0.25 * np.exp(-(k / 14) ** 2)), w, axis=1)   # long streaks, and shorter scratches
    return np.repeat(np.clip(0.80 + 0.030 * g / g.std(), 0, 1)[..., None], 3, -1)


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
    p = plate(); assert abs(p[:, 0] - p[:, -1]).max() < 0.05 and 0.02 < p.std() < 0.05, "the plate repeats without a seam"
    print("ok")


def save(job):
    out, name = job
    px = plate() if name == "plaque" else render(*CAPS[name], name.split("-")[0]) if name in CAPS else knob(name.split("-")[1])
    im = Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)); f = os.path.join(out, f"{name}.webp")
    im.save(f, "WEBP", quality=95, method=6, exact=True)
    return f"{name} {im.size[0]}x{im.size[1]} {os.path.getsize(f)} octets"


if __name__ == "__main__":
    if "--test" in sys.argv: test(); sys.exit()
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public", "faders")
    os.makedirs(out, exist_ok=True)
    with Pool(4) as pool:
        for line in pool.imap(save, [(out, n) for n in [*CAPS, "bouton-alu", "bouton-noir", "plaque"] if not sys.argv[2:] or n in sys.argv[2:]]): print(line, flush=True)
