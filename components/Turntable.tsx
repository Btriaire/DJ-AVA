"use client";
import { useEffect, useRef, type CSSProperties, type PointerEvent, type RefObject } from "react";
import type { Deck } from "@/lib/audio/Deck";
import { scratch, type Scratch } from "@/lib/audio/scratch";
import type { DJEngine } from "@/lib/audio/engine";
import { REST, TT, TURN, armAt, grooveLoudness, grooveOf, placeOf, radiusAt } from "@/lib/turntable";
import "./turntable.css";

const deg = (a: number) => (a * 180) / Math.PI;
const box = (r: number) => ({ left: `${((TT.cx - r) / TT.w) * 100}%`, top: `${((TT.cy - r) / TT.h) * 100}%`, width: `${((2 * r) / TT.w) * 100}%`, height: `${((2 * r) / TT.h) * 100}%` });

// the record, pressed from the song itself: loud passages show as lighter bands, quiet ones as dark rings
function press(canvas: HTMLCanvasElement, peaks: Float32Array): void {
  const g = canvas.getContext("2d");
  if (!g) return;
  const S = canvas.width, c = S / 2, mm = c / TT.record, ring = (r: number, w: number, style: string, a = 0, b = 2 * Math.PI) => { g.beginPath(); g.arc(c, c, r * mm, a, b); g.lineWidth = w; g.strokeStyle = style; g.stroke(); };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.clearRect(0, 0, S, S);
  g.beginPath(); g.arc(c, c, c - 1, 0, 2 * Math.PI); g.fillStyle = "#0c0c0e"; g.fill();
  const step = 2.4 / mm, n = Math.round((TT.first - TT.last) / step), loud = grooveLoudness(peaks, n);
  for (let i = 0; i < n; i++) { const v = Math.round(12 + loud[i] ** 1.5 * 34 + rnd() * 6); ring(TT.first - i * step, 1.5, `rgb(${v},${v},${v + 2})`); }
  ring(TT.record - 1, 2.5 * mm, "#1d1d20"); ring(TT.record - 2.4, 1, "#050506"); // the raised edge
  for (let k = 0; k < 3; k++) ring(TT.first + 1.2 + k * 1.1, 0.8, "#26262a"); // lead-in
  g.beginPath(); for (let a = 0; a < 6 * Math.PI; a += 0.05) { const r = (TT.last - 0.8 - (a / (6 * Math.PI)) * 6) * mm; g.lineTo(c + r * Math.cos(a), c + r * Math.sin(a)); } g.lineWidth = 0.9; g.strokeStyle = "#2b2b30"; g.stroke(); // run-out
  g.lineCap = "round"; // hairlines and dust, that turn with it
  for (let k = 0; k < 26; k++) { const a = rnd() * 6.283; ring(62 + rnd() * 84, 0.7, `rgba(255,255,255,${(0.04 + rnd() * 0.09).toFixed(3)})`, a, a + 0.1 + rnd() * 0.7); }
  for (let k = 0; k < 45; k++) { const a = rnd() * 6.283, r = (56 + rnd() * 92) * mm; g.fillStyle = `rgba(255,255,255,${(0.1 + rnd() * 0.25).toFixed(2)})`; g.fillRect(c + r * Math.cos(a), c + r * Math.sin(a), 1 + rnd(), 1 + rnd()); }
}

// pressed at the exact size of the screen: scaled grooves would shimmer
function usePressed(canvas: RefObject<HTMLCanvasElement | null>, peaks: Float32Array): void {
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const o = new ResizeObserver(() => { const n = Math.round(c.clientWidth * Math.max(1.5, window.devicePixelRatio)); if (n) { c.width = c.height = n; press(c, peaks); } });
    o.observe(c);
    return () => o.disconnect();
  }, [canvas, peaks]);
}

// a hand on the record: it holds it, turns it, lets it go
function useHand(m: Scratch, side: "A" | "B", loaded: boolean, onChange: () => void) {
  const held = useRef<number | null>(null);
  const turn = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) / (2 * Math.PI); };
  const letGo = () => { if (held.current === null) return; held.current = null; m.drop(); onChange(); };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!loaded) return; e.currentTarget.setPointerCapture(e.pointerId); if (m.grab(side)) held.current = turn(e); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (held.current === null) return; const a = turn(e); let d = a - held.current; d -= Math.round(d); held.current = a; m.turn(d); },
    onPointerUp: letGo, onPointerCancel: letGo,
  };
}

// the S-shaped arm, drawn pointing down from its pivot at 0,0, needle at 0,230
const TUBE = "M0 -14 L0 92 C0 126 17 132 18.5 158 C19 172 17 180 14.6 188";
function Arm({ id }: { id: string }) {
  return (
    <>
      <rect x="-4" y="-34" width="8" height="24" fill={`url(#${id}-tube)`} />
      <rect x="-17" y="-60" width="34" height="27" rx="2.5" fill={`url(#${id}-weight)`} />
      <rect x="-17" y="-38" width="34" height="5" fill="#d9dade" />
      {[-13, -8.5, -4, 0.5, 5, 9.5, 13].map((x) => <rect key={x} x={x} y="-37.5" width="0.7" height="2.6" fill="#222" />)}
      <path d={TUBE} fill="none" stroke="#3c3e43" strokeWidth="6.6" /><path d={TUBE} fill="none" stroke="#a9acb2" strokeWidth="5.2" /><path d={TUBE} fill="none" stroke="#f7f8fa" strokeWidth="1.5" transform="translate(-0.9 0)" />
      <g transform="translate(14.6 187) rotate(19.8)">
        <rect x="-4.4" y="-4" width="8.8" height="7" rx="1.2" fill={`url(#${id}-tube)`} stroke="#44464b" strokeWidth="0.4" />
        <path d="M-6.5 3 H6.5 L8.4 9 V36 Q8.4 39 5.4 39 H-5.4 Q-8.4 39 -8.4 36 V9 Z" fill={`url(#${id}-shell)`} stroke="#0b0b0c" strokeWidth="0.5" />
        <circle cx="-4" cy="17" r="1.5" fill="#c7a24b" /><circle cx="4" cy="17" r="1.5" fill="#c7a24b" /><path d="M-5 17 H-3 M3 17 H5" stroke="#4d3b12" strokeWidth="0.5" />
        <rect x="-4.6" y="24" width="9.2" height="17" rx="1" fill="#e8e8ea" /><rect x="-4.6" y="35" width="9.2" height="7.5" rx="1" fill="#b3261e" />
        <path d="M8.2 30 q7 1 9.5 -3.5" fill="none" stroke="#c9ccd1" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </>
  );
}

export function Turntable({ engine, deck, side, onChange, onStart }: { engine: DJEngine; deck: Deck; side: "A" | "B"; onChange: () => void; onStart?: () => void }) {
  const m = scratch(engine), id = `tt${side}`, loaded = !!deck.name, peaks = deck.peaks;
  const canvas = useRef<HTMLCanvasElement>(null), record = useRef<HTMLDivElement>(null), dots = useRef<SVGSVGElement>(null), sheen = useRef<HTMLDivElement>(null);
  const arm = useRef<SVGGElement>(null), shadow = useRef<SVGGElement>(null), root = useRef<HTMLDivElement>(null);
  const carried = useRef<number | null>(null), hand = useHand(m, side, loaded, onChange); // the arm between two fingers; the hand on the record
  usePressed(canvas, peaks);

  useEffect(() => {
    let raf = 0, last = performance.now(), speed = 0, coast = 0, spots = 0, angle = REST, lift = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.1, (now - last) / 1000), mine = !!m.active && m.deck === deck, target = deck.playing ? deck.playbackRate : 0;
      last = now;
      // a heavy platter: it takes a moment to reach its speed and to stop, while the sound is already there
      const before = speed;
      speed += Math.max(-dt / 0.55, Math.min(dt / 0.45, target - speed));
      if (!mine) coast += (((before + speed) / 2 - target) * dt) / TURN;
      const turns = (mine ? m.base() + m.place : deck.position()) / TURN + coast, a = (((turns % 1) + 1) % 1) * 360;
      if (record.current) record.current.style.transform = `rotate(${a.toFixed(2)}deg)`;
      if (sheen.current) sheen.current.style.transform = `rotate(${(Math.sin((a * Math.PI) / 180) * 1.4).toFixed(2)}deg)`; // no record is perfectly flat
      // under the strobe lamp, the dots stand still at the exact speed and drift with the pitch
      spots = (spots + (speed > 0.75 ? speed - 1 : speed) * 200 * dt) % 360;
      if (dots.current) dots.current.style.transform = `rotate(${spots.toFixed(2)}deg)`;
      const parked = !deck.name || (!deck.playing && !mine && deck.position() < 0.05), to = carried.current ?? (parked ? REST : armAt(grooveOf(deck.position() / (deck.duration || 1)))), gap = to - angle;
      const up = carried.current !== null || Math.abs(gap) > 0.012;
      lift += Math.max(-dt * 5, Math.min(dt * 7, (up ? 1 : 0) - lift));
      if (carried.current !== null || !up) angle = to; else if (lift > 0.8) angle += Math.sign(gap) * Math.min(Math.abs(gap), dt * (0.12 + Math.abs(gap) * 4));
      const r = deg(angle) - 90;
      arm.current?.setAttribute("transform", `translate(${TT.px} ${TT.py}) rotate(${r.toFixed(3)}) scale(${(1 + lift * 0.014).toFixed(4)})`);
      shadow.current?.setAttribute("transform", `translate(${(TT.px + 2.5 + lift * 6).toFixed(1)} ${(TT.py + 4 + lift * 9).toFixed(1)}) rotate(${r.toFixed(3)})`);
      if (root.current) root.current.dataset.run = speed > 0.02 ? "1" : "0";
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [deck, m]);

  const armAngle = (e: PointerEvent) => {
    const b = root.current!.getBoundingClientRect(), a = Math.atan2(((e.clientY - b.top) / b.height) * TT.h - TT.py, ((e.clientX - b.left) / b.width) * TT.w - TT.px);
    return Math.max(REST, Math.min(armAt(TT.last), a < 0 ? a + 2 * Math.PI : a));
  };
  const putDown = () => {
    const a = carried.current;
    if (a === null) return;
    carried.current = null;
    const k = placeOf(radiusAt(a));
    if (k === null) { deck.pause(); deck.seek(0); } else deck.seek(k * deck.duration);
    onChange();
  };
  const pitch = (v: number) => { deck.setPitch(v); onChange(); };
  const fast = deck.pitchPct > 20;

  return (
    <div ref={root} className="tt" style={{ aspectRatio: `${TT.w} / ${TT.h}` }}>
      <i className="tt-screw" style={{ left: "1.6%", top: "2%" }} /><i className="tt-screw" style={{ right: "1.6%", top: "2%" }} /><i className="tt-screw" style={{ right: "1.6%", bottom: "2%" }} />
      <div className="tt-well" style={box(TT.platter + 4)} />
      <div className="tt-platter" style={box(TT.platter)}>
        <svg ref={dots as RefObject<SVGSVGElement>} viewBox="0 0 332 332" className="absolute inset-0 h-full w-full" aria-hidden>
          {[[163.2, 1.7], [160.2, 2.2], [156.9, 2.6], [153.9, 1.7]].map(([r, w], i) => <circle key={r} cx="166" cy="166" r={r} fill="none" stroke="#f0f1f4" strokeWidth={w} strokeLinecap="round" pathLength={180} strokeDasharray="0.01 0.99" strokeDashoffset={i * 0.25} />)}
        </svg>
        <div className="tt-rimlight" /><div className="tt-lamp" />
      </div>
      <div
        className="tt-hand" style={box(TT.record)} role="img" aria-label={loaded ? `Disque de la platine ${side} : attrape-le et tourne pour scratcher` : `Platine ${side}, sans disque`} title={loaded ? "Attrape le disque et tourne : tu scratches" : `Platine ${side} : pas de morceau`}
        {...hand}
      >
        <div ref={record} className="tt-record" data-empty={loaded ? undefined : ""}>
          <canvas ref={canvas} />
          <div className="tt-label" data-side={side}>
            {deck.coverArt
              ? <img decoding="async" referrerPolicy="no-referrer" src={deck.coverArt} alt="" draggable={false} />
              : <><b>DJ-AVA</b><em>{side}</em><span>{deck.name}</span><small>33 1/3 tr/min{deck.bpm ? ` · ${Math.round(deck.bpm)} BPM` : ""}</small></>}
            <i />
          </div>
        </div>
        <div ref={sheen} className="tt-sheen" /><i className="tt-spindle" />
      </div>

      <svg className="tt-arm" viewBox={`0 0 ${TT.w} ${TT.h}`} aria-hidden>
        <defs>
          <linearGradient id={`${id}-tube`}><stop offset="0" stopColor="#5b5e64" /><stop offset=".35" stopColor="#fbfbfc" /><stop offset=".65" stopColor="#a4a7ad" /><stop offset="1" stopColor="#4a4c51" /></linearGradient>
          <linearGradient id={`${id}-weight`}><stop offset="0" stopColor="#37393d" /><stop offset=".25" stopColor="#d4d6da" /><stop offset=".45" stopColor="#8d9096" /><stop offset=".8" stopColor="#4b4d52" /><stop offset="1" stopColor="#1f2023" /></linearGradient>
          <linearGradient id={`${id}-shell`}><stop offset="0" stopColor="#111214" /><stop offset=".3" stopColor="#4a4c51" /><stop offset="1" stopColor="#16171a" /></linearGradient>
          <radialGradient id={`${id}-base`} cx=".38" cy=".3" r=".8"><stop offset="0" stopColor="#dfe1e4" /><stop offset=".45" stopColor="#8e9197" /><stop offset="1" stopColor="#3a3c41" /></radialGradient>
          <radialGradient id={`${id}-dark`} cx=".4" cy=".3" r=".8"><stop offset="0" stopColor="#4c4e54" /><stop offset="1" stopColor="#121315" /></radialGradient>
          <filter id={`${id}-soft`} x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="2.2" /></filter>
        </defs>
        {/* base of the arm: height ring, lift lever, anti-skating dial, rest */}
        <circle cx={TT.px + 2} cy={TT.py + 5} r="39" fill="#000" opacity=".4" filter={`url(#${id}-soft)`} />
        <circle cx={TT.px} cy={TT.py} r="37" fill={`url(#${id}-base)`} stroke="#2a2b2f" strokeWidth=".8" />
        <circle cx={TT.px} cy={TT.py} r="33.5" fill="none" stroke="#26272a" strokeWidth="4" pathLength={120} strokeDasharray=".45 .55" />
        <circle cx={TT.px} cy={TT.py} r="29" fill={`url(#${id}-dark)`} />
        <g transform="translate(414 124)"><circle cx=".8" cy="1.6" r="11.5" fill="#000" opacity=".4" /><circle r="11" fill={`url(#${id}-base)`} stroke="#2a2b2f" strokeWidth=".6" /><circle r="7" fill={`url(#${id}-dark)`} /><path d="M0 -7 V-2" stroke="#fff" strokeWidth="1.2" /><text y="19" textAnchor="middle" className="tt-ink">ANTI-SKATING</text></g>
        <path d="M398 104 L416 96" stroke="#2a2b2f" strokeWidth="4.6" strokeLinecap="round" /><path d="M398 104 L416 96" stroke="#d6d8dc" strokeWidth="2.6" strokeLinecap="round" />
        <g transform="translate(350.500 181)"><rect x="-8" y="-5" width="22" height="13" rx="3" fill="#000" opacity=".35" /><rect x="-9" y="-7" width="22" height="12" rx="3" fill={`url(#${id}-dark)`} /><path d="M-4 -7 V-1 Q2 5 8 -1 V-7" fill="none" stroke="#9a9da3" strokeWidth="2" /></g>
        <g ref={shadow} opacity=".42" filter={`url(#${id}-soft)`}><path d={TUBE} fill="none" stroke="#000" strokeWidth="6" /><rect x="-16" y="-60" width="32" height="28" rx="3" /><rect x="-8" y="3" width="16" height="38" rx="3" transform="translate(14.6 187) rotate(19.8)" /></g>
        <g ref={arm}>
          <Arm id={id} />
          <rect x="-26" y="176" width="56" height="70" fill="transparent" className={loaded ? "tt-grip" : undefined}
            onPointerDown={(e) => { if (!loaded) return; e.currentTarget.setPointerCapture(e.pointerId); carried.current = armAngle(e); }}
            onPointerMove={(e) => { if (carried.current !== null) carried.current = armAngle(e); }}
            onPointerUp={putDown} onPointerCancel={() => { carried.current = null; }}><title>Prends la tête et pose l&apos;aiguille où tu veux dans le morceau, ou sur son support pour arrêter</title></rect>
        </g>
        <circle cx={TT.px} cy={TT.py} r="15" fill={`url(#${id}-base)`} stroke="#1d1e21" strokeWidth=".8" /><circle cx={TT.px} cy={TT.py} r="6" fill={`url(#${id}-dark)`} /><circle cx={TT.px - 1.4} cy={TT.py - 1.8} r="1.6" fill="#fff" opacity=".6" />
        <text x="292" y="342" className="tt-ink tt-brand">DJ-AVA</text><text x="292" y="348.500" className="tt-ink">ENTRAÎNEMENT DIRECT · QUARTZ</text>
        <text x="434" y="186" textAnchor="middle" className="tt-ink tt-scale">PITCH</text>
        {[-8, -6, -4, -2, 0, 2, 4, 6, 8].map((v) => <g key={v} className="tt-scale"><path d={`M419 ${262 + v * 7.6} H${v ? 423 : 425}`} stroke="#17181a" strokeWidth={v ? 0.7 : 1.3} /><text x="416.500" y={264 + v * 7.6} textAnchor="end" className="tt-ink">{Math.abs(v) || "0"}</text></g>)}
      </svg>

      <span className="tt-strobe" aria-hidden />
      <button type="button" className="tt-start" disabled={!loaded && !onStart} aria-pressed={deck.playing} title="Lecture / pause" onClick={() => { if (onStart) onStart(); else deck.toggle(); onChange(); }}>START<br />STOP</button>
      <div className="tt-speeds">
        <button type="button" disabled={!loaded} aria-pressed={!fast} title="33 tours : la vitesse du disque" onClick={() => { if (fast) pitch(0); }}>33</button>
        <button type="button" disabled={!loaded} aria-pressed={fast} title="45 tours : 35 % plus vite" onClick={() => pitch(35)}>45</button>
      </div>
      <input type="range" className="fd-v fd-rest tt-pitch" min={-8} max={8} step={0.1} disabled={!loaded} value={Math.max(-8, Math.min(8, deck.pitchPct))} aria-label={`Pitch de la platine ${side}`} aria-valuetext={`${deck.pitchPct.toFixed(1)} %`} title="Vitesse : vers le bas, plus vite. Double-clic : 0" onChange={(e) => { const v = parseFloat(e.target.value); pitch(Math.abs(v) < 0.15 ? 0 : v); }} onDoubleClick={() => pitch(0)} />
      <i className="tt-quartz" data-on={loaded && Math.abs(deck.pitchPct) < 0.01 ? "" : undefined} />
    </div>
  );
}

// the small disc of a Console deck: the same record in the grip ring of a controller, with the place in the song lit around it
export function JogDisc({ engine, deck, side, color, progress, onChange }: { engine: DJEngine; deck: Deck; side: "A" | "B"; color: string; progress: number; onChange: () => void }) {
  const m = scratch(engine), loaded = !!deck.name, canvas = useRef<HTMLCanvasElement>(null), record = useRef<HTMLDivElement>(null), hand = useHand(m, side, loaded, onChange);
  usePressed(canvas, deck.peaks);
  useEffect(() => { if (!loaded) return; m.atTable(true); return () => m.atTable(false); }, [m, loaded]);
  useEffect(() => {
    let raf = 0, was = "";
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const mine = !!m.active && m.deck === deck, t = `rotate(${((((mine ? m.base() + m.place : deck.position()) / TURN) % 1) * 360).toFixed(1)}deg)`;
      if (t !== was && record.current) record.current.style.transform = was = t; // nothing to repaint while it is stopped
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [deck, m]);
  return (
    <div className="jog" data-run={deck.playing ? "" : undefined} style={{ "--deck": color, "--at": `${(progress * 360).toFixed(1)}deg` } as CSSProperties}>
      <div className="jog-ring" />
      <div className="tt-hand" role="img" aria-label={loaded ? `Disque du deck ${side} : attrape-le et tourne pour scratcher` : `Deck ${side}, sans disque`} title={loaded ? "Attrape le disque et tourne : tu scratches" : `Deck ${side} : pas de morceau`} {...hand}>
        <div ref={record} className="tt-record" data-empty={loaded ? undefined : ""}>
          <canvas ref={canvas} /><i className="jog-mark" />
          <div className="tt-label" data-side={side}>
            {deck.coverArt ? <img decoding="async" referrerPolicy="no-referrer" src={deck.coverArt} alt="" draggable={false} /> : <strong>{side}</strong>}
          </div>
        </div>
        <div className="tt-sheen" /><i className="tt-spindle" />
      </div>
    </div>
  );
}
