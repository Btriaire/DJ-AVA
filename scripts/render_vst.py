#!/usr/bin/env python3
"""Renders top-down photographs of synthesizer parts using a path tracer.
Run with: python3 scripts/render_vst.py [names] or --test."""

import os
import sys
import math
import numpy as np
from PIL import Image
from functools import partial
from multiprocessing import Pool
from render_faders import shade, smooth, tone, periodic

def rrect(x, y, a, b, r):
    qx = np.abs(x) - (a - r)
    qy = np.abs(y) - (b - r)
    ox = np.maximum(qx, 0)
    oy = np.maximum(qy, 0)
    return np.sqrt(ox*ox + oy*oy) + np.minimum(np.maximum(qx, qy), 0) - r

def flat(X, base, metal, rough):
    H, W = X.shape
    base_arr = np.zeros((H, W, 3))
    base_arr[..., 0] = base[0]
    base_arr[..., 1] = base[1]
    base_arr[..., 2] = base[2]
    metal_arr = np.full((H, W), metal)
    rough_arr = np.full((H, W), rough)
    return base_arr, metal_arr, rough_arr

def photo(w, h, scale, height, material, keep, reach, slack=0.25, ss=4, rays=16, grain=0.010, seed=7):
    rng = np.random.default_rng(seed)
    n = scale * ss
    xs = (np.arange(w * n) + 0.5) / n - w / 2
    ys = (np.arange(h * n) + 0.5) / n - h / 2
    X, Y = np.meshgrid(xs, ys)
    e = 0.05
    
    H, W = X.shape
    Hh = height(X, Y)
    Hx = height(X + e, Y)
    Hxp = height(X - e, Y)
    Hy = height(X, Y + e)
    Hyp = height(X, Y - e)
    
    gx = (Hx - Hxp) / (2 * e)
    gy = (Hy - Hyp) / (2 * e)
    
    gx += grain * rng.normal(size=X.shape)
    gy += grain * rng.normal(size=X.shape)
    
    mask = keep(X, Y)
    N = np.stack([-gx, -gy, np.ones_like(gx)], axis=-1)
    N = N / (np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9)
    N = N[mask]
    
    base, metal, rough = material(X, Y)
    base = base[mask]
    metal = metal[mask].reshape(-1, 1)
    rough = rough[mask]
    
    tx = np.cross(np.array([0.0, 1.0, 0.0]), N)
    tx = tx / (np.linalg.norm(tx, axis=-1, keepdims=True) + 1e-9)
    
    f0 = 0.045 * (1 - metal) + base * metal
    ax = rough ** 2
    ay = rough ** 2
    
    P = np.stack([X, Y, Hh], -1)[mask]
    
    out = np.zeros((H, W, 4))
    out[mask, :3] = shade(P, N, tx, ax, ay, f0, base, metal, height, reach, slack, rays, rng) * 0.62
    out[..., 3] = mask.astype(float)
    
    out = out.reshape(h * scale, ss, w * scale, ss, 4).mean(axis=(1, 3))
    
    alpha = out[..., 3]
    rgb = out[..., :3]
    rgb = rgb / np.maximum(alpha, 1e-6)[..., np.newaxis]
    
    rgb = tone(rgb)
    return np.concatenate([rgb, alpha[..., np.newaxis]], axis=-1)

def white_key():
    w, h, scale = 40, 104, 3
    def height(X, Y):
        d = np.minimum(20 - np.abs(X), 52 - Y)
        z = 10 - 0.9 * (1 - smooth(0, 1.6, d)) - 0.35 * (1 - (X / 20) ** 2) * 0.5
        z = z - 0.0009 * np.abs(Y + 10) ** 1.8 * 0.5 - np.clip(Y - 47, 0, None) * 1.3   # a hair of slope along the key, then its front face
        return z
    def keep(X, Y):
        return (rrect(X, Y, 20, 52, 2.2) < 0) | (Y < 40)
    def material(X, Y):
        return flat(X, (0.80, 0.775, 0.70), 0, 0.30)
    return photo(w, h, scale, height, material, keep, 6, grain=0.0012, rays=28)

def black_key():
    w, h, scale = 24, 66, 3
    def height(X, Y):
        side = smooth(12, 8.6, np.abs(X))
        front = smooth(33, 24, Y)
        z = 1 + 11 * side * front
        z = z - 0.5*np.clip(1-(X/8.6)**2, 0, None)*front
        return z
    def keep(X, Y):
        return (rrect(X, Y, 12, 33, 2) < 0) | ((Y < 20) & (np.abs(X) < 12))
    def material(X, Y):
        return flat(X, (0.022, 0.022, 0.024), 0, 0.34)
    return photo(w, h, scale, height, material, keep, 10, grain=0.003, rays=28)

def rocker(color, up):
    w, h, scale = 30, 38, 3
    def height(X, Y):
        s = -1 if up else 1
        z = 4 + s * 0.13 * Y + 0.17 * np.abs(Y)
        o = rrect(X, Y, 15, 19, 3.5)
        i = rrect(X, Y, 10.5, 14.5, 1.5)
        bezel = 5.2*smooth(0,-1.8,o)*smooth(-0.4,0.8,i)
        rocker_z = z - 1.5 * (1 - smooth(0, -1.5, i))
        z = np.where(i < 0, rocker_z, bezel)
        return z
    def keep(X, Y):
        return rrect(X, Y, 15, 19, 3.5) < 0
    def material(X, Y):
        inner = rrect(X, Y, 10.5, 14.5, 1.5) < 0
        base = np.zeros((X.shape[0], X.shape[1], 3))
        base[..., 0] = np.where(inner, color[0], 0.02)
        base[..., 1] = np.where(inner, color[1], 0.02)
        base[..., 2] = np.where(inner, color[2], 0.02)
        metal = np.zeros((X.shape[0], X.shape[1]))
        rough = np.where(inner, 0.30, 0.4)
        return base, metal, rough
    return photo(w, h, scale, height, material, keep, 7, grain=0.002, rays=28)

def jack(ring):
    w, h, scale = 26, 26, 4
    def height(X, Y):
        r = np.hypot(X, Y)
        z = np.zeros_like(r)
        z = np.where(r < 12.4, 0.8, 0)
        z = z - 0.5 * (1 - smooth(0, 0.6, 12.4 - r))
        
        angles = [k * math.pi / 3 + 0.2 for k in range(3)]
        q = np.zeros_like(r)
        for a in angles:
            q = np.maximum(q, np.abs(X * math.cos(a) + Y * math.sin(a)))
        
        if ring is None:
            nut_mask = q < 10.2
            z_nut = 3.2 - 0.5 * (1 - smooth(0, 1.2, 10.2 - q))
            z = np.where(nut_mask, z_nut, z)
        else:
            nut_mask = r < 10.2
            z_nut = 3.2 - 0.5 * (1 - smooth(0, 1.2, 10.2 - r))
            z = np.where(nut_mask, z_nut, z)
            
        barrel_mask = r < 6.6
        z_barrel = 4.4 - 0.5 * (1 - smooth(0, 0.8, 6.6 - r)) + 0.12 * np.sin(r * 9)
        z = np.where(barrel_mask, z_barrel, z)
        
        z = z - 0.006 * r * r + 0.05 * Y * (r > 6.6)
        hole_mask = r < 3.7
        z = np.where(hole_mask, -6, z)
        
        return z
    def keep(X, Y):
        return np.hypot(X, Y) < 12.4
    def material(X, Y):
        r = np.hypot(X, Y)
        base = np.zeros((X.shape[0], X.shape[1], 3))
        base[..., 0] = 0.97
        base[..., 1] = 0.95
        base[..., 2] = 0.90
        metal = np.ones((X.shape[0], X.shape[1]))
        rough = np.full((X.shape[0], X.shape[1]), 0.26)
        
        if ring is not None:
            collar_mask = (r > 3.7) & (r < 10.2)
            base[..., 0] = np.where(collar_mask, ring[0], base[..., 0])
            base[..., 1] = np.where(collar_mask, ring[1], base[..., 1])
            base[..., 2] = np.where(collar_mask, ring[2], base[..., 2])
            metal = np.where(collar_mask, 0, metal)
            rough = np.where(collar_mask, 0.32, rough)
            
        hole_mask = r < 3.7
        base[..., 0] = np.where(hole_mask, 0.004, base[..., 0])
        base[..., 1] = np.where(hole_mask, 0.004, base[..., 1])
        base[..., 2] = np.where(hole_mask, 0.004, base[..., 2])
        metal = np.where(hole_mask, 0, metal)
        rough = np.where(hole_mask, 0.9, rough)
        
        return base, metal, rough
    return photo(w, h, scale, height, material, keep, 7, grain=0.004, rays=28)

def wheel():
    w, h, scale = 22, 84, 3
    def height(X, Y):
        a = np.arcsin(np.clip(Y / 44, -1, 1))
        z = 30 * np.cos(a) + 0.55 * np.cos(a * 34) - 1.5 * (1 - smooth(0, 2, 11 - np.abs(X)))
        return z
    def keep(X, Y):
        return rrect(X, Y, 11, 42, 2) < 0
    def material(X, Y):
        return flat(X, (0.03, 0.03, 0.032), 0, 0.42)
    return photo(w, h, scale, height, material, keep, 3, slack=0.3, grain=0.003, ss=6)

def selector(finish, frames=36):
    w, h, scale = 76, 76, 2
    cols, rows = 6, 6
    sheet = np.zeros((rows * h * scale, cols * w * scale, 4))
    
    SEL = {"noir": ((0.028,0.028,0.03), 0.33), "gris": ((0.40,0.40,0.39), 0.30)}
    base_color, rough_val = SEL[finish]
    line_color = (0.9, 0.9, 0.88) if finish == "noir" else (0.02, 0.02, 0.02)
    
    for i in range(frames):
        t = i * 2 * math.pi / frames
        def height(X, Y):
            u = X * math.cos(t) + Y * math.sin(t)
            v = -X * math.sin(t) + Y * math.cos(t)
            r = np.hypot(X, Y)
            
            z_skirt = 5 - 0.6 * np.clip(r - 31, 0, None) ** 1.5 * 0.4
            z_skirt = np.where(r < 35, z_skirt, 0)
            
            hw = np.clip(7.5 + 0.06 * (v + 30), 6.5, 11)
            bar_mask = (np.abs(u) < hw) & (np.abs(v) < 31.5)
            d = np.minimum(hw - np.abs(u), 31.5 - np.abs(v))
            zb = 5 + 13 * smooth(0, 3.2, d)
            z_bar = np.where(bar_mask, zb, 0)
            
            return np.maximum(z_skirt, z_bar)
        def keep(X, Y):
            return np.hypot(X, Y) < 35
        def material(X, Y):
            u = X * math.cos(t) + Y * math.sin(t)
            v = -X * math.sin(t) + Y * math.cos(t)
            line_mask = (np.abs(u) < 1.1) & (-30 < v) & (v < -6)
            
            base = np.zeros((X.shape[0], X.shape[1], 3))
            base[..., 0] = np.where(line_mask, line_color[0], base_color[0])
            base[..., 1] = np.where(line_mask, line_color[1], base_color[1])
            base[..., 2] = np.where(line_mask, line_color[2], base_color[2])
            
            metal = np.zeros((X.shape[0], X.shape[1]))
            rough = np.where(line_mask, 0.5, rough_val)
            
            return base, metal, rough
        
        img = photo(w, h, scale, height, material, keep, 16, ss=3, rays=20, grain=0.002)
        
        r = i // cols
        c = i % cols
        y0 = r * h * scale
        x0 = c * w * scale
        sheet[y0:y0 + h * scale, x0:x0 + w * scale] = img
        
    return sheet

def wear(w=1280, h=800, seed=3):
    """What years leave on a front panel: hairline scratches, dust, the haze of fingers. Seamless, mostly transparent."""
    rng = np.random.default_rng(seed)
    s = np.zeros((h, w), dtype=np.float64)
    s += 0.020 * periodic(h, w, 4, 5, seed)
    s += 0.012 * periodic(h, w, 14, 18, seed + 1)
    for _ in range(34):
        x0 = rng.uniform(0, w)
        y0 = rng.uniform(0, h)
        angle = rng.normal(0, 0.5)
        length = rng.uniform(25, 170)
        brightness = rng.uniform(0.04, 0.13)
        if rng.random() < 0.8:
            sign = 1.0
        else:
            sign = -1.0
        curvature = rng.uniform(-0.0006, 0.0006)
        dx = math.cos(angle)
        dy = math.sin(angle)
        steps = int(length * 2)
        for i in range(steps + 1):
            t = i / steps
            d = i * 0.5
            x = x0 + dx * d + curvature * d * d
            y = y0 + dy * d
            fade = math.sin(math.pi * t)
            val = sign * brightness * fade
            xi = int(x)
            yi = int(y)
            fx = x - xi
            fy = y - yi
            x0w = xi % w
            y0w = yi % h
            x1w = (xi + 1) % w
            y1w = (yi + 1) % h
            s[y0w, x0w] += val * (1 - fx) * (1 - fy)
            s[y0w, x1w] += val * fx * (1 - fy)
            s[y1w, x0w] += val * (1 - fx) * fy
            s[y1w, x1w] += val * fx * fy
    for _ in range(130):
        x = rng.uniform(0, w)
        y = rng.uniform(0, h)
        r = rng.uniform(0.5, 1.3)
        val = rng.uniform(0.08, 0.22)
        xi = int(x)
        yi = int(y)
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                px = (xi + dx) % w
                py = (yi + dy) % h
                ddx = dx
                if ddx > w // 2:
                    ddx -= w
                elif ddx < -w // 2:
                    ddx += w
                ddy = dy
                if ddy > h // 2:
                    ddy -= h
                elif ddy < -h // 2:
                    ddy += h
                dist = math.sqrt(ddx * ddx + ddy * ddy)
                if dist < r:
                    s[py, px] += val * (1 - dist / r)
    rgb = np.where(s > 0, 1.0, 0.0)
    alpha = np.minimum(np.abs(s), 0.30)
    out = np.zeros((h, w, 4), dtype=np.float64)
    out[:, :, 0] = rgb
    out[:, :, 1] = rgb
    out[:, :, 2] = rgb
    out[:, :, 3] = alpha
    return out

PARTS = {
    "usure": wear,
    "clavier-blanc": white_key,
    "clavier-noir": black_key,
    "molette": wheel,
    "jack": partial(jack, None),
    "jack-rouge": partial(jack, (0.50, 0.03, 0.02)),
    "jack-bleu": partial(jack, (0.03, 0.13, 0.42)),
    "selecteur-noir": partial(selector, "noir"),
    "selecteur-gris": partial(selector, "gris"),
}

ROCKER_COLORS = {
    "bleu": (0.02, 0.17, 0.52),
    "orange": (0.80, 0.085, 0.008),
    "rouge": (0.55, 0.02, 0.015),
    "blanc": (0.72, 0.71, 0.68),
    "noir": (0.035, 0.035, 0.037)
}

for c, col in ROCKER_COLORS.items():
    PARTS[f"bascule-{c}-haut"] = partial(rocker, col, True)
    PARTS[f"bascule-{c}-bas"] = partial(rocker, col, False)

def save(job):
    out, name = job
    img = PARTS[name]()
    img = (np.clip(img,0,1)*255+0.5).astype(np.uint8)
    path = os.path.join(out, f"{name}.webp")
    Image.fromarray(img).save(path, "WEBP", quality=94, method=6, exact=True)
    return f"{name}: {img.shape[1]}x{img.shape[0]}"

def test():
    wk = white_key()
    assert wk.shape == (104 * 3, 40 * 3, 4)
    h, w = wk.shape[:2]
    assert wk[h // 2, w // 2, 3] == 1
    
    bk = black_key()
    assert wk[h // 2, w // 2, 0] > bk[h // 2, w // 2, 0]
    
    r_up = rocker((0.5, 0.5, 0.5), True)
    r_down = rocker((0.5, 0.5, 0.5), False)
    assert np.mean(np.abs(r_up - r_down)) > 0.02
    
    j = jack(None)
    jh, jw = j.shape[:2]
    assert j[jh // 2, jw // 2, 0] < j[jh // 2, jw // 2 + 34, 0]
    
    sel = selector("noir", 1)
    assert sel[76, 76, 3] > 0.9
    
    print("ok")

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        test()
    else:
        names = sys.argv[1:] if len(sys.argv) > 1 else list(PARTS.keys())
        out_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "faders")
        os.makedirs(out_dir, exist_ok=True)
        jobs = [(out_dir, n) for n in names]
        with Pool(3) as p:
            results = p.map(save, jobs)
        for r in results:
            print(r)
