// lib/vjType.ts
export type TypeId = "points" | "simple" | "ordinateur" | "led" | "contour" | "bandes" | "glitch" | "grille" | "affiche" | "zen";

export const TYPES: { id: TypeId; name: string; hint: string }[] = [
  { id: "points", name: "Points", hint: "Matrice de points" },
  { id: "simple", name: "Simple", hint: "Arial, sobre" },
  { id: "ordinateur", name: "Ordinateur", hint: "Terminal, lettres tapées une à une" },
  { id: "led", name: "LED", hint: "Panneau lumineux qui défile" },
  { id: "contour", name: "Contour", hint: "Grandes lettres creuses" },
  { id: "bandes", name: "Bandes", hint: "Lettres coupées en bandes décalées par la basse" },
  { id: "glitch", name: "Glitch", hint: "Décalage numérique" },
  { id: "grille", name: "Grille", hint: "Affiché lettre par lettre dans une grille" },
  { id: "affiche", name: "Affiche", hint: "Très grand, serré, coin bas" },
  { id: "zen", name: "Zen", hint: "Petit, espacé, fondu lent" },
];

export interface Words { title: string; artist: string; bpm: number; key: string; }
export interface Pulse { t: number; age: number; hold: number; bass: number; hit: number; beat: number; bars: number; }

const TAU = Math.PI * 2;
const SANS = "Arial, Helvetica, sans-serif";
const MONO = "Menlo, Consolas, monospace";
const FONT14 = "700 14px Arial, Helvetica, sans-serif";

interface Dots { w: number; h: number; pts: { x: number; y: number }[]; }
const dotCache = new Map<string, Dots>();

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

function fade(id: TypeId, p: Pulse): number {
  const fin = id === "zen" ? 3 : 0.6;
  const fout = id === "zen" ? 3 : 1;
  let a = Math.min(1, Math.max(0, p.age / fin));
  if (p.hold !== Infinity) a = Math.min(a, Math.max(0, (p.hold - p.age) / fout));
  return a;
}

function nearestSpace(t: string): number {
  let best = -1, bd = Infinity;
  for (let i = 1; i < t.length - 1; i++) {
    if (t[i] !== " ") continue;
    const d = Math.abs(i - (t.length - 1) / 2);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function fontUnit(g: CanvasRenderingContext2D, family: string, weight: number, spaced = 0): (s: string) => number {
  g.font = `${weight} 100px ${family}`;
  if (!spaced) return (s: string) => g.measureText(s).width / 100;
  return (s: string) => {
    let w = 0;
    for (let i = 0; i < s.length; i++) w += g.measureText(s[i]).width;
    return w / 100 + spaced * Math.max(0, s.length - 1);
  };
}

function fitText(w: number, h: number, text: string, baseFrac: number, unit: (s: string) => number, maxW = w * 0.86): { size: number; lines: string[] } {
  const base = baseFrac * h;
  const min = h * 0.06;
  const full = unit(text);
  let s = base;
  if (full > 0 && full * s > maxW) s = maxW / full;
  if (s >= min) return { size: s, lines: [text] };
  const sp = nearestSpace(text);
  if (sp >= 0) {
    const a = text.slice(0, sp).trim();
    const b = text.slice(sp + 1).trim();
    if (a && b) {
      const mu = Math.max(unit(a), unit(b));
      let s2 = base;
      if (mu > 0 && mu * s2 > maxW) s2 = maxW / mu;
      if (s2 >= min) return { size: s2, lines: [a, b] };
    }
  }
  return { size: min, lines: lines(unit, text, maxW / min) };
}

export function lines(measure: (s: string) => number, text: string, max: number): string[] {
  const t = text.trim();
  if (!t) return [""];
  if (measure(t) <= max) return [t];
  let best = -1, bestScore = Infinity;
  for (let i = 1; i < t.length - 1; i++) {
    if (t[i] !== " ") continue;
    const a = t.slice(0, i).trim();
    const b = t.slice(i + 1).trim();
    if (!a || !b) continue;
    const wa = measure(a), wb = measure(b);
    if (wa <= max && wb <= max) {
      const score = Math.abs(wa - wb);
      if (score < bestScore) { bestScore = score; best = i; }
    }
  }
  if (best >= 0) return [t.slice(0, best).trim(), t.slice(best + 1).trim()];
  let mid = -1, md = Infinity;
  for (let i = 1; i < t.length - 1; i++) {
    if (t[i] !== " ") continue;
    const d = Math.abs(i - (t.length - 1) / 2);
    if (d < md) { md = d; mid = i; }
  }
  const cut = (s: string): string => {
    if (measure(s) <= max) return s;
    let n = s.length;
    while (n > 0 && measure(s.slice(0, n) + "…") > max) n--;
    return s.slice(0, n) + "…";
  };
  if (mid >= 0) {
    const a = cut(t.slice(0, mid).trim());
    const b = cut(t.slice(mid + 1).trim());
    return b ? [a, b] : [a];
  }
  return [cut(t)];
}

function drawArtist(g: CanvasRenderingContext2D, w: number, text: string, y: number, size: number, color: string, family: string, weight: number, opacity: number, uppercase: boolean, shadow: boolean, align: "center" | "left" = "center", xLeft = 0): void {
  if (!text) return;
  const s = uppercase ? text.toUpperCase() : text;
  g.save();
  g.globalAlpha = opacity;
  g.font = `${weight} ${size}px ${family}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  if (shadow) {
    g.shadowColor = "rgba(0,0,0,0.55)";
    g.shadowBlur = Math.max(6, size * 0.6);
    g.shadowOffsetY = 2;
  } else {
    g.shadowColor = "transparent";
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
  }
  g.fillText(s, align === "center" ? w / 2 : xLeft, y);
  g.restore();
}

function drawSpaced(g: CanvasRenderingContext2D, text: string, cx: number, y: number, size: number, spacingEm: number): void {
  g.font = `400 ${size}px ${SANS}`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  const chars = Array.from(text);
  const widths = chars.map((ch) => g.measureText(ch).width);
  const sp = size * spacingEm;
  let total = 0;
  for (let i = 0; i < widths.length; i++) total += widths[i];
  total += sp * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], x, y);
    x += widths[i] + sp;
  }
}

function getDots(text: string): Dots | null {
  const hit = dotCache.get(text);
  if (hit) return hit;
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  const c = cv.getContext("2d");
  if (!c) return null;
  c.font = FONT14;
  const tw = Math.max(1, Math.ceil(c.measureText(text).width));
  const pad = 2;
  cv.width = tw + pad * 2;
  cv.height = 14 + pad * 2;
  c.font = FONT14;
  c.textBaseline = "top";
  c.fillStyle = "#fff";
  c.fillText(text, pad, pad);
  const data = c.getImageData(0, 0, cv.width, cv.height).data;
  const raw: { x: number; y: number }[] = [];
  let minX = cv.width, minY = cv.height, maxX = -1, maxY = -1;
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < cv.width; x++) {
      if (data[(y * cv.width + x) * 4 + 3] > 60) {
        raw.push({ x, y });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  let dots: Dots;
  if (!raw.length) {
    dots = { w: 1, h: 1, pts: [] };
  } else {
    const pts = raw.map((p) => ({ x: p.x - minX, y: p.y - minY }));
    dots = { w: maxX - minX + 1, h: maxY - minY + 1, pts };
  }
  if (dotCache.size >= 12) {
    const first = dotCache.keys().next();
    if (!first.done) dotCache.delete(first.value);
  }
  dotCache.set(text, dots);
  return dots;
}

export function drawWords(g: CanvasRenderingContext2D, w: number, h: number, id: TypeId, x: Words, p: Pulse, ink: string, glow: string): void {
  if (w <= 0 || h <= 0 || !x.title || !x.title.trim()) return;
  const a = fade(id, p);
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  switch (id) {
    case "simple": {
      const fam = SANS, wt = 400;
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, x.title, 0.16, unit);
      const size = f.size;
      const lineH = size * 1.12;
      const blockH = f.lines.length * lineH;
      const top = h * 0.44 - blockH / 2;
      g.font = `${wt} ${size}px ${fam}`;
      g.fillStyle = ink;
      g.shadowColor = "rgba(0,0,0,0.6)";
      g.shadowBlur = Math.max(6, size * 0.28);
      g.shadowOffsetY = 2;
      g.textAlign = "center";
      g.textBaseline = "middle";
      f.lines.forEach((ln, i) => g.fillText(ln, w / 2, top + lineH * (i + 0.5)));
      const as = Math.max(14, h * 0.045);
      drawArtist(g, w, x.artist, Math.min(h * 0.92, top + blockH + as * 1.2), as, ink, fam, 400, a, false, true);
      break;
    }
    case "zen": {
      const fam = SANS, wt = 400, spacing = 0.22;
      const unit = fontUnit(g, fam, wt, spacing);
      const f = fitText(w, h, x.title, 0.075, unit);
      const size = f.size;
      const lineH = size * 1.45;
      const blockH = f.lines.length * lineH;
      const top = h * 0.44 - blockH / 2;
      g.fillStyle = ink;
      g.shadowColor = "rgba(0,0,0,0.55)";
      g.shadowBlur = Math.max(6, size * 0.6);
      g.shadowOffsetY = 2;
      f.lines.forEach((ln, i) => drawSpaced(g, ln, w / 2, top + lineH * (i + 0.5), size, spacing));
      const as = Math.max(14, h * 0.042);
      drawArtist(g, w, x.artist, Math.min(h * 0.92, top + blockH + as * 1.6), as, ink, fam, 400, a, false, true);
      break;
    }
    case "contour": {
      const fam = SANS, wt = 700;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, text, 0.24, unit);
      const size = f.size;
      const lineH = size * 1.02;
      const blockH = f.lines.length * lineH;
      const top = h * 0.44 - blockH / 2;
      g.font = `${wt} ${size}px ${fam}`;
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1.5, size * (0.045 + 0.02 * p.hit));
      g.lineJoin = "round";
      g.textAlign = "center";
      g.textBaseline = "middle";
      f.lines.forEach((ln, i) => g.strokeText(ln, w / 2, top + lineH * (i + 0.5)));
      const as = Math.max(14, h * 0.045);
      drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.92, top + blockH + as * 1.4), as, ink, fam, 400, a, true, false);
      break;
    }
    case "bandes": {
      const fam = SANS, wt = 700;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, text, 0.22, unit);
      const size = f.size;
      const lineH = size * 1.05;
      const blockH = f.lines.length * lineH;
      const top = h * 0.44 - blockH / 2;
      g.font = `${wt} ${size}px ${fam}`;
      g.fillStyle = ink;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const bands = 9;
      const bandH = blockH / bands;
      const amp = w * 0.018 * p.bass;
      for (let b = 0; b < bands; b++) {
        const y0 = top + b * bandH;
        const dx = amp * ((b % 2 === 0 ? 1 : -1) * (0.4 + 0.6 * Math.sin(b * 1.7 + p.t * 3)));
        g.save();
        g.beginPath();
        g.rect(0, y0, w, bandH + 0.5);
        g.clip();
        f.lines.forEach((ln, i) => g.fillText(ln, w / 2 + dx, top + lineH * (i + 0.5)));
        g.restore();
      }
      const as = Math.max(14, h * 0.045);
      drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.92, top + blockH + as * 1.4), as, ink, fam, 400, a, true, false);
      break;
    }
    case "glitch": {
      const fam = SANS, wt = 700;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, text, 0.22, unit);
      const size = f.size;
      const lineH = size * 1.05;
      const blockH = f.lines.length * lineH;
      const top = h * 0.44 - blockH / 2;
      g.font = `${wt} ${size}px ${fam}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const shift = p.hit * w * 0.008;
      const cols = ["#ff2b2b", "#2bff5a", "#2b6bff"];
      g.globalCompositeOperation = "lighter";
      for (let c = 0; c < 3; c++) {
        const dx = (c - 1) * shift;
        const dy = c === 1 ? 0 : (c === 0 ? -shift * 0.4 : shift * 0.4);
        g.fillStyle = cols[c];
        f.lines.forEach((ln, i) => g.fillText(ln, w / 2 + dx, top + lineH * (i + 0.5) + dy));
      }
      if (p.hit > 0.45) {
        g.globalCompositeOperation = "source-over";
        const seed = Math.floor(p.t * 12);
        const n = 3 + (hash(seed) % 3);
        g.fillStyle = ink;
        for (let j = 0; j < n; j++) {
          const r1 = hash(seed * 31 + j * 7 + 1) / 4294967296;
          const r2 = hash(seed * 31 + j * 7 + 2) / 4294967296;
          const r3 = hash(seed * 31 + j * 7 + 3) / 4294967296;
          const sy = top + r1 * blockH;
          const sh = Math.max(2, blockH * (0.03 + r2 * 0.07));
          const dx = (r3 * 2 - 1) * w * 0.035 * p.hit;
          g.save();
          g.beginPath();
          g.rect(0, sy, w, sh);
          g.clip();
          f.lines.forEach((ln, i) => g.fillText(ln, w / 2 + dx, top + lineH * (i + 0.5)));
          g.restore();
        }
      }
      g.globalCompositeOperation = "source-over";
      const as = Math.max(14, h * 0.045);
      drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.92, top + blockH + as * 1.4), as, ink, fam, 400, a, true, false);
      break;
    }
    case "grille": {
      const fam = MONO, wt = 400;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, text, 0.16, unit);
      const size = f.size;
      const cellH = size * 1.25;
      g.font = `${wt} ${size}px ${fam}`;
      const cellW = g.measureText("M").width * 0.98;
      const maxLen = Math.max(1, ...f.lines.map((l) => l.length));
      const blockW = maxLen * cellW;
      const blockH = f.lines.length * cellH;
      const startX = (w - blockW) / 2;
      const top = h * 0.44 - blockH / 2;
      g.strokeStyle = glow;
      g.globalAlpha = a * 0.35;
      g.lineWidth = 1;
      for (let i = 0; i < f.lines.length; i++) {
        const ln = f.lines[i];
        for (let j = 0; j < ln.length; j++) {
          g.strokeRect(startX + j * cellW + 1, top + i * cellH + 1, cellW - 2, cellH - 2);
        }
      }
      g.globalAlpha = a;
      g.fillStyle = ink;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const total = f.lines.reduce((s, l) => s + l.length, 0);
      const shown = Math.min(total, Math.floor(p.age * 16) + 1);
      let count = 0;
      for (let i = 0; i < f.lines.length; i++) {
        const ln = f.lines[i];
        for (let j = 0; j < ln.length; j++) {
          if (count >= shown) break;
          const ch = ln[j];
          if (ch !== " ") g.fillText(ch, startX + (j + 0.5) * cellW, top + (i + 0.5) * cellH);
          count++;
        }
        if (count >= shown) break;
      }
      const as = Math.max(14, h * 0.045);
      drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.92, top + blockH + as * 1.4), as, ink, fam, wt, a, true, false);
      break;
    }
    case "ordonnateur" as never: {
      break;
    }
    case "ordinateur": {
      const fam = MONO, wt = 400;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const base = 0.11 * h;
      const maxW = Math.max(40, w * 0.86 - 1.2 * base);
      const f = fitText(w, h, text, 0.11, unit, maxW);
      const size = f.size;
      g.font = `${wt} ${size}px ${fam}`;
      const charW = g.measureText("M").width;
      const lineH = size * 1.35;
      const blockH = f.lines.length * lineH;
      const maxLen = Math.max(1, ...f.lines.map((l) => l.length));
      const prompt = "> ";
      const promptW = prompt.length * charW;
      const totalW = promptW + maxLen * charW;
      const startX = (w - totalW) / 2;
      const top = h * 0.40 - blockH / 2;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillStyle = glow;
      g.fillText(prompt, startX, top + lineH / 2);
      let remaining = Math.floor(p.age * 18);
      let cursorLine = 0, cursorCol = 0;
      g.fillStyle = ink;
      for (let i = 0; i < f.lines.length; i++) {
        const ln = f.lines[i];
        const shown = Math.min(ln.length, remaining);
        if (shown > 0) g.fillText(ln.slice(0, shown), startX + promptW, top + lineH * (i + 0.5));
        if (remaining <= ln.length) {
          cursorLine = i;
          cursorCol = shown;
          remaining = 0;
          break;
        }
        remaining -= ln.length;
        cursorLine = i;
        cursorCol = ln.length;
      }
      if (p.beat < 0.5) {
        g.fillStyle = glow;
        const cx = startX + promptW + cursorCol * charW;
        const cy = top + lineH * (cursorLine + 0.5);
        g.fillRect(cx, cy - size * 0.55, charW, size * 1.1);
      }
      const as = Math.max(14, h * 0.042);
      const ay = Math.min(h * 0.88, top + blockH + as * 1.2);
      drawArtist(g, w, x.artist.toUpperCase(), ay, as, ink, fam, wt, a, true, false);
      const parts: string[] = [];
      if (x.bpm > 0) parts.push(`BPM ${Math.round(x.bpm)}`);
      if (x.key) parts.push(`TON ${x.key.toUpperCase()}`);
      if (parts.length) {
        g.save();
        g.globalAlpha = a * 0.8;
        g.font = `${wt} ${Math.max(10, as * 0.85)}px ${fam}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = ink;
        g.fillText(parts.join("  "), w / 2, Math.min(h * 0.95, ay + as * 1.1));
        g.restore();
      }
      break;
    }
    case "affiche": {
      const fam = SANS, wt = 700;
      const text = x.title.toUpperCase();
      const unit = fontUnit(g, fam, wt);
      const f = fitText(w, h, text, 0.30, unit);
      const size = f.size;
      const lineH = size * 0.9;
      const blockH = f.lines.length * lineH;
      const x0 = w * 0.07;
      const bottom = h * 0.86;
      const top = bottom - blockH;
      g.font = `${wt} ${size}px ${fam}`;
      g.fillStyle = ink;
      g.shadowColor = "rgba(0,0,0,0.6)";
      g.shadowBlur = Math.max(8, size * 0.12);
      g.shadowOffsetY = 3;
      g.textAlign = "left";
      g.textBaseline = "middle";
      f.lines.forEach((ln, i) => g.fillText(ln, x0, top + lineH * (i + 0.5)));
      const as = Math.max(14, h * 0.050);
      drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.95, bottom + as * 0.9), as, ink, fam, wt, a, true, true, "left", x0);
      break;
    }
    case "points": {
      const text = x.title.toUpperCase();
      const dots = getDots(text);
      if (dots && dots.pts.length) {
        const cell = Math.min((w * 0.86) / Math.max(1, dots.w), (h * 0.26) / Math.max(1, dots.h));
        const ox = (w - dots.w * cell) / 2;
        const oy = h * 0.40 - (dots.h * cell) / 2;
        g.fillStyle = ink;
        g.shadowColor = glow;
        g.shadowBlur = 4 + 10 * p.hit;
        for (const d of dots.pts) {
          const wave = 0.06 * Math.sin(d.x * 0.6 + p.t * 4.2);
          const r = cell * Math.max(0.18, 0.32 + 0.16 * p.hit + wave);
          g.beginPath();
          g.arc(ox + (d.x + 0.5) * cell, oy + (d.y + 0.5) * cell, r, 0, TAU);
          g.fill();
        }
        const as = Math.max(14, h * 0.045);
        drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.9, oy + dots.h * cell + as * 1.4), as, ink, SANS, 400, a, true, false);
      }
      break;
    }
    case "led": {
      const text = x.title.toUpperCase();
      const dots = getDots(text);
      if (dots && dots.pts.length) {
        const rows = dots.h;
        const cell = Math.max(2, Math.min((h * 0.16) / Math.max(1, rows), w * 0.014));
        const viewCols = Math.min(140, Math.max(8, Math.floor((w * 0.86) / cell)));
        const total = dots.w + 12;
        const offset = Math.floor(p.t * 9) % total;
        const panelW = viewCols * cell;
        const panelH = rows * cell;
        const ox = (w - panelW) / 2;
        const oy = h * 0.40 - panelH / 2;
        g.fillStyle = glow;
        g.globalAlpha = a * 0.18;
        const rDim = cell * 0.22;
        for (let c = 0; c < viewCols; c++) {
          const x0 = ox + (c + 0.5) * cell;
          for (let r = 0; r < rows; r++) {
            g.beginPath();
            g.arc(x0, oy + (r + 0.5) * cell, rDim, 0, TAU);
            g.fill();
          }
        }
        g.globalAlpha = a;
        g.fillStyle = ink;
        g.shadowColor = glow;
        g.shadowBlur = 6 + 10 * p.hit;
        for (const d of dots.pts) {
          let c = d.x - offset;
          c = ((c % total) + total) % total;
          if (c >= viewCols) continue;
          const wave = 0.06 * Math.sin(c * 0.6 + p.t * 4.2);
          const r = cell * Math.max(0.18, 0.32 + 0.16 * p.hit + wave);
          g.beginPath();
          g.arc(ox + (c + 0.5) * cell, oy + (d.y + 0.5) * cell, r, 0, TAU);
          g.fill();
        }
        const as = Math.max(14, h * 0.045);
        drawArtist(g, w, x.artist.toUpperCase(), Math.min(h * 0.9, oy + panelH + as * 1.4), as, ink, SANS, 400, a, true, false);
      }
      break;
    }
  }
  g.restore();
}

export function selfTest(): void {
  const state = { font: "10px Arial", save: 0, restore: 0 };
  let drawCalls = 0;
  const target: Record<string, unknown> = {};
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(t, prop) {
      if (prop === "font") return state.font;
      if (prop === "measureText") return (text: string) => {
        const m = /(\d+(?:\.\d+)?)px/.exec(state.font);
        const size = m ? parseFloat(m[1]) : 10;
        return { width: String(text).length * size * 0.6 };
      };
      if (prop === "save") return () => { state.save++; };
      if (prop === "restore") return () => { state.restore++; };
      if (
        prop === "beginPath" || prop === "arc" || prop === "fill" ||
        prop === "fillText" || prop === "strokeText" || prop === "fillRect" ||
        prop === "strokeRect" || prop === "rect" || prop === "clip" ||
        prop === "moveTo" || prop === "lineTo" || prop === "closePath" || prop === "stroke"
      ) return () => { drawCalls++; };
      return (t as Record<PropertyKey, unknown>)[prop];
    },
    set(t, prop, value) {
      if (prop === "font") { state.font = String(value); return true; }
      (t as Record<PropertyKey, unknown>)[prop] = value;
      return true;
    },
  };
  const g = new Proxy(target, handler) as unknown as CanvasRenderingContext2D;

  const words: Words = { title: "TITRE DE TEST", artist: "ARTISTE", bpm: 128, key: "8A" };
  const base: Pulse = { t: 1, age: 1, hold: 10, bass: 0.4, hit: 0.5, beat: 0.2, bars: 1 };

  for (const t of TYPES) {
    if (t.id === "points" || t.id === "led") continue;
    drawCalls = 0; state.save = 0; state.restore = 0;
    drawWords(g, 800, 450, t.id, words, { ...base, age: 1 }, "#ffffff", "#00ffff");
    if (drawCalls === 0) throw new Error("no draw at age 1: " + t.id);
    if (state.save !== state.restore) throw new Error("save/restore mismatch: " + t.id);

    drawCalls = 0; state.save = 0; state.restore = 0;
    drawWords(g, 800, 450, t.id, words, { ...base, age: 0 }, "#ffffff", "#00ffff");
    if (drawCalls !== 0) throw new Error("draw at age 0: " + t.id);
    if (state.save !== state.restore) throw new Error("save/restore mismatch at age 0: " + t.id);

    drawCalls = 0; state.save = 0; state.restore = 0;
    drawWords(g, 800, 450, t.id, words, { ...base, age: 11 }, "#ffffff", "#00ffff");
    if (drawCalls !== 0) throw new Error("draw after hold: " + t.id);
    if (state.save !== state.restore) throw new Error("save/restore mismatch after hold: " + t.id);
  }

  const m = (s: string) => s.length * 10;
  const long1 = "A".repeat(90);
  if (lines(m, long1, 200).length > 2) throw new Error("lines > 2");
  const long2 = ("MOT ".repeat(22) + "FIN").slice(0, 90);
  if (lines(m, long2, 200).length > 2) throw new Error("lines spaced > 2");
}
