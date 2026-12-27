"use client";
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { studio, type Capture, type Studio } from "@/lib/audio/studio";
import { soundBank } from "@/lib/audio/soundBankRuntime";
import { encodeWav } from "@/lib/soundBank";
import { BANDS, BAND_LABELS, LANES, PRESETS, STYLES, surprise } from "@/lib/studioMath";
import { HwCrt, HwDial, HwFrame, HwGroup, HwTabs, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./studio.css";

const db = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")} dB`;
const lu = (v: number | undefined) => (v === undefined || v < -70 ? "--" : v.toFixed(1).replace(".", ","));

// Loudness, peaks and the stereo picture, read straight from the audio: only this part redraws
function Meters({ m }: { m: Studio }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    const id = setInterval(() => bump((n) => n + 1), 150);
    let raf = 0, last = 0;
    const L = new Float32Array(1024), R = new Float32Array(1024);
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current, s = m.scope();
      if (!c || t - last < 40) return;
      last = t;
      const g = c.getContext("2d");
      if (!g) return;
      const w = c.width, h = c.height;
      g.globalCompositeOperation = "source-over"; g.fillStyle = "rgba(4,14,20,0.35)"; g.fillRect(0, 0, w, h);
      if (!s) return;
      s[0].getFloatTimeDomainData(L); s[1].getFloatTimeDomainData(R);
      g.fillStyle = "rgba(125,225,255,0.75)";
      for (let i = 0; i < 1024; i += 2) { const x = (R[i] - L[i]) * 0.7, y = (L[i] + R[i]) * 0.7; g.fillRect(w / 2 + x * w * 0.5, h / 2 - y * h * 0.48, 2, 2); }
    };
    raf = requestAnimationFrame(draw);
    return () => { clearInterval(id); cancelAnimationFrame(raf); };
  }, [m]);
  const v = m.meter, target = STYLES.find((s) => s.id === m.style)?.lufs ?? -14, peak = v ? 20 * Math.log10(Math.max(1e-5, v.peakMax)) : -99;
  const bar = (x: number | undefined) => `${Math.max(0, Math.min(100, (((x ?? -60) + 40) / 40) * 100))}%`;
  const corr = v?.corr ?? 0;
  return (
    <div className="grid gap-2 sm:grid-cols-[132px_minmax(0,1fr)]">
      <HwCrt height={112} graticule={false}>
        <canvas ref={canvas} width={224} height={224} className="mx-auto block h-full" role="img" aria-label="Image stéréo : une ligne debout est mono, un nuage large est stéréo" />
      </HwCrt>
      <div className="stu-meters">
        <div className="stu-lufs"><strong>{lu(v?.i)}</strong><span>LUFS<br />moyenne</span></div>
        {([["Instant", v?.m], ["3 s", v?.s]] as const).map(([name, x]) => (
          <div key={name} className="stu-bar"><span>{name}</span><div><i style={{ width: bar(x) }} /><b style={{ left: bar(target) }} aria-hidden /></div><em>{lu(x)}</em></div>
        ))}
        <div className="stu-bar"><span>Stéréo</span><div className="stu-corr"><b style={{ left: `${(corr + 1) * 50}%` }} aria-hidden /></div><em>{v ? (corr < 0 ? "phase !" : corr > 0.97 ? "mono" : "ok") : "--"}</em></div>
        <p>Pic max {peak < -90 ? "--" : db(peak)} · Limiteur {v && v.gr < 0.995 ? db(20 * Math.log10(v.gr)) : "au repos"} <button type="button" className="hw-btn ml-2 px-2" onClick={() => m.resetMeter()}>Remettre à zéro</button></p>
      </div>
    </div>
  );
}

function Wave({ cap }: { cap: Capture }) {
  const [d] = useState(() => {
    const ch = cap.channels[0], n = 120, step = Math.floor(ch.length / n);
    const p = Array.from({ length: n }, (_, b) => { let t = 0; for (let i = b * step; i < (b + 1) * step; i += 16) t = Math.max(t, Math.abs(ch[i])); return t; });
    const top = Math.max(0.01, ...p);
    return p.map((v, i) => { const h = Math.max(1, (v / top) * 38); return `M${i * 3} ${20 - h / 2}h2v${h}h-2z`; }).join("");
  });
  return <svg viewBox="0 0 360 40" preserveAspectRatio="none" aria-hidden><path d={d} /></svg>;
}

export function StudioPanel({ engine }: { engine: DJEngine }) {
  const m = studio(engine);
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  const [tab, setTab] = useState<"master" | "steps" | "capture">("master");
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const player = useRef<{ source: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const latched = useRef(false);
  const paint = useRef<number | null>(null); // the value being painted along the grid

  // the assistant's progress and the engine's messages
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 300); return () => clearInterval(id); }, []);
  // the playing step is lit without redrawing the grid
  useEffect(() => {
    if (tab !== "steps") return;
    let raf = 0, was = -2;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = m.stepNow();
      if (s !== was && grid.current) { was = s; grid.current.dataset.now = String(s); }
    };
    raf = requestAnimationFrame(tick);
    const up = () => { paint.current = null; };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [m, tab]);

  const stop = () => {
    const p = player.current;
    player.current = null; setPlaying(null);
    if (!p) return;
    const t = engine.ctx.currentTime;
    p.gain.gain.setTargetAtTime(0, t, 0.008); p.source.stop(t + 0.05);
  };
  useEffect(() => () => { player.current?.source.stop(); player.current = null; }, []);

  const play = (c: Capture) => {
    const again = playing === c.id;
    stop();
    if (again) return;
    const ctx = engine.ctx, buf = ctx.createBuffer(2, c.channels[0].length, c.sampleRate), source = ctx.createBufferSource(), gain = ctx.createGain();
    c.channels.forEach((ch, i) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    source.buffer = buf; source.loop = c.bars > 0;
    source.connect(gain).connect(engine.mixInput);
    const mine = { source, gain };
    source.onended = () => { gain.disconnect(); if (player.current === mine) { player.current = null; setPlaying(null); } };
    source.start(); player.current = mine; setPlaying(c.id);
  };
  const capture = async (bars: number) => { setBusy(true); await m.capture(bars); setBusy(false); };
  const keep = async (c: Capture) => {
    const meta = await soundBank(engine).save({ name: c.name, kind: c.bars > 0 ? "loop" : "shot", stem: "mix", bars: Math.max(1, c.bars), bpm: c.bpm, sampleRate: c.sampleRate, channels: c.channels });
    m.kept(c.id, !!meta);
    bump();
  };
  const download = (c: Capture) => {
    const url = URL.createObjectURL(new Blob([encodeWav(c.channels, c.sampleRate)], { type: "audio/wav" })), a = document.createElement("a");
    a.href = url; a.download = `${c.name}.wav`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const setStep = (lane: number, s: number, v: number) => { if (m.steps[lane][s] === v) return; m.put({ steps: m.steps.map((r, i) => (i === lane ? r.map((x, j) => (j === s ? v : x)) : r)) }); bump(); };
  const same = (p: number[][]) => p.every((r, i) => r.every((v, j) => v === m.steps[i][j]));
  const run = (on: boolean) => { m.put({ stepOn: on }); bump(); };
  // held: the effects play during the press, then things go back as they were
  const hold = (on: boolean) => { if (on) latched.current = m.stepOn; run(on || latched.current); };

  const listening = m.listening > 0;
  return (
    <HwFrame label="Studio">
      <HwTop title="Studio">
        <span className="text-[11px] text-soft">Sur la sortie générale : ce que tu entends et ce que tu enregistres</span>
      </HwTop>
      <Meters m={m} />
      <div role="status" className="min-h-[16px] text-[12px] text-warn">{m.message}</div>

      {tab === "master" && (
        <div role="tabpanel" aria-label="Mastering" className="flex flex-col gap-2.5">
          <HwGroup title="Assistant" note={m.hasHeard ? "Change de style quand tu veux : le réglage suit, sans réécouter." : "Il écoute 10 secondes du passage le plus fort, puis règle l'équilibre, la largeur et le niveau."}>
            <div className="flex w-full flex-wrap items-center gap-2">
              <button type="button" className="hw-go relative stu-main" disabled={!m.ready} onClick={() => { if (listening) m.cancelListen(); else m.assist(); bump(); }}>
                <span style={{ width: `${m.listening * 100}%` }} aria-hidden />
                <b>{listening ? `J'écoute ${Math.round(m.listening * 100)} % · annuler` : m.on ? "Réécouter et régler" : "Masteriser ce son"}</b>
              </button>
              <div role="group" aria-label="Style" className="flex flex-wrap gap-1.5">
                {STYLES.map((s) => <HwButton key={s.id} label={s.label} title={s.title} on={m.style === s.id} disabled={s.id === "model" && !m.model} onClick={() => { m.setStyle(s.id); bump(); }} />)}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <HwButton label="Mastering" on={m.on} onClick={() => { m.setOn(!m.on); bump(); }} title="Active ou retire le mastering" />
              <HwButton label="Comparer" on={m.compare} disabled={!m.on} onClick={() => { m.setCompare(!m.compare); bump(); }} title="Le son d'origine, au même volume : seule la qualité change" />
              <HwButton label="Retenir comme modèle" on={!!m.model} disabled={listening || !m.ready} onClick={() => { m.keepModel(); bump(); }} title="Écoute 10 secondes d'un morceau que tu aimes : le style Modèle copiera sa couleur" />
            </div>
          </HwGroup>
          <div className="grid gap-2.5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <HwGroup title="Équilibre">
              <div className="stu-eq">
                {BANDS.map((f, i) => (
                  <label key={f}>
                    <em>{m.eq[i] > 0 ? "+" : ""}{m.eq[i].toFixed(1).replace(".", ",")}</em>
                    <input type="range" className="fd-v fd-rest" min={-8} max={8} step={0.1} value={m.eq[i]} aria-label={`${BAND_LABELS[i]} hertz`} aria-valuetext={db(m.eq[i])}
                      onDoubleClick={() => { m.put({ eq: m.eq.map((v, j) => (j === i ? 0 : v)) }); bump(); }}
                      onChange={(e) => { m.put({ eq: m.eq.map((v, j) => (j === i ? Number(e.target.value) : v)) }); bump(); }} />
                    <span>{BAND_LABELS[i]}</span>
                  </label>
                ))}
              </div>
            </HwGroup>
            <HwGroup title="Sortie">
              <HwDial label="Niveau" skin="red" size={52} value={m.gain} min={-12} max={12} def={0} fmt={db} onChange={(v) => { m.put({ gain: v }); bump(); }} />
              <HwDial label="Largeur" skin="cream" size={52} value={m.width} min={0} max={2} def={1} fmt={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { m.put({ width: v }); bump(); }} />
              <HwDial label="Plafond" skin="black" size={52} value={m.ceiling} min={-6} max={-0.1} def={-1} fmt={db} onChange={(v) => { m.put({ ceiling: v }); bump(); }} />
              <HwButton label="Basses au centre" on={m.mono > 0} onClick={() => { m.put({ mono: m.mono > 0 ? 0 : 1 }); bump(); }} title="Les graves en mono : plus solides en club" />
            </HwGroup>
          </div>
        </div>
      )}

      {tab === "steps" && (
        <div role="tabpanel" aria-label="Step FX" className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <HwButton label={m.stepOn ? "En marche" : "Lancer"} on={m.stepOn} onClick={() => run(!m.stepOn)} title="Les effets suivent la mesure du morceau" />
            <button type="button" className="hw-go stu-hold" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}
              onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); hold(true); } }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); hold(false); } }}>
              Tenir pour jouer
            </button>
            <span className="mx-1 h-6 w-px bg-line" aria-hidden />
            {PRESETS.map((p) => <HwButton key={p.id} label={p.label} title={p.title} on={same(p.steps)} onClick={() => { m.put({ steps: p.steps.map((r) => [...r]) }); bump(); }} />)}
            <HwButton label="Surprise" title="Un motif au hasard ; le premier temps reste intact" onClick={() => { m.put({ steps: surprise() }); bump(); }} />
            <HwButton label="Vider" onClick={() => { m.put({ steps: LANES.map(() => Array(16).fill(0)) }); bump(); }} />
            <HwButton label="Sur 2 mesures" on={m.rate === 2} onClick={() => { m.put({ rate: m.rate === 2 ? 1 : 2 }); bump(); }} title="Chaque pas dure deux fois plus longtemps" />
          </div>
          <div className="overflow-x-auto">
            <div ref={grid} className="stu-grid" data-on={m.stepOn}>
              {LANES.map((lane, l) => (
                <div key={lane.id} className="stu-lane" style={{ ["--h" as string]: lane.hue }}>
                  <span title={lane.title}>{lane.label}</span>
                  {m.steps[l].map((v, s) => (
                    <button key={s} type="button" className="hw-step" data-beat={s % 8 < 4 ? "" : undefined} data-s={s} aria-pressed={v > 0} aria-label={`${lane.label}, pas ${s + 1}`}
                      onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); paint.current = v ? 0 : 1; setStep(l, s, paint.current); }}
                      onPointerEnter={() => { if (paint.current !== null) setStep(l, s, paint.current); }}
                      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setStep(l, s, v ? 0 : 1); } }} />
                  ))}
                  <input type="range" min={0} max={1} step={0.01} value={m.amounts[l]} title={lane.amount} aria-label={`${lane.label} : ${lane.amount}`} onChange={(e) => { m.put({ amounts: m.amounts.map((v, j) => (j === l ? Number(e.target.value) : v)) }); bump(); }} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "capture" && (
        <div role="tabpanel" aria-label="Capture" className="flex flex-col gap-2.5">
          <HwGroup title="Garder ce qui vient d'être joué" note="Pas besoin d'avoir lancé un enregistrement : la dernière minute est toujours en mémoire, mix, effets et pads compris.">
            {[1, 2, 4, 8, 16].map((b) => <button key={b} type="button" className="hw-pad stu-cap" disabled={busy || !m.ready} onClick={() => void capture(b)}><b>{b}</b>{b > 1 ? "mesures" : "mesure"}</button>)}
            <button type="button" className="hw-pad stu-cap" disabled={busy || !m.ready} onClick={() => void capture(0)}><b>Tout</b>la minute</button>
          </HwGroup>
          {m.captures.length === 0 ? <p className="py-3 text-center text-[13px] text-soft">Un bon moment vient de passer ? Choisis combien de mesures garder.</p> : (
            <ul className="flex flex-col gap-1.5">
              {m.captures.map((c) => (
                <li key={c.id} className="stu-take">
                  <button type="button" className="hw-transport hw-transport-play stu-play" aria-pressed={playing === c.id} aria-label={`${playing === c.id ? "Arrêter" : "Écouter"} ${c.name}`} onClick={() => play(c)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={playing === c.id ? "M6 6h12v12H6z" : "M8 5l11 7l-11 7z"} /></svg>
                  </button>
                  <div><strong>{c.name}</strong><Wave cap={c} /></div>
                  <HwButton label={c.saved ? "Gardé" : "Garder"} on={c.saved} disabled={c.saved} onClick={() => void keep(c)} title="Dans la Bibliothèque de sons, pour la rejouer sur un pad" />
                  <HwButton label="WAV" onClick={() => download(c)} title="Télécharge le fichier" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <HwTabs label="Pages du Studio" tabs={[["master", "Mastering"], ["steps", "Step FX"], ["capture", "Capture"]] as const} value={tab} onChange={setTab} />
    </HwFrame>
  );
}
