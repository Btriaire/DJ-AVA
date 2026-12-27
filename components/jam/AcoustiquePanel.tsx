"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { PRESETS, sessionModule, type PresetName } from "@/lib/audio/session";
import { classiqueModule } from "@/lib/audio/classique";
import { chordHarmony, HARMONY_STYLES, type HarmonyColor } from "@/lib/audio/chordHarmony";
import { lyricChoir } from "@/lib/audio/lyricChoir";
import { HALLS, type HallName } from "@/lib/audio/concertHall";
import { ARCS, type ArcName } from "@/lib/audio/sessionArc";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwSeg } from "../hw/HwSeg";
import { HwFrame, HwTop, HwGroup as Group, HwDial as Dial, HwArrow as Arrow, HwCrt, HwTabs } from "../hw/HwFrame";
import { JamHelp } from "./JamHelp";

const LAMP = "var(--sk-led)";
const NOTES = ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
const DURATIONS = [10, 20, 30, 45, 60, 90];
const FADES = [30, 60, 120, 180];
const CHANGE_FADES = [5, 10, 20, 30, 45];
const pct = (v: number) => `${Math.round(v * 100)} %`;
const level = (v: number) => (v <= 0.001 ? "coupé" : pct(v));
const clock = (s: number | null) => { if (s === null) return "--:--"; const t = Math.ceil(s); if (t <= 0) return "TERMINÉ"; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
const cut = (t: string, n = 24) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const strs = <T extends number>(vals: readonly T[], f: (v: T) => string) => vals.map((v) => [String(v), f(v)] as const);

type Tab = "instrument" | "harmonie" | "choeur" | "seance";

// Acoustique: piano, guitar, handpan, zen, classical. Same instrument dress as Sérénité, with every option of the old panel:
// instrument presets, ambiences, key, hall, chord harmony, lyric choir, session timer and arc, movement crossfade, live dynamics.
export function AcoustiquePanel({ engine }: { engine: DJEngine }) {
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  const [tab, setTab] = useState<Tab>("instrument");
  const m = sessionModule(engine);
  const c = classiqueModule(engine);
  const h = chordHarmony(engine);
  const ch = lyricChoir(engine);
  // the dynamics meter, the timer, the fade and the chord line all move: one slow tick keeps them in step
  useEffect(() => { const id = setInterval(() => { c.sampleDynamics(); bump(); }, 250); return () => clearInterval(id); }, [c]);

  const names = Object.keys(PRESETS) as PresetName[];
  const pi = names.indexOf(m.preset as PresetName);
  const pick = (k: PresetName) => { m.applyPreset(k); c.setHall(PRESETS[k].hall); c.setAmount(PRESETS[k].space); bump(); };
  const go = (d: number) => pick(names[(((pi >= 0 ? pi : d > 0 ? -1 : 0) + d) % names.length + names.length) % names.length]);
  const lcd = [pi >= 0 ? `${String(pi + 1).padStart(2, "0")} ${PRESETS[names[pi]].label.toUpperCase()}` : "-- PERSO", cut(c.hall ? HALLS[c.hall].hint : "Sans salle")];

  const d = c.dynamics();
  const crest = d?.crestDb ?? 0;
  const chords = h.chordLine();
  const hStatus = h.loading() ?? h.warning();
  const lines = ch.lines();
  const cStatus = ch.loading() ?? ch.lyricsStatus();
  const arcs = Object.keys(ARCS) as ArcName[];
  const reset = () => { m.reset(); c.reset(); h.reset(); ch.reset(); bump(); };

  return (
    <HwFrame label="Acoustique">
      <HwTop title="Acoustique">
        <div className="flex items-center gap-1.5" role="group" aria-label="Instrument">
          <Arrow dir={-1} label="Instrument précédent" onClick={() => go(-1)} />
          <HwLcd lines={lcd} cols={24} label="Instrument" />
          <Arrow dir={1} label="Instrument suivant" onClick={() => go(1)} />
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <HwButton label="RAZ" onClick={reset} title="Remet les réglages d'origine" />
        </div>
      </HwTop>
      <JamHelp>Pour les musiques acoustiques, du piano au handpan et du zen au classique. Pas de grille ni de tempo : choisis un instrument avec les flèches pour régler d&apos;un coup ambiances, tonalité et salle, puis affine à la main. L&apos;harmonie joue l&apos;accord le plus fort de chaque mesure, le chœur chante les paroles des stems. Le minuteur termine la séance en fondu, l&apos;écran vert mesure la dynamique en direct, et un fondu long enchaîne deux platines. Les boutons rotatifs se tournent en glissant vers le haut ou le bas, à la molette ou aux flèches ; un double clic les remet à leur valeur d&apos;origine.</JamHelp>

      {/* the tube: the dynamics of the music, live */}
      <div>
        <HwCrt height={74}>
          {d ? (
            <div className="absolute inset-0 flex flex-col justify-center gap-1.5 px-4">
              <div className="flex items-baseline justify-between font-mono text-[11px] uppercase">
                <span>Dynamique</span><span className="text-[14px] font-bold tabular-nums">{crest.toFixed(0)} dB</span>
              </div>
              <div role="meter" aria-label="Dynamique en décibels" aria-valuemin={0} aria-valuemax={30} aria-valuenow={Math.round(crest)} className="h-3 w-full" style={{ background: "var(--sk-well)", boxShadow: "inset 0 0 4px oklch(0 0 0 / 0.9)" }}>
                <div className="h-full" style={{ width: `${Math.min(100, (crest / 30) * 100)}%`, background: "var(--sk-led)" }} />
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center px-4 text-center font-mono text-[11px]">LANCE UN MORCEAU POUR MESURER LA DYNAMIQUE</div>
          )}
        </HwCrt>
        <div role="status" className="mt-1.5 min-h-[16px] text-[11px]">
          {d ? `${crest < 8 ? "Son très compressé" : crest < 14 ? "Dynamique modérée" : "Large dynamique, adaptée au classique"} · crête ${d.peakDb.toFixed(1)} dB · moyen ${d.rmsDb.toFixed(1)} dB` : " "}
        </div>
      </div>

      {tab === "instrument" && (
        <div role="tabpanel" aria-label="Instrument" className="grid gap-2.5 sm:grid-cols-2">
          <Group title="Ambiances sous la lecture" note="La nappe et le bol suivent la tonalité.">
            <Dial label="Pluie" skin="cream" value={m.levels.rain} def={0} fmt={pct} onChange={(v) => { m.setLevel("rain", v); bump(); }} />
            <Dial label="Vent" skin="cream" value={m.levels.wind} def={0} fmt={pct} onChange={(v) => { m.setLevel("wind", v); bump(); }} />
            <Dial label="Nappe" skin="black" value={m.levels.drone} def={0} fmt={pct} onChange={(v) => { m.setLevel("drone", v); bump(); }} />
            <Dial label="Bol" skin="black" value={m.levels.bowl} def={0} fmt={pct} onChange={(v) => { m.setLevel("bowl", v); bump(); }} />
            <Dial label="Tonalité" skin="red" value={m.root % 12} min={0} max={11} detents={12} def={0} fmt={(v) => NOTES[Math.round(v) % 12]} onChange={(v) => { m.setRoot(36 + Math.round(v)); bump(); }} />
          </Group>
          <Group title="Salle" note={c.hall ? HALLS[c.hall].hint : "Sans réverbération ajoutée."}>
            <div className="basis-full">
              <HwSeg label="Salle de concert" value={c.hall ?? "none"} options={[["none", "Sans salle"], ...(Object.keys(HALLS) as HallName[]).map((k) => [k, HALLS[k].label] as const)]} onChange={(v) => { c.setHall(v === "none" ? null : (v as HallName)); bump(); }} />
            </div>
            <Dial label="Salle" skin="chrome" value={c.amount} def={0.4} fmt={pct} onChange={(v) => { c.setAmount(v); bump(); }} />
            <Dial label="Chaleur" skin="cream" value={c.warmth} def={0.4} fmt={pct} onChange={(v) => { c.setWarmth(v); bump(); }} />
          </Group>
        </div>
      )}

      {tab === "harmonie" && (
        <div role="tabpanel" aria-label="Harmonie" className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Group title="Harmonie" note="Si les accords tombent à côté, décale le début de mesure.">
            <div className="flex basis-full flex-col gap-2">
              <HwSeg label="Style d'harmonie" value={h.style ?? "off"} options={[["off", "Arrêt"], ...HARMONY_STYLES.map((s) => [s.id, s.label] as const)]} onChange={(v) => { h.setStyle(v === "off" ? null : (v as typeof HARMONY_STYLES[number]["id"])); bump(); }} />
              <HwSeg label="Couleur des accords" value={h.color} options={[["auto", "Auto"], ["triad", "Triade"], ["seventh", "7e"], ["ninth", "9e"]] as const} onChange={(v) => { h.setColor(v as HarmonyColor); bump(); }} />
              <HwSeg label="Début de mesure" value={String(h.shift)} options={strs([0, 1, 2, 3], (i) => `Temps ${i + 1}`)} onChange={(v) => { h.setShift(Number(v)); bump(); }} />
              <HwSeg label="Changements d'accord" value={String(h.changes)} options={[["1", "1 par mesure"], ["2", "2 par mesure"]] as const} onChange={(v) => { h.setChanges(Number(v) as 1 | 2); bump(); }} />
            </div>
            <Dial label="Volume" skin="red" value={h.level} max={1.5} def={0.8} fmt={pct} onChange={(v) => { h.setLevel(v); bump(); }} />
          </Group>
          <Group title="Accords" note={h.style !== null ? HARMONY_STYLES.find((s) => s.id === h.style)?.hint : "Choisis un style pour entendre l'harmonie."}>
            <div className="flex flex-col gap-1.5">
              <HwLcd lines={[cut(`ACCORD ${(chords[0] ?? "à la lecture").toUpperCase()}`, 22), cut(chords.length > 1 ? `SUIT ${chords.slice(1).join(" ")}` : "", 22)]} cols={22} label="Accords" />
              <div role="status" className="text-[10px] text-soft">{h.style !== null ? hStatus : ""}</div>
            </div>
          </Group>
        </div>
      )}

      {tab === "choeur" && (
        <div role="tabpanel" aria-label="Chœur" className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Group title="Chœur sur paroles" note="Le calage se fait seul sur la voix des stems ; ce bouton l'avance ou le retarde.">
            <div className="flex basis-full flex-col gap-2">
              <HwSeg label="Chœur" value={ch.on ? "on" : "off"} options={[["off", "Arrêt"], ["on", "Sur les paroles"]] as const} onChange={(v) => { ch.setOn(v === "on"); bump(); }} />
              <HwSeg label="Le chœur" value={ch.mode} options={[["suit", "Chante les phrases"], ["reponse", "Répond entre les phrases"]] as const} onChange={(v) => { ch.setMode(v as "suit" | "reponse"); bump(); }} />
            </div>
            <Dial label="Nappe" skin="black" value={ch.pad} max={1.5} def={0.7} fmt={level} onChange={(v) => { ch.setLevel("pad", v); bump(); }} />
            <Dial label="Cordes" skin="cream" value={ch.strings} max={1.5} def={0} fmt={level} onChange={(v) => { ch.setLevel("strings", v); bump(); }} />
            <Dial label="Chœur" skin="cream" value={ch.choir} max={1.5} def={0.9} fmt={level} onChange={(v) => { ch.setLevel("choir", v); bump(); }} />
            <Dial label="Calage" skin="red" value={ch.nudge} min={-3} max={3} def={0} fmt={(v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")} s`} onChange={(v) => { ch.setNudge(v); bump(); }} />
          </Group>
          <Group title="Paroles">
            <div className="flex flex-col gap-1.5">
              <HwLcd lines={[cut(ch.on && lines.now ? lines.now.toUpperCase() : "--", 24), cut(ch.on && lines.next ? `SUIT ${lines.next.toUpperCase()}` : "", 24)]} cols={24} label="Paroles" />
              <div role="status" className="text-[10px] text-soft">{ch.on ? cStatus : ""}</div>
            </div>
          </Group>
        </div>
      )}

      {tab === "seance" && (
        <div role="tabpanel" aria-label="Séance" className="grid gap-2.5 sm:grid-cols-2">
          <Group title="Séance" note={`${ARCS[m.arc].hint}. Appliqué aux ambiances pendant la séance ; à la fin la musique s'éteint en fondu, annuler rend le volume.`}>
            <div className="flex basis-full flex-col gap-2">
              <HwSeg label="Arc" value={m.arc} options={arcs.map((k) => [k, ARCS[k].label] as const)} onChange={(v) => { m.setArc(v as ArcName); bump(); }} />
              <HwSeg label="Durée" value={String(m.minutes)} options={strs(DURATIONS, (x) => `${x} min`)} onChange={(v) => { m.setMinutes(Number(v)); bump(); }} />
              <HwSeg label="Fondu final" value={String(m.fadeSec)} options={strs(FADES, (x) => (x < 60 ? `${x} s` : `${x / 60} min`))} onChange={(v) => { m.setFadeSec(Number(v)); bump(); }} />
            </div>
            <div className="flex items-center gap-3">
              <HwLcd lines={[m.timerRunning ? "SÉANCE" : "ARRÊT", m.timerRunning ? clock(m.remaining()) : `${String(m.minutes).padStart(2, "0")}:00`]} cols={8} label="Minuteur" />
              {m.timerRunning ? <HwButton label="Annuler" on onClick={() => { m.cancelTimer(); bump(); }} color="oklch(0.78 0.18 25)" /> : <HwButton label="Démarrer" onClick={() => { m.startTimer(); bump(); }} />}
            </div>
          </Group>
          <Group title="Enchaînement de mouvements" note="Fondu long entre les deux platines : la platine d'arrivée démarre au début, la précédente s'arrête à la fin.">
            <div className="basis-full">
              <HwSeg label="Fondu" value={String(c.fadeSec)} options={strs(CHANGE_FADES, (x) => `${x} s`)} onChange={(v) => { c.setFadeSec(Number(v)); bump(); }} />
            </div>
            <div className="flex w-full flex-col gap-2">
              {c.fadeRunning ? <HwButton label="Annuler" on onClick={() => { c.cancelFade(); bump(); }} color="oklch(0.78 0.18 25)" /> : <HwButton label={`Vers la platine ${c.fadeTarget()}`} onClick={() => { c.startFade(); bump(); }} />}
              {c.fadeRunning && (
                <div role="progressbar" aria-label="Progression du fondu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.fadeProgress() * 100)} className="h-2.5 w-full rounded" style={{ background: "var(--sk-well)", boxShadow: "inset 0 1px 3px oklch(0 0 0 / 0.8)" }}>
                  <div className="h-full rounded" style={{ width: `${c.fadeProgress() * 100}%`, background: LAMP }} />
                </div>
              )}
            </div>
          </Group>
        </div>
      )}

      <HwTabs label="Pages d'Acoustique" tabs={[["instrument", "Instrument"], ["harmonie", "Harmonie"], ["choeur", "Chœur"], ["seance", "Séance"]] as const} value={tab} onChange={setTab} />
    </HwFrame>
  );
}
