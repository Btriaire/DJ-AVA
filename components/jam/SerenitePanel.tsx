"use client";
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { serenity } from "@/lib/audio/serenity";
import { BREATHS, SERENITY_PRESETS, type SerenitySettings } from "@/lib/calmLevel";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwFrame, HwTop, HwGroup as Group, HwDial as Knob, HwArrow as Arrow, HwCrt, HwTabs } from "../hw/HwFrame";
import { JamHelp } from "./JamHelp";

const MINUTES = [20, 30, 45, 60, 90];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// the screen of the night: nearly black, one slow circle that breathes, the time that is left; a touch brings the app back
function Veille({ m, onClose }: { m: ReturnType<typeof serenity>; onClose: () => void }) {
  const dot = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLDivElement>(null);
  const cur = useRef({ v: 0.5, label: "" });
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const b = m.breathNow();
      const v = b ? b.value : 0.5 + 0.5 * Math.sin(performance.now() / 4000 - Math.PI / 2); // no breath chosen: a slow swell of 8 s
      cur.current.v = v;
      if (dot.current) { dot.current.style.transform = `scale(${0.55 + 0.45 * v})`; dot.current.style.opacity = String(0.35 + 0.35 * v); }
      const left = m.descentLeft();
      const label = b ? (b.phase === "in" ? "inspire" : "expire") : "";
      if (txt.current && (label + String(left === null ? "" : Math.floor(left))) !== cur.current.label) { cur.current.label = label + String(left === null ? "" : Math.floor(left)); txt.current.textContent = `${label}${label && left !== null ? " · " : ""}${left !== null ? mmss(left) : ""}`; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", key); };
  }, [m, onClose]);
  return (
    <div role="dialog" aria-label="Écran de veille" tabIndex={-1} onClick={onClose} className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center gap-6" style={{ background: "var(--sk-well)" }}>
      <div ref={dot} className="h-44 w-44 rounded-full" style={{ background: "radial-gradient(circle, oklch(0.5 0.07 230), oklch(0.2 0.04 235) 70%, transparent)", transition: "transform 0.12s linear" }} />
      <div ref={txt} className="font-mono text-[14px]" style={{ color: "oklch(0.55 0.03 235)" }} />
      <div className="text-[12px]" style={{ color: "oklch(0.5 0.02 235)" }}>Touche l&apos;écran ou Échap pour revenir</div>
    </div>
  );
}

// Sérénité: listening to very calm music: an even level read in advance, a soft tone, a veil under the silence, a long dark reverb, a breathing guide, a descent into sleep
// Dressed as a hardware instrument: wooden cheeks, a preset display, engraved knobs, a scope, tabs along the bottom
export function SerenitePanel({ engine }: { engine: DJEngine }) {
  const m = serenity(engine);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  const [veille, setVeille] = useState(false);
  const [tab, setTab] = useState<"main" | "souffle">("main");
  const pace = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = setInterval(bump, 500); return () => clearInterval(id); }, []);
  // the guide breathes at 60 frames a second without re-rendering the panel
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const b = m.breathNow();
      if (pace.current) { const v = b ? b.value : 0.5; pace.current.style.transform = `scale(${0.5 + 0.5 * v})`; pace.current.style.opacity = String(0.4 + 0.6 * v); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m]);
  const s = m.s;
  const set = (p: Partial<SerenitySettings>) => { m.set(p); bump(); };
  const c = m.curve;
  const left = m.descentLeft();
  const deck = engine.masterDeck() ?? engine.deckA;
  const dur = c ? c.rms.length * c.hop : 0;
  // the scope: the level of the piece (dB), the gain the leveler will apply (a line), the sudden peaks (marks), the playhead
  const W = 600, H = 78;
  const pts = (arr: number[], f: (v: number) => number | string) => arr.filter((_, i) => i % Math.max(1, Math.floor(arr.length / W)) === 0).map((v, i, a) => `${(i / Math.max(1, a.length - 1)) * W},${f(v)}`).join(" ");
  // the preset display: its number, its name, its hint; "PERSO" once a knob has moved
  const pi = SERENITY_PRESETS.findIndex((p) => p.id === m.preset);
  const cur = pi >= 0 ? SERENITY_PRESETS[pi] : null;
  const go = (d: number) => { const n = SERENITY_PRESETS.length; m.usePreset(SERENITY_PRESETS[(((pi >= 0 ? pi : d > 0 ? -1 : 0) + d) % n + n) % n].id); bump(); };
  const lcd = [cur ? `${String(pi + 1).padStart(2, "0")} ${cur.label.toUpperCase()}` : "-- PERSO", (cur?.hint ?? "réglage à toi").slice(0, 24)];

  return (
    <HwFrame label="Sérénité">
        <HwTop title="Sérénité">
          <div className="flex items-center gap-1.5" role="group" aria-label="Ambiances d'écoute">
            <Arrow dir={-1} label="Ambiance précédente" onClick={() => go(-1)} />
            <HwLcd lines={lcd} cols={24} label="Ambiance" />
            <Arrow dir={1} label="Ambiance suivante" onClick={() => go(1)} />
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <HwButton label="Veille" onClick={() => setVeille(true)} title="Un écran presque noir avec un cercle qui respire" />
            <HwButton label="RAZ" onClick={() => { m.reset(); bump(); }} title="Remet les réglages d'origine" />
          </div>
        </HwTop>
        <JamHelp>Pour la musique ultra-calme (ambient, piano, méditation, sommeil). Le niveau du morceau est lu d&apos;avance : le gain baisse avant un pic soudain et reste régulier, sans pomper sur les nappes. Le ton est adouci (aigus, infra-graves), un voile de bruit très bas empêche le silence nu, un halo de réverbération très long prolonge les notes. La respiration donne un guide visuel et un couplage de volume imperceptible. La descente de sommeil baisse le niveau et ferme le filtre sur la durée choisie, puis arrête les platines. L&apos;écran de veille ne montre qu&apos;un cercle qui respire. Les boutons rotatifs se tournent en glissant vers le haut ou le bas, à la molette ou aux flèches ; un double clic les remet à leur valeur d&apos;origine.</JamHelp>

        {/* the scope: an old phosphor tube, curved glass, scan lines, a grid etched on the face, a trace that glows */}
        <div>
          <HwCrt height={96} graticule>
            {c ? (
              <svg viewBox={`0 0 ${W} ${H}`} className="block h-[96px] w-full" role="img" aria-label="Niveau du morceau, gain appliqué, pics soudains" preserveAspectRatio="none">
                <g>
                  <polyline points={pts(c.rms.map((v) => 20 * Math.log10(Math.max(v, 1e-5))), (db) => String(H - Math.max(0, Math.min(1, (db + 70) / 70)) * (H - 6) - 3))} fill="none" stroke="var(--sk-led)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                </g>
                <g>
                  <polyline points={pts(c.gains.map((g) => 20 * Math.log10(g)), (db) => String(H / 2 - db * 1.6))} fill="none" stroke="var(--sk-ink)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                  {c.peaks.map((p, i) => <line key={i} x1={(p.t / dur) * W} x2={(p.t / dur) * W} y1={0} y2={H} stroke="var(--sk-warn)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
                  <line x1={(deck.position() / Math.max(1, dur)) * W} x2={(deck.position() / Math.max(1, dur)) * W} y1={0} y2={H} stroke="oklch(0.98 0.03 150)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
                </g>
              </svg>
            ) : (
              <div className="flex h-[96px] items-center justify-center px-4 text-center font-mono text-[11px]">{m.status === "reading" ? "LECTURE DU MORCEAU..." : "LANCE UN MORCEAU : SON NIVEAU EST LU ICI"}</div>
            )}
          </HwCrt>
          <div role="status" className="mt-1.5 min-h-[16px] text-[11px]">{c ? `Calme ${c.score} % · ${c.peaks.length} pic${c.peaks.length > 1 ? "s" : ""} soudain${c.peaks.length > 1 ? "s" : ""}${c.peaks.length ? " : " + c.peaks.slice(0, 4).map((p) => `${mmss(p.t)} (+${Math.round(p.jumpDb)} dB)`).join(", ") : ""}` : "\u00a0"}</div>
        </div>

        {tab === "main" && (
          <div role="tabpanel" aria-label="Principal" className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Group title="Niveleur">
              <HwButton label="Préparé" on={s.leveler} onClick={() => set({ leveler: !s.leveler })} title="Le niveau du morceau est lu d'avance : le gain baisse avant un pic soudain et monte lentement après" />
              <Knob label="Baisse" skin="red" value={s.amount} def={0.5} fmt={(v) => `${Math.round(v * 18)} dB`} onChange={(v) => set({ amount: v })} />
            </Group>
            <Group title="Ton et espace">
              <Knob label="Aigus" skin="cream" value={s.comfort} def={0.4} fmt={(v) => `-${(v * 8).toFixed(1)} dB`} onChange={(v) => set({ comfort: v })} />
              <Knob label="Graves" skin="cream" value={s.depth} def={0.4} fmt={(v) => `+${(v * 4).toFixed(1)} dB`} onChange={(v) => set({ depth: v })} />
              <Knob label="Voile" skin="black" value={s.veil} def={0} fmt={(v) => (v > 0 ? `${Math.round(-72 + v * 12)} dB` : "off")} onChange={(v) => set({ veil: v })} />
              <Knob label="Halo" skin="black" value={s.halo} def={0} fmt={(v) => `${Math.round(v * 15)} %`} onChange={(v) => set({ halo: v })} />
            </Group>
          </div>
        )}

        {tab === "souffle" && (
          <div role="tabpanel" aria-label="Souffle" className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Group title="Respiration">
              <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full" aria-hidden="true" style={{ background: "var(--sk-well)", boxShadow: "inset 0 2px 6px oklch(0 0 0 / 0.85), 0 1px 0 oklch(1 0 0 / 0.1)" }}>
                <div ref={pace} className="h-[76px] w-[76px] rounded-full" style={{ background: "radial-gradient(circle, oklch(0.7 0.1 225), oklch(0.3 0.06 235) 70%, transparent)" }} />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="Rythme de respiration">
                  <HwButton label="Sans" on={s.breath === ""} onClick={() => set({ breath: "" })} />
                  {BREATHS.map((b) => <HwButton key={b.id} label={b.label} on={s.breath === b.id} onClick={() => set({ breath: b.id })} title={b.hint} />)}
                </div>
                <span className="text-[10px] text-soft">{m.breathNow() ? (m.breathNow()!.phase === "in" ? "Inspire" : "Expire") : "Choisis un rythme"}</span>
              </div>
              <Knob label="Couplage" skin="black" value={s.breathDepth} max={0.5} def={0.2} fmt={(v) => `±${v.toFixed(2)} dB`} onChange={(v) => set({ breathDepth: v })} />
            </Group>
            <Group title="Descente de sommeil">
              <Knob label="Durée" skin="chrome" value={Math.max(0, MINUTES.indexOf(s.minutes))} min={0} max={MINUTES.length - 1} detents={MINUTES.length} def={2} fmt={(v) => `${MINUTES[Math.round(v)] ?? s.minutes} min`} onChange={(v) => set({ minutes: MINUTES[Math.round(v)] })} />
              <div className="flex flex-col items-center gap-1.5">
                <HwLcd lines={[left === null ? "ARRÊT" : "DESCENTE", left === null ? `${s.minutes} MIN` : mmss(left)]} cols={8} label="Descente de sommeil" />
                {left === null ? <HwButton label="Commencer" onClick={() => { m.startDescent(); bump(); }} title="Commence la descente maintenant" /> : <HwButton label="Arrêter" on onClick={() => { m.stopDescent(); bump(); }} color="oklch(0.78 0.18 25)" />}
              </div>
            </Group>
          </div>
        )}

        <HwTabs label="Pages de Sérénité" tabs={[["main", "Principal"], ["souffle", "Souffle"]] as const} value={tab} onChange={setTab} />
      {veille && <Veille m={m} onClose={() => setVeille(false)} />}
    </HwFrame>
  );
}
