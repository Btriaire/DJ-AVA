"use client";
// Front panels 5/5: the guitars. The instrument itself lies on top and its strings play; the amplifier is under it.
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { GUITARS, type Amp, type GuitarId } from "@/lib/audio/guitarModel";
import { guitarOf } from "@/lib/audio/guitarSound";
import { Bt, K, Keys, Meter, nameOf, Next, Prog, R, Sel, useUnit, Wheels, type Choice } from "./vstFaceKit";
import { Glyph } from "../Icons";
import "./vstGuitar.css";

const PATH = {
  strat: "M 440 108 C 456 104 474 96 494 82 C 516 66 518 44 494 35 C 462 23 420 25 380 37 C 340 49 310 57 270 51 C 225 43 190 13 135 13 C 60 13 20 74 23 152 C 25 232 74 291 146 289 C 200 287 232 252 282 250 C 322 248 350 273 398 275 C 436 277 466 263 478 243 C 488 225 474 214 454 208 C 440 204 430 198 426 190 L 440 190 Z",
  tele: "M 440 108 L 436 92 C 432 56 410 27 366 23 C 328 20 306 49 264 51 C 220 53 190 13 134 13 C 58 13 20 74 23 150 C 20 228 60 289 136 289 C 192 289 220 251 266 250 C 306 249 330 279 376 279 C 426 279 466 263 474 238 C 480 214 456 208 440 204 C 430 201 424 196 422 190 L 440 190 Z",
  lp: "M 440 108 L 434 86 C 424 52 392 32 352 35 C 312 38 296 63 258 60 C 214 57 190 11 128 11 C 54 11 18 74 20 150 C 18 228 54 291 128 291 C 192 291 214 245 258 242 C 296 239 312 264 354 268 C 402 272 448 260 458 236 C 466 214 446 204 428 201 C 416 199 410 194 408 188 L 440 188 Z",
  gret: "M 440 108 L 434 82 C 424 42 384 25 342 29 C 300 33 290 55 254 53 C 214 50 190 5 126 5 C 48 5 12 72 14 150 C 12 230 48 297 126 297 C 190 297 214 252 256 250 C 294 248 310 273 358 276 C 416 279 464 263 470 234 C 474 212 448 206 430 202 C 418 199 412 194 410 188 L 440 188 Z",
  es: "M 440 108 C 440 98 450 92 462 84 C 482 70 480 46 452 34 C 418 20 372 25 336 38 C 304 50 290 57 256 53 C 214 47 190 5 126 5 C 48 5 12 72 14 150 C 12 228 48 295 126 295 C 190 295 214 253 256 247 C 290 243 304 250 336 262 C 372 275 418 280 452 266 C 480 254 482 230 462 216 C 450 208 440 202 440 192 Z",
  rick: "M 440 108 C 444 96 466 90 486 74 C 502 60 512 42 514 22 C 484 38 434 27 390 27 C 344 27 310 52 270 54 C 222 54 190 9 130 9 C 54 9 16 74 18 150 C 16 226 54 291 130 291 C 190 291 222 246 270 246 C 310 248 344 273 390 273 C 434 273 484 262 514 278 C 512 258 502 240 486 226 C 466 210 444 204 440 192 Z",
  jm: "M 440 108 C 456 106 478 100 498 86 C 522 68 520 43 492 33 C 454 21 414 27 382 41 C 350 54 330 62 296 56 C 246 48 214 11 156 11 C 74 9 22 66 24 140 C 24 214 58 289 126 291 C 178 291 196 252 240 244 C 284 238 320 263 370 273 C 418 283 466 273 476 248 C 484 226 462 214 444 208 C 434 204 428 198 426 190 L 440 190 Z",
  bass: "M 440 110 C 482 108 526 96 552 76 C 574 58 566 38 540 33 C 494 25 440 35 396 47 C 352 58 326 62 290 56 C 240 48 210 11 152 11 C 72 9 22 66 24 142 C 24 216 60 289 130 291 C 184 291 204 252 250 246 C 296 240 330 265 378 273 C 426 281 476 271 486 246 C 494 224 472 214 452 208 C 440 204 432 198 430 190 L 440 190 Z",
  dread: "M 14 150 C 14 74 72 16 158 16 C 240 16 306 38 360 50 C 418 64 452 38 494 38 C 548 38 592 66 612 112 L 612 188 C 592 234 548 262 494 262 C 452 262 418 236 360 248 C 306 260 240 282 158 282 C 72 282 14 226 14 150 Z",
  jumbo: "M 14 150 C 14 66 74 12 166 12 C 252 12 320 36 374 48 C 432 60 456 36 502 36 C 558 36 596 66 612 114 L 612 186 C 596 234 558 264 502 264 C 456 264 432 240 374 252 C 320 264 252 288 166 288 C 74 288 14 234 14 150 Z",
  viol: "M 14 150 C 10 66 64 12 150 12 C 214 12 262 34 306 36 C 300 60 318 84 360 86 C 398 86 414 68 418 44 C 446 28 486 26 516 44 C 552 66 574 104 612 116 L 612 184 C 574 196 552 234 516 256 C 486 274 446 272 418 256 C 414 232 398 214 360 214 C 318 216 300 240 306 264 C 262 266 214 288 150 288 C 64 288 10 234 14 150 Z" };
type Pu = "single" | "humb" | "gold" | "split" | "none";
interface Axe { b: keyof typeof PATH; f: [string, string, string]; guard?: string; pu: Pu; neck: "rose" | "maple"; hole?: "round" | "cone" | "f" | "slash"; inlay: "dot" | "block" | "none"; hw?: string }
const o = (l: number, c: number, h: number) => `oklch(${l} ${c} ${h})`;
const SUN: Axe["f"] = [o(0.84, 0.14, 78), o(0.55, 0.15, 44), o(0.16, 0.02, 40)], CREAM = o(0.93, 0.03, 92), BLACK = o(0.17, 0.004, 60), SPRUCE: Axe["f"] = [o(0.87, 0.075, 82), o(0.8, 0.085, 76), o(0.62, 0.1, 62)];
const AXE: Record<GuitarId, Axe> = {
  strat: { b: "strat", f: SUN, guard: CREAM, pu: "single", neck: "rose", inlay: "dot" },
  tele: { b: "tele", f: [o(0.86, 0.1, 82), o(0.79, 0.12, 74), o(0.6, 0.12, 60)], guard: BLACK, pu: "single", neck: "maple", inlay: "dot" },
  lespaul: { b: "lp", f: [o(0.78, 0.15, 66), o(0.55, 0.18, 36), o(0.3, 0.13, 26)], guard: CREAM, pu: "humb", neck: "rose", inlay: "block" },
  gretsch: { b: "gret", f: [o(0.74, 0.17, 52), o(0.62, 0.18, 44), o(0.4, 0.13, 38)], guard: o(0.8, 0.12, 88), pu: "gold", neck: "rose", hole: "f", inlay: "block", hw: "gold" },
  es335: { b: "es", f: [o(0.55, 0.2, 27), o(0.42, 0.18, 26), o(0.24, 0.1, 25)], guard: BLACK, pu: "humb", neck: "rose", hole: "f", inlay: "dot" },
  ricken: { b: "rick", f: [o(0.8, 0.16, 62), o(0.6, 0.21, 32), o(0.42, 0.18, 25)], guard: CREAM, pu: "single", neck: "rose", hole: "slash", inlay: "block" },
  jazzmaster: { b: "jm", f: [o(0.72, 0.07, 200), o(0.64, 0.08, 205), o(0.46, 0.07, 215)], guard: o(0.5, 0.13, 30), pu: "gold", neck: "rose", inlay: "dot" },
  dread: { b: "dread", f: SPRUCE, guard: BLACK, pu: "none", neck: "rose", hole: "round", inlay: "dot" },
  jumbo: { b: "jumbo", f: SUN, guard: o(0.4, 0.13, 28), pu: "none", neck: "rose", hole: "round", inlay: "block" },
  nylon: { b: "dread", f: [o(0.78, 0.11, 66), o(0.7, 0.12, 60), o(0.5, 0.11, 48)], pu: "none", neck: "rose", hole: "round", inlay: "none" },
  twelve: { b: "jumbo", f: SPRUCE, guard: o(0.4, 0.13, 28), pu: "none", neck: "rose", hole: "round", inlay: "dot" },
  resonator: { b: "dread", f: [o(0.93, 0.004, 240), o(0.74, 0.006, 240), o(0.45, 0.008, 240)], pu: "none", neck: "rose", hole: "cone", inlay: "dot" },
  pbass: { b: "bass", f: SUN, guard: o(0.42, 0.13, 30), pu: "split", neck: "maple", inlay: "dot" },
  jbass: { b: "bass", f: [o(0.55, 0.2, 27), o(0.46, 0.19, 27), o(0.3, 0.13, 26)], guard: CREAM, pu: "single", neck: "rose", inlay: "block" },
  stingray: { b: "bass", f: SPRUCE, guard: BLACK, pu: "humb", neck: "maple", inlay: "dot" },
  upright: { b: "viol", f: [o(0.62, 0.14, 50), o(0.48, 0.13, 42), o(0.26, 0.08, 34)], pu: "none", neck: "rose", hole: "f", inlay: "none" } };

const NUT = 1132, OPEN = { six: [40, 45, 50, 55, 59, 64], four: [28, 33, 38, 43] };
const fretX = (bridge: number, n: number) => bridge + (NUT - bridge) * 2 ** (-n / 12); // the real spacing: each fret shortens the string by a twelfth of an octave
const F_HOLE = "M-7 -34a7 7 0 1 1 10 5C-6 -14 9 14 1 29a7 7 0 1 1 -10 -5C0 12 -14 -14 -7 -34Z";

export function AxePicture({ id, pickups, held = [], shake = false }: { id: GuitarId; pickups: { pos: number }[]; held?: [string: number, fret: number][]; shake?: boolean }) {
  const a = AXE[id], box = a.pu === "none", bass = GUITARS.find((g) => g.id === id)!.kind === "bass", open = bass ? OPEN.four : OPEN.six, n = open.length, bridge = box ? 190 : 168, join = box ? 606 : 446, hole = 430, key = `ax-${id}`;
  const yAt = (k: number, x: number) => 150 + (k - (n - 1) / 2) * ((bass ? 15 : 11.4) - ((x - bridge) / (NUT - bridge)) * (bass ? 4 : 3)), fretless = id === "upright", frets = Array.from({ length: box ? 19 : 22 }, (_, i) => i + 1).filter((i) => fretX(bridge, i) > join - 40 + (box ? 30 : 0)), metal = a.hw === "gold" ? "url(#gt-gold)" : "url(#gt-chrome)";
  return (
    <g>
      <defs>
        <radialGradient id={key} cx="0.42" cy="0.5" r="0.62"><stop offset="0" stopColor={a.f[0]} /><stop offset="0.6" stopColor={a.f[1]} /><stop offset="1" stopColor={a.f[2]} /></radialGradient>
        <clipPath id={`${key}-c`}><path d={PATH[a.b]} /></clipPath>
      </defs>
      <path d={PATH[a.b]} transform="translate(5 12)" fill="oklch(0 0 0 / 0.6)" filter="url(#gt-blur)" />
      <path d={PATH[a.b]} fill={`url(#${key})`} stroke={box || a.hole === "f" ? CREAM : a.f[2]} strokeWidth={box ? 5 : 4} />
      <g clipPath={`url(#${key}-c)`}>
        <rect width="640" height="300" filter="url(#gt-wood)" opacity={id === "resonator" || id === "jazzmaster" ? 0.05 : 0.34} />
        <path d="M-20 90C140 -30 420 -20 620 60C420 40 160 50 -20 190Z" fill="oklch(1 0 0 / 0.2)" filter="url(#gt-soft)" />
        <path d={PATH[a.b]} fill="none" stroke="oklch(0 0 0 / 0.5)" strokeWidth="16" filter="url(#gt-soft)" />
        <path d={PATH[a.b]} fill="none" stroke="oklch(1 0 0 / 0.34)" strokeWidth="5" transform="translate(3 5)" filter="url(#gt-fine)" />
      </g>
      {a.guard && (box ? <path d="M394 192C420 214 452 214 474 194C486 226 470 246 430 244C388 242 366 222 394 192Z" fill={a.guard} opacity="0.92" /> : a.hole === "f" || id === "lespaul" ? <path d="M238 196L420 186C410 206 380 214 366 232C330 238 270 232 238 224Z" fill={a.guard} stroke="oklch(0 0 0 / 0.3)" /> : id === "tele" ? <path d="M250 94C330 84 400 84 446 112V196C414 214 396 238 348 246C304 246 262 236 250 196Z" fill={a.guard} stroke="oklch(1 0 0 / 0.3)" /> : <path d="M196 104C250 92 280 76 340 62C390 48 440 38 478 48C490 58 470 78 440 92V206C462 214 474 226 462 240C440 260 390 256 350 246C310 238 280 232 246 238C206 242 188 214 192 186Z" fill={a.guard} stroke="oklch(0 0 0 / 0.35)" />)}
      {a.hole === "round" && <g><circle cx={hole} cy="150" r="60" fill="none" stroke={BLACK} strokeWidth="3" /><circle cx={hole} cy="150" r="54" fill="none" stroke={id === "nylon" ? o(0.5, 0.12, 40) : CREAM} strokeWidth="6" strokeDasharray={id === "nylon" ? "4 3" : undefined} /><circle cx={hole} cy="150" r="46" fill="url(#gt-hole)" /></g>}
      {a.hole === "cone" && <g><circle cx="190" cy="150" r="104" fill="url(#gt-chrome)" stroke="oklch(0.35 0 0)" strokeWidth="2" />{Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx="190" cy="78" rx="11" ry="17" fill="oklch(0.18 0 0)" transform={`rotate(${i * 30} 190 150)`} />)}<circle cx="190" cy="150" r="34" fill="url(#gt-chrome)" stroke="oklch(0.3 0 0)" />{[[430, 62], [430, 238]].map(([x, y]) => <circle key={y} cx={x} cy={y} r="24" fill="url(#gt-mesh)" stroke="oklch(0.6 0 0)" strokeWidth="3" />)}</g>}
      {a.hole === "f" && [66, 234].map((y, i) => <path key={y} d={F_HOLE} transform={`translate(${fretless ? 300 : 232} ${y}) rotate(${i ? 96 : 84}) scale(${fretless ? 1.5 : 1.15})`} fill="oklch(0.08 0.01 40)" stroke={CREAM} strokeWidth="1" />)}
      {a.hole === "slash" && <path d="M150 62C190 44 250 44 290 58C250 62 200 66 160 78Z" fill="oklch(0.08 0.01 40)" stroke={CREAM} strokeWidth="2" />}
      {/* neck and head */}
      <path d={`M${join - 12} 109L${NUT} 119V181L${join - 12} 191Z`} transform="translate(0 7)" fill="oklch(0 0 0 / 0.5)" filter="url(#gt-soft)" />
      <path d={`M${NUT - 2} 119C1160 112 1176 96 1250 98V202C1176 204 1160 188 ${NUT - 2} 181Z`} fill={a.neck === "maple" || id === "strat" ? "url(#gt-maple)" : `url(#${key})`} stroke="oklch(0 0 0 / 0.6)" />
      <path d={`M${join - 12} 109L${NUT} 119V181L${join - 12} 191Z`} fill={a.neck === "maple" ? "url(#gt-maple)" : "url(#gt-rose)"} stroke={box || a.hole === "f" ? CREAM : "oklch(0 0 0 / 0.7)"} strokeWidth="1.5" />
      <path d={`M${join - 12} 109L${NUT} 119V181L${join - 12} 191Z`} filter="url(#gt-wood)" opacity="0.3" />
      {!fretless && [3, 5, 7, 9, 12, 15, 17, 19, 21].filter((i) => frets.includes(i)).map((i) => { const x = (fretX(bridge, i) + fretX(bridge, i - 1)) / 2, w = fretX(bridge, i - 1) - fretX(bridge, i); return a.inlay === "block" ? <rect key={i} x={x - w * 0.3} y="126" width={w * 0.6} height="48" rx="2" fill="url(#gt-pearl)" /> : a.inlay === "dot" ? <g key={i} fill={a.neck === "maple" ? BLACK : "url(#gt-pearl)"}>{i === 12 ? <><circle cx={x} cy="132" r="5" /><circle cx={x} cy="168" r="5" /></> : <circle cx={x} cy="150" r="5" />}</g> : null; })}
      {!fretless && frets.map((i) => { const x = fretX(bridge, i), h = 31 + ((NUT - x) / (NUT - join)) * 9; return <g key={i}><rect x={x - 1} y={150 - h} width="4.4" height={h * 2} fill="oklch(0 0 0 / 0.45)" /><rect x={x - 1.8} y={150 - h} width="3.4" height={h * 2} rx="1" fill="url(#gt-fret)" /></g>; })}
      <rect x={NUT - 3} y="118" width="7" height="64" rx="1.5" fill={CREAM} />
      {/* pickups, where they really are: a share of the length of the string */}
      {!box && pickups.map((p, i) => { const x = bridge + p.pos * (NUT - bridge); return a.pu === "single" ? <g key={i}><rect x={x - 11} y="108" width="22" height="84" rx="11" fill={id === "tele" && i ? "url(#gt-chrome)" : a.guard === CREAM ? o(0.96, 0.01, 92) : BLACK} stroke="oklch(0 0 0 / 0.5)" />{open.map((_, k) => <circle key={k} cx={x} cy={yAt(k, x)} r="3.6" fill="url(#gt-chrome)" />)}</g> : a.pu === "split" ? <g key={i} fill={BLACK} stroke="oklch(0.4 0 0)"><rect x={x - 26} y="112" width="28" height="42" rx="6" /><rect x={x} y="146" width="28" height="42" rx="6" /></g> : <g key={i}><rect x={x - 24} y="104" width="48" height="92" rx="4" fill={a.guard === CREAM ? CREAM : BLACK} stroke="oklch(0 0 0 / 0.5)" /><rect x={x - 18} y="110" width="36" height="80" rx="4" fill={metal} stroke="oklch(0.3 0 0)" />{open.map((_, k) => <circle key={k} cx={x + 8} cy={yAt(k, x)} r="3" fill="oklch(0.35 0 0)" />)}</g>; })}
      {/* bridge, knobs */}
      {box && id !== "resonator" ? <g><rect x={bridge - 26} y="84" width="40" height="132" rx="10" fill="url(#gt-rose)" stroke="oklch(0 0 0 / 0.6)" /><rect x={bridge - 3} y="112" width="6" height="76" rx="2" fill={CREAM} />{id !== "nylon" && open.map((_, k) => <circle key={k} cx={bridge - 15} cy={yAt(k, bridge)} r="4.4" fill={CREAM} stroke="oklch(0 0 0 / 0.6)" />)}</g> : !box ? <g><rect x={bridge - 26} y="104" width="34" height="92" rx="4" fill={metal} stroke="oklch(0.25 0 0)" />{open.map((_, k) => <rect key={k} x={bridge - 16} y={yAt(k, bridge) - 4} width="22" height="8" rx="1.5" fill="url(#gt-fret)" stroke="oklch(0.3 0 0)" strokeWidth="0.8" />)}{(a.hole === "f" || id === "lespaul") && <rect x={bridge - 66} y="108" width="14" height="84" rx="6" fill={metal} stroke="oklch(0.25 0 0)" />}</g> : null}
      {!box && (a.guard === CREAM && id !== "lespaul" || id === "jazzmaster" || id === "pbass" ? [[250, 226], [290, 234], [330, 234]] : [[120, 222], [168, 238], [216, 246], [150, 256]].slice(id === "stingray" ? 1 : 0)).map(([x, y]) => <g key={x}><circle cx={x + 2} cy={y + 4} r="14" fill="oklch(0 0 0 / 0.5)" /><circle cx={x} cy={y} r="13" fill={a.hw === "gold" ? "url(#gt-gold)" : id === "strat" ? CREAM : id === "lespaul" || id === "es335" ? "url(#gt-gold)" : BLACK} stroke="oklch(0.2 0 0)" /><circle cx={x} cy={y} r="8" fill="oklch(1 0 0 / 0.16)" /></g>)}
      {/* strings, low one on top */}
      {open.map((_, k) => { const thick = (bass ? 5 : 3.4) - k * (bass ? 0.8 : 0.45), y0 = yAt(k, bridge - 14), y1 = yAt(k, NUT), wound = bass || k < 3, on = shake && held.some(([s]) => s === k), col = id === "nylon" && !wound ? "oklch(0.93 0.02 90)" : wound ? "url(#gt-wound)" : "oklch(0.92 0.005 240)"; return <g key={k} data-string={k} data-on={on || undefined}><line x1={bridge - 14} x2={NUT} y1={y0 + 5} y2={y1 + 4} stroke="oklch(0 0 0 / 0.42)" strokeWidth={thick} /><line x1={bridge - 14} x2={NUT} y1={y0} y2={y1 + 0.01} stroke={col} strokeWidth={thick} /><line x1={NUT} x2="1250" y1={y1} y2={150 + (k - (n - 1) / 2) * 14} stroke={col} strokeWidth={thick} />{id === "twelve" && <line x1={bridge - 14} x2="1250" y1={y0 + 3.6} y2={y1 + 3.4} stroke="oklch(0.92 0.005 240)" strokeWidth="1" />}</g>; })}
      {held.map(([s, f]) => { const x = f ? (fretX(bridge, f) + fretX(bridge, f - 1)) / 2 : NUT + 14; return <circle key={s} cx={x} cy={yAt(s, x)} r="9.5" fill="oklch(0.88 0.17 88)" stroke="oklch(0.2 0.04 60)" strokeWidth="2.5" />; })}
    </g>
  );
}

// what the drawings share: metals, woods, the grain
const Paints = () => (
  <defs>
    <linearGradient id="gt-chrome" x2="0.35" y2="1"><stop stopColor="oklch(0.97 0 0)" /><stop offset="0.45" stopColor="oklch(0.72 0.006 240)" /><stop offset="0.55" stopColor="oklch(0.5 0.008 240)" /><stop offset="1" stopColor="oklch(0.86 0.004 240)" /></linearGradient>
    <linearGradient id="gt-gold" x2="0.35" y2="1"><stop stopColor="oklch(0.94 0.08 92)" /><stop offset="0.5" stopColor="oklch(0.7 0.12 82)" /><stop offset="1" stopColor="oklch(0.84 0.12 88)" /></linearGradient>
    <linearGradient id="gt-fret" x2="1" y2="0"><stop stopColor="oklch(0.6 0 0)" /><stop offset="0.4" stopColor="oklch(0.98 0 0)" /><stop offset="1" stopColor="oklch(0.5 0 0)" /></linearGradient>
    <linearGradient id="gt-rose" x2="0" y2="1"><stop stopColor="oklch(0.34 0.045 40)" /><stop offset="0.5" stopColor="oklch(0.28 0.04 38)" /><stop offset="1" stopColor="oklch(0.2 0.03 36)" /></linearGradient>
    <linearGradient id="gt-maple" x2="0" y2="1"><stop stopColor="oklch(0.87 0.09 80)" /><stop offset="0.6" stopColor="oklch(0.79 0.1 74)" /><stop offset="1" stopColor="oklch(0.62 0.1 66)" /></linearGradient>
    <linearGradient id="gt-pearl" x2="1" y2="1"><stop stopColor="oklch(0.96 0.02 180)" /><stop offset="0.5" stopColor="oklch(0.84 0.02 90)" /><stop offset="1" stopColor="oklch(0.94 0.03 20)" /></linearGradient>
    <radialGradient id="gt-hole"><stop stopColor="oklch(0.13 0.02 50)" /><stop offset="0.8" stopColor="oklch(0.07 0.01 50)" /><stop offset="1" stopColor="oklch(0.02 0 0)" /></radialGradient>
    <pattern id="gt-wound" width="3" height="8" patternUnits="userSpaceOnUse"><rect width="3" height="8" fill="oklch(0.78 0.04 75)" /><rect width="1" height="8" fill="oklch(0.48 0.04 60)" /></pattern>
    <pattern id="gt-mesh" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="oklch(0.14 0 0)" /><path d="M0 0H5M0 0V5" stroke="oklch(0.7 0 0)" /></pattern>
    <filter id="gt-blur" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="9" /></filter><filter id="gt-soft"><feGaussianBlur stdDeviation="6" /></filter><filter id="gt-fine"><feGaussianBlur stdDeviation="1.6" /></filter>
    <filter id="gt-wood" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.13" numOctaves="3" seed="7" /><feColorMatrix values="0 0 0 0 0.12  0 0 0 0 0.06  0 0 0 0 0.02  0 1.9 0 0 -0.7" /><feComposite in2="SourceGraphic" operator="in" /></filter>
  </defs>
);

const AMPS: Choice<Amp>[] = [["di", "DIRECT", "Sans ampli"], ["clean", "CLEAN", "Son clair"], ["crunch", "CRUNCH", "Un peu sale"], ["lead", "LEAD", "Saturé, qui tient"], ["tremolo", "TREMOLO", "Le volume ondule"], ["chorus80", "CHORUS", "Le chorus des années 80"]];
export function Guitar(): ReactNode {
  const u = useUnit(), g = guitarOf(u.p), svg = useRef<SVGSVGElement>(null), [, tick] = useState(0), down = useRef<number | null>(null), open = g.kind === "bass" ? OPEN.four : OPEN.six, bridge = AXE[g.id].pu === "none" ? 190 : 168;
  const held: [number, number][] = []; // each note goes to the free string where it lies nearest the nut
  for (const m of [...u.v.keys].sort((a, b) => a - b)) { const at = open.map((n, k) => [k, m - n] as [number, number]).filter(([k, f]) => f >= 0 && f <= 19 && !held.some(([s]) => s === k)).sort((a, b) => a[1] - b[1])[0]; if (at) held.push(at); }
  const press = (e: PointerEvent<SVGRectElement>) => {
    const r = svg.current!.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 1240, y = ((e.clientY - r.top) / r.height) * 300, k = Math.max(0, Math.min(open.length - 1, Math.round((y - 150) / (open.length === 4 ? 13 : 10.2) + (open.length - 1) / 2))), fret = x >= NUT || x < bridge + 200 ? 0 : Math.min(19, Math.ceil(12 * Math.log2((NUT - bridge) / (x - bridge))));
    e.currentTarget.setPointerCapture(e.pointerId); down.current = open[k] + fret; u.on(down.current); tick((n) => n + 1);
  };
  const lift = () => { if (down.current !== null) { u.off(down.current); down.current = null; tick((n) => n + 1); } };
  return (
    <div className="vf-b gt">
      <div className="gt-stand">
        <svg ref={svg} viewBox="0 0 1240 300" role="img" aria-label={`${g.name} : clique une corde sur le manche pour la jouer`}><Paints /><AxePicture id={g.id} pickups={g.pickups} held={held} shake /><rect x={bridge} y="96" width={1240 - bridge} height="108" fill="transparent" className="gt-play" onPointerDown={press} onPointerUp={lift} onPointerCancel={lift} /></svg>
      </div>
      <div className="gt-rack" role="group" aria-label="Guitares">{GUITARS.filter((x) => x.kind === g.kind).map((x) => <button type="button" key={x.id} aria-pressed={x.id === g.id} title={`${x.name}, ${x.maker}`} onClick={() => u.set({ gtr: x.id, gtrPick: 0 })}><svg viewBox="0 0 1240 300" aria-hidden="true"><AxePicture id={x.id} pickups={x.pickups} /></svg><b>{x.name}</b></button>)}</div>
      <div className="gt-amp">
        <div className="gt-panel">
          <div className="gt-name"><b>AVA</b><span>{g.kind === "bass" ? "BASS HEAD" : g.kind === "acoustic" ? "ACOUSTIC PREAMP" : "TUBE COMBO"}</span></div>
          <K p="drive" t="GAIN" /><K p="eqLow" t="BASS" /><K p="eqMid" t="MIDDLE" /><K p="eqHigh" t="TREBLE" /><K p="cutoff" t="TONE" /><K p="chorus" t="CHORUS" /><K p="delay" t="ECHO" /><K p="reverb" t="REVERB" /><K p="release" t="SUSTAIN" /><K p="volume" t="VOLUME" /><i className="lamp-r" data-on title="Sous tension" />
        </div>
        <div className="gt-cloth">
          <div className="gt-lcd"><Next d={-1} t={<Glyph k="left" />} c="pg" /><div><b>{g.name}</b><span>{nameOf(u)}</span></div><Next d={1} t={<Glyph k="right" />} c="pg" /></div>
          <div className="gt-row"><Sel v={u.p.gtrAmp as Amp} o={AMPS} set={(gtrAmp) => u.set({ gtrAmp })} t="AMP" fr="Ampli" c="bar" s="l" spread={280} d="gtrAmp" />{g.pickups.length > 1 && <Sel v={u.p.gtrPick} o={g.pickups.map((p, i): Choice<number> => [i, p.name.toUpperCase(), p.name])} set={(gtrPick) => u.set({ gtrPick })} t="PICKUP" fr="Micro" c="bar" s="l" spread={90} d="gtrPick" />}<K p="gtrHand" t="HAND" /><K p="gtrHard" t="PICK" /><Bt on={u.p.gtrMute > 0.1} go={() => u.set({ gtrMute: u.p.gtrMute > 0.1 ? 0 : 0.8 })} t="PALM MUTE" fr="La paume étouffe les cordes" d="gtrMute" c="pg lamp" /><Meter n={12} /></div>
          <Prog n={8} b="pg" label={(_, s) => s?.name.replace(/^.*?· /, "")} />
        </div>
      </div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}
