// What each rack effect does to the sound, drawn from its settings with the formulas the engine uses.
import { DRIVE_SHAPES, GATE_PATTERNS, VOWEL_SETS, driveGain, foldGain, foldShape, formantsAt, sideGain, type RackModuleId } from "./audio/Rack";

// x and y go 0..1 (y up). `line` = one curve, `bars` = steps in time or levels (x = position, w = width)
export interface RackViz {
  title: string;
  from: string; // what the left and right ends mean
  to: string;
  line?: (x: number) => number;
  mid?: boolean; // the rest line is in the middle (a wave), not at the bottom
  bars?: { x: number; w: number; y: number; alt?: boolean }[];
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const freq = (x: number) => 30 * Math.pow(600, x); // 30 Hz .. 18 kHz
const HZ = { from: "30 Hz", to: "18 kHz" };
const wave = (f: (x: number) => number) => (x: number) => clamp(0.5 + 0.46 * f(0.9 * Math.sin(2 * Math.PI * x)));

function comp(level: number, thr: number, ratio: number): number { return level <= thr ? level : thr + (level - thr) / ratio; }

export function rackViz(id: RackModuleId, p: Record<string, number>, flags: Record<string, boolean> = {}): RackViz | null {
  const v = (k: string, d = 0) => p[k] ?? d;
  switch (id) {
    case "isolator":
      return { title: flags.karaoke ? "Ce qui reste du centre" : "Le centre gardé", ...HZ, line: (x) => {
        const f = freq(x), lo = 100 + v("focus") * 300, hi = 9000 - v("focus") * 4000;
        return flags.karaoke ? clamp(0.08 + 0.8 * v("bass") / Math.sqrt(1 + (f / 160) ** 4)) : clamp(0.9 / Math.sqrt(1 + (lo / f) ** 4) / Math.sqrt(1 + (f / hi) ** 4));
      } };
    case "comp":
      return { title: "Entrée vers sortie", from: "son faible", to: "son fort", line: (x) => clamp((comp(x * 60 - 60, v("thresh"), v("ratio", 1)) + 60) / 60) };
    case "drive": {
      const f = DRIVE_SHAPES[Math.round(v("type"))] ?? DRIVE_SHAPES[0], g = driveGain(v("drive")), m = Math.min(1 / Math.max(f(g), -f(-g)), 1.6);
      return { title: "L'onde qui sort", from: "un cycle", to: "", mid: true, line: wave((x) => f(g * x) * m) };
    }
    case "wavefold": {
      const g = foldGain(v("fold")) * 0.45, b = v("sym") * 0.9;
      return { title: "L'onde repliée", from: "un cycle", to: "", mid: true, line: wave((x) => foldShape(g * x + b) - foldShape(b) * 0.6) };
    }
    case "crush": {
      const step = Math.pow(2, v("bits", 4)), hold = 4 + Math.round(60 / v("down", 1));
      return { title: "L'onde en escalier", from: "un cycle", to: "", mid: true, line: (x) => {
        const s = Math.sin(2 * Math.PI * Math.floor(x * hold) / hold), q = Math.round(s * step) / step, r = v("robot");
        return clamp(0.5 + 0.46 * (q * (1 - r) + q * r * Math.sin(2 * Math.PI * 5 * x)));
      } };
    }
    case "ringmod": {
      const f = 1 + Math.abs(v("freq")) / 60;
      return { title: v("mode") < 0.5 ? "Fréquences décalées" : "Onde multipliée", from: "", to: "", mid: true, line: (x) => clamp(0.5 + 0.46 * (v("mode") < 0.5 ? Math.sin(2 * Math.PI * (3 + v("freq") / 250) * x) : Math.sin(2 * Math.PI * 2 * x) * Math.sin(2 * Math.PI * f * x))) };
    }
    case "voyelle": {
      const set = VOWEL_SETS[Math.round(v("set"))] ?? VOWEL_SETS[0], F = formantsAt(set.vowels.map((w) => w.f), v("morph"), v("size", 1));
      const near = set.vowels[Math.round(v("morph") * (set.vowels.length - 1))].label;
      return { title: v("auto") >= 0.05 ? "Les voyelles défilent" : `Voyelle ${near}`, ...HZ, line: (x) => {
        const f = freq(x), q = v("reso", 8);
        return clamp(0.05 + 0.85 * F.reduce((m, c, i) => Math.max(m, [1, 0.95, 0.8][i] / Math.sqrt(1 + (q * (f / c - c / f)) ** 2)), v("air") * 0.8 / Math.sqrt(1 + (4500 / f) ** 4)));
      } };
    }
    case "autowah": {
      const lo = v("base", 120), hi = lo * Math.pow(2, v("oct", 5));
      return { title: "Course du filtre", ...HZ, line: (x) => { const f = freq(x), c = Math.sqrt(lo * hi); return f < lo || f > hi ? 0.06 : clamp(0.25 + 0.06 * v("q") - 0.12 * Math.abs(Math.log2(f / c)) * 0.6); } };
    }
    case "resonator": {
      const g = v("reso") * 0.97;
      const ratios = [[1], [1, 1.4983], [1, 1.2599, 1.4983], [1, 1.1892, 1.4983], [1, 2]][Math.round(v("chord"))] ?? [1];
      return { title: "Notes qui résonnent", from: "50 Hz", to: "3 kHz", line: (x) => {
        const f = 50 * Math.pow(60, x), damp = 1 / (1 + (f / 2500) * v("damp") * 3);
        return clamp(0.06 + 0.9 * Math.max(...ratios.map((r) => { const k = g * damp; return ((1 - k) / Math.sqrt(1 + k * k - 2 * k * Math.cos((2 * Math.PI * f) / (v("tune") * r)))) * (0.4 + 0.6 * damp); })));
      } };
    }
    case "gate": {
      const s = (GATE_PATTERNS[Math.round(v("pattern"))] ?? GATE_PATTERNS[0]).steps;
      return { title: "Ouvert / coupé, 16 pas", from: "1", to: "16", bars: Array.from({ length: 16 }, (_, i) => ({ x: i / 16, w: (s[i % s.length] === "x" ? v("width") : 1) / 16 - 0.006, y: s[i % s.length] === "x" ? 1 : 1 - v("depth"), alt: s[i % s.length] !== "x" })) };
    }
    case "glitch": {
      const n = Math.max(2, Math.min(24, Math.round(1.5 / v("time", 0.12))));
      return { title: flags.repeat ? "Le même morceau, en boucle" : "Répétitions", from: "maintenant", to: "1,5 s", bars: Array.from({ length: n }, (_, i) => ({ x: i / n, w: 1 / n - 0.008, y: flags.repeat ? 0.9 : Math.max(0.03, 0.95 * Math.pow(v("fb"), i)), alt: i > 0 && !flags.repeat })) };
    }
    case "delay": {
      const t = v("time", 0.38), n = Math.max(1, Math.floor(3 / t));
      return { title: flags.pingpong ? "Échos : gauche clair, droite foncé" : "Échos", from: "maintenant", to: "3 s", bars: [{ x: 0, w: 0.012, y: 1 }, ...Array.from({ length: Math.min(60, n) }, (_, i) => ({ x: ((i + 1) * t) / 3.05, w: 0.012, y: Math.max(0.02, 0.85 * Math.pow(v("fb"), i)), alt: flags.pingpong && i % 2 === 1 }))] };
    }
    case "reverb":
    case "shimmer": {
      const pre = v("pre"), d = v("decay", 3);
      return { title: "La queue qui s'éteint", from: "maintenant", to: "8 s", line: (x) => { const t = x * 8 - pre; return t < 0 ? 0 : clamp(0.95 * Math.pow(10, -1.5 * t / d) * (1 - 0.18 * Math.abs(Math.sin(t * 40)))); } };
    }
    case "loudness": {
      const c = v("ceil", -1), up = v("target") * 9, r = v("target") < 0.02 ? 1 : 1.5 + v("target") * 2;
      return { title: "Entrée vers sortie, sous le plafond", from: "son faible", to: "son fort", line: (x) => clamp((Math.min(c, comp(x * 60 - 60 + up, -11, r)) + 60) / 60) };
    }
    case "surround": {
      const w = sideGain(v("width", 1)) / 4;
      return { title: "Place du son, de gauche à droite", from: "gauche", to: "droite", line: (x) => { const d = Math.abs(x - 0.5) * 2; return clamp(Math.max((1 - v("depth") * 0.5) * 0.9 * Math.exp(-((d / 0.16) ** 2)), (0.25 + w * 0.6) * (d < 0.12 + w * 0.88 + v("space") * 0.1 ? 1 : 0) * (w > 0 ? 1 : 0))); } };
    }
    case "exciter":
      return { title: "Harmoniques ajoutées", ...HZ, line: (x) => { const f = freq(x); return clamp(0.12 + 0.75 * v("harm") / Math.sqrt(1 + (v("freq", 4000) / f) ** 6) + 0.6 * v("bass") * Math.exp(-((Math.log2(f / 220) / 0.9) ** 2))); } };
    case "transient": {
      const a = (v("attack") - 0.25) * 0.6, s = (v("sustain") - 0.5) * 3;
      return { title: "Un coup, tel qu'il sort", from: "attaque", to: "queue", line: (x) => clamp((0.62 + a * Math.exp(-x * 30)) * Math.exp(-x * (4.5 - 3.4 * s * (s > 0 ? 0.9 : 1.4))) * Math.min(1, x * 80)) };
    }
    case "multiband":
      return { title: "Tenue de chaque bande", from: "grave", to: "aigu", bars: (["lo", "mid", "hi"] as const).map((k, i) => ({ x: i / 3 + 0.01, w: 0.31, y: clamp(0.92 - 0.55 * v(k) + v(["gLo", "gMid", "gHi"][i]) / 30) })) };
    case "phaser": {
      const n = [2, 3, 5][Math.round(v("stages", 1))] ?? 3, top = 220 * Math.pow(2, (1 + v("depth") * 5) * 0.5);
      return { title: "Creux qui balaient", ...HZ, line: (x) => {
        const f = freq(x), ph = 2 * n * 2 * Math.atan(f / top), k = v("fb") * 0.6;
        return clamp(0.08 + 0.85 * Math.pow(Math.abs(Math.cos(ph / 2)), 1 - k * 0.6));
      } };
    }
    default:
      return null;
  }
}

// every effect has a drawing that stays in the frame for all its settings, and moving a knob changes it
export function rackVizTest(defs: { id: RackModuleId; params: { key: string; min: number; max: number; def: number }[]; flags?: { key: string }[] }[]): void {
  for (const d of defs) {
    if (d.id === "eq" || d.id === "xymatrix" || d.id === "autotune") continue;
    const base = Object.fromEntries(d.params.map((p) => [p.key, p.def]));
    const draw = (p: Record<string, number>, f: Record<string, boolean> = {}) => {
      const z = rackViz(d.id, p, f);
      if (!z || !(z.line || z.bars?.length)) throw new Error(`viz ${d.id}`);
      const ys = z.line ? Array.from({ length: 101 }, (_, i) => z.line!(i / 100)) : z.bars!.flatMap((b) => [b.x, b.w, b.y]);
      if (ys.some((y) => !Number.isFinite(y) || y < 0 || y > 1)) throw new Error(`viz ${d.id} out of the frame`);
      return ys.map((y) => y.toFixed(3)).join();
    };
    const rest = draw(base);
    let moved = 0;
    for (const p of d.params) for (const x of [p.min, p.max]) if (draw({ ...base, [p.key]: x }) !== rest) moved++;
    for (const f of d.flags ?? []) draw(base, { [f.key]: true });
    if (!moved) throw new Error(`viz ${d.id} never moves`);
  }
}
