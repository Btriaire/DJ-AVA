"use client";
import { Glyph } from "../Icons";
import { useEffect, useRef, useState } from "react";
import { HwKnob as Knob } from "../hw/HwKnob";
import type { SampleKeys } from "@/lib/atelier/players";
import { midiName } from "@/lib/audio/theory";
import { useHeldKeys } from "../heldKeys";

const KEYMAP = "awsedftgyhujkolp;'";
const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11];

export function MiniKeys({
  keys,
  color,
  active,
  current,
}: {
  keys: SampleKeys;
  color: string;
  active: boolean;
  current?: { name: string; load: () => void } | null;
}) {
  const [octs] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 2 : 4));
  const keyWidth = 100 / (octs * 7 + 1);
  const [base, setBase] = useState(() => (octs === 2 ? 48 : 36));
  const [transpose, setTranspose] = useState(0);
  const [kbOct, setKbOct] = useState(1);
  const [vel, setVel] = useState(0.8);
  const [volume, setVolume] = useState(0.9);
  const [open, setOpen] = useState(false);
  const [folded, setFolded] = useState(() => typeof window !== "undefined" && (window.innerWidth < 640 || window.innerHeight < 760));
  const [down, setDown] = useState(new Set<number>());
  const [last, setLast] = useState<{ midi: number; vel: number } | null>(null);
  const [, setTick] = useState(0);

  const pointers = useRef(new Map<number, { shown: number; played: number; vel: number }>());

  const kbBase = base + 12 * kbOct;

  useEffect(() => {
    const unsubscribe = keys.onLoad(() => {
      setFolded(false);
    });
    return () => unsubscribe();
  }, [keys]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!keys.loaded) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-midi]") as HTMLElement | null;
    if (!target) return;

    const shown = Number(target.dataset.midi);
    const rect = target.getBoundingClientRect();
    const vel = 0.3 + 0.7 * Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
    const played = shown + transpose;

    keys.noteOn(played, vel);
    pointers.current.set(e.pointerId, { shown, played, vel });
    setDown((d) => { const n = new Set(d); n.add(shown); return n; });
    setLast({ midi: played, vel });
    try {
      target.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-midi]") as HTMLElement | null;
    if (!target) return;

    const shown = Number(target.dataset.midi);
    const old = pointers.current.get(e.pointerId);
    if (!old || old.shown === shown) return;

    keys.noteOff(old.played);
    keys.noteOn(shown + transpose, old.vel);
    pointers.current.set(e.pointerId, { shown, played: shown + transpose, vel: old.vel });
    setDown((d) => { const n = new Set(d); n.delete(old.shown); n.add(shown); return n; });
    setLast({ midi: shown + transpose, vel: old.vel });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const { shown, played } = pointers.current.get(e.pointerId)!;
    keys.noteOff(played);
    pointers.current.delete(e.pointerId);
    setDown((d) => { const n = new Set(d); n.delete(shown); return n; });
  };

  useHeldKeys(active, (e) => {
    const key = e.key.toLowerCase();
    if (key === "z") { setKbOct((o) => Math.max(0, o - 1)); return true; }
    if (key === "x") { setKbOct((o) => Math.min(octs - 1, o + 1)); return true; }
    if (key === "c") { setVel((v) => Math.max(0.1, v - 0.1)); return true; }
    if (key === "v") { setVel((v) => Math.min(1, v + 0.1)); return true; }
    const index = KEYMAP.indexOf(key), shown = kbBase + index, played = shown + transpose;
    if (index === -1 || e.repeat || shown < base || shown > base + octs * 12) return;
    keys.noteOn(played, vel);
    setDown((d) => new Set(d).add(shown));
    setLast({ midi: played, vel });
    return () => {
      keys.noteOff(played);
      setDown((d) => { const n = new Set(d); n.delete(shown); return n; });
    };
  });
  useEffect(() => { const held = pointers.current; return () => { keys.allOff(); held.clear(); }; }, [active, keys]);

  const renderKeys = () => {
    const whiteKeys: React.ReactElement[] = [];
    const blackKeys: React.ReactElement[] = [];
    let whiteCount = 0;

    for (let i = 0; i <= octs * 12; i++) {
      const shown = base + i;
      const semi = i % 12;
      const isWhite = WHITE_KEYS.includes(semi);
      const isDown = down.has(shown);
      const zones = keys.zoneList();
      const isRoot = zones.length > 0 ? zones.some((z) => z.root === shown + transpose) : shown + transpose === keys.root;

      if (isWhite) {
        whiteKeys.push(
          <div
            key={shown}
            data-midi={shown}
            className={`hw-key-w ${isDown ? "is-down" : ""}`}
            style={{
              ["--led" as string]: color,
              left: `${whiteCount * keyWidth}%`,
              width: `${keyWidth}%` }}
          >
            {isRoot && (
              <div
                className="absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }}
              />
            )}
            {semi === 0 && (
              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[11px] font-bold text-[oklch(0.2_0_0)]">
                {midiName(shown + transpose)}
              </div>
            )}
            {shown >= kbBase && shown < kbBase + 18 && (
              <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[11px] font-bold text-[oklch(0.2_0_0)]">
                {KEYMAP[shown - kbBase].toUpperCase()}
              </div>
            )}
          </div>
        );
        whiteCount++;
      } else {
        blackKeys.push(
          <div
            key={shown}
            data-midi={shown}
            className={`hw-key-b ${isDown ? "is-down" : ""}`}
            style={{
              ["--led" as string]: color,
              left: `${whiteCount * keyWidth - (keyWidth * 0.62) / 2}%`,
              width: `${keyWidth * 0.62}%` }}
          >
            {shown >= kbBase && shown < kbBase + 18 && (
              <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[11px] font-bold text-white">
                {KEYMAP[shown - kbBase].toUpperCase()}
              </div>
            )}
          </div>
        );
      }
    }

    return [...whiteKeys, ...blackKeys];
  };

  const filterFreq = 80 * Math.pow(20000 / 80, keys.cutoff);
  const filterDisplay = filterFreq >= 1000 ? `${(filterFreq / 1000).toFixed(1)}k` : `${Math.round(filterFreq)}`;

  const handleConfigure = (params: Partial<{
    root: number;
    attack: number;
    decay: number;
    sustain: number;
    release: number;
    loop: boolean;
    reverse: boolean;
    start: number;
    glide: number;
    mono: boolean;
    cutoff: number;
    reso: number;
  }>) => {
    keys.configure(params);
    setTick((n) => n + 1);
  };

  return (
    <div className="hw-panel flex flex-col gap-1.5">
      {keys.zoneList().length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          {keys.zoneList().map((z, idx) => (
            <span key={z.name} className="hw-well flex items-center gap-1 px-2 py-0.5 text-[10px]" style={{ borderLeft: `2px solid ${["#22d3ee", "#34d399", "var(--sk-led)", "#a78bfa", "#ef4444", "#f97316"][idx % 6]}` }}>
              <span className="font-bold text-neutral-200">{z.name}</span>
              <span className="text-neutral-400">{midiName(z.lo)}–{midiName(z.hi)}</span>
              <span className="text-neutral-500" title="Touche qui joue ce stem à sa hauteur d'origine">· origine {midiName(z.root)}</span>
              <button data-danger className="hw-flat" title="Retirer cette zone" onClick={() => { keys.removeZone(z.name); setTick((n) => n + 1); }}>×</button>
            </span>
          ))}
          <button className="hw-btn px-2" onClick={() => { keys.clearZones(); setTick((n) => n + 1); }}>Effacer les zones</button>
        </div>
      )}
      <div className="rounded-lg flex flex-wrap items-center gap-1.5 p-1.5">
        <div className="hw-cap">Clavier</div>
        <div className="hw-screen px-2 py-1 font-mono text-[10px] min-w-[180px]">
          <div>{keys.zoneList().length > 0 ? keys.zoneList().map(z => `${z.name} ${midiName(z.lo)}–${midiName(z.hi)}`).join(" · ") : (keys.name || <span className="text-neutral-500">aucun son</span>)}</div>
          <div>Note {last?.midi ? midiName(last.midi) : "—"} · Vél {Math.round(vel * 100)} % · Transp {transpose >= 0 ? "+" : ""}{transpose}</div>
        </div>
        {current && (
          <button
            className="hw-btn px-2"
            title="Charger le son en cours dans le clavier"
            onClick={current.load}
          >
            ← {current.name.length > 24 ? `${current.name.slice(0, 21)}…` : current.name}
          </button>
        )}
        <button
          className="hw-btn px-2"
          onClick={() => setBase((b) => Math.max(24, b - 12))}
        >
          Oct −
        </button>
        <button
          className="hw-btn px-2"
          onClick={() => setBase((b) => Math.min(72, b + 12))}
        >
          Oct +
        </button>
        <button
          className="hw-btn px-2"
          onClick={() => setTranspose((t) => Math.max(-12, t - 1))}
        >
          Transp −
        </button>
        <button
          className="hw-btn px-2"
          onClick={() => setTranspose((t) => Math.min(12, t + 1))}
        >
          Transp +
        </button>
        <div className="text-[10px] text-neutral-400" title={keys.zoneList().length > 0 ? "Avec des zones, chaque zone joue son stem à la hauteur d'origine sur sa touche « origine » ; ce réglage les décale toutes ensemble" : undefined}>
          {keys.zoneList().length > 0 ? "Décalage zones" : "Note de base"}
        </div>
        <button
          className="hw-btn px-2"
          onClick={() => handleConfigure({ root: Math.max(24, keys.root - 1) })}
        >
          <Glyph k="left" />
        </button>
        <div className="text-[10px] text-neutral-400">
          {keys.zoneList().length > 0 ? `${keys.root - 60 > 0 ? "+" : ""}${keys.root - 60} dt` : midiName(keys.root)}
        </div>
        <button
          className="hw-btn px-2"
          onClick={() => handleConfigure({ root: Math.min(96, keys.root + 1) })}
        >
          <Glyph k="right" />
        </button>
        <button
          className={`hw-btn px-2 ${keys.mono ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          onClick={() => handleConfigure({ mono: !keys.mono })}
        >
          Mono
        </button>
        <button
          className={`hw-btn px-2 ${keys.hold ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          onClick={() => { keys.setHold(!keys.hold); setTick((n) => n + 1); }}
        >
          Hold
        </button>
        <button
          className={`hw-btn px-2 ${keys.loop ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          onClick={() => handleConfigure({ loop: !keys.loop })}
        >
          Boucle
        </button>
        <button
          className={`hw-btn px-2 ${keys.reverse ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          onClick={() => handleConfigure({ reverse: !keys.reverse })}
        >
          Inversé
        </button>
        <span className="mx-1 h-5 w-px bg-white/10" />
        <span className="hw-cap">Live</span>
        {([
          ["repeat", "Répète", "Tant que la touche est tenue, la note se relance au tempo (note repeat)"],
          ["arp", "Arp", "Les touches tenues sont jouées l'une après l'autre vers le haut, au tempo (arpégiateur) ; avec Hold, l'arpège continue tout seul"],
          ["octave", "+Oct", "Chaque note est doublée à l'octave au-dessus"],
          ["echo", "Écho", "Écho pointé au tempo sur tout le clavier"],
        ] as const).map(([k, label, title]) => (
          <button
            key={k}
            className={`hw-btn px-2 ${keys[k] ? "hw-btn-on" : ""}`}
            style={{ ["--led" as string]: color }}
            title={title}
            onClick={() => { keys.setLive({ [k]: !keys[k] }); setTick((n) => n + 1); }}
          >
            {label}
          </button>
        ))}
        <button
          className={`hw-btn px-2 ${keys.chord ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
          title="Une touche joue un accord : clique pour passer de majeur à mineur, quinte, sus4, puis arrêt"
          onClick={() => {
            const order = ["", "maj", "min", "5", "sus"] as const;
            keys.setLive({ chord: order[(order.indexOf(keys.chord) + 1) % order.length] });
            setTick((n) => n + 1);
          }}
        >
          {keys.chord === "" ? "Accord" : keys.chord === "maj" ? "Acc maj" : keys.chord === "min" ? "Acc min" : keys.chord === "5" ? "Acc 5te" : "Acc sus4"}
        </button>
        <button
          className="hw-btn px-2"
          style={{ ["--led" as string]: color }}
          title="Vitesse de Répète et Arp (valeur de note au tempo du son ouvert)"
          onClick={() => {
            const steps = [1 / 8, 1 / 16, 1 / 32];
            keys.setLive({ step: steps[(steps.indexOf(keys.step) + 1) % steps.length] });
            setTick((n) => n + 1);
          }}
        >
          {keys.step === 1 / 8 ? "1/8" : keys.step === 1 / 16 ? "1/16" : "1/32"}
        </button>
        <button
          aria-expanded={open}
          className={`hw-btn ml-auto px-2 ${open ? "hw-btn-on" : ""}`}
          title="Afficher / masquer les réglages"
          onClick={() => setOpen(!open)}
        >
          Options
        </button>
        <button
          className="hw-btn px-2"
          title={folded ? "Déplier le clavier" : "Replier le clavier"}
          onClick={() => setFolded(!folded)}
        >
          {folded ? "▴" : "▾"}
        </button>
      </div>

      {!keys.loaded && (
        <div className="text-[11px] text-neutral-500 p-1.5">
          Aucun son : touche Clavier sur un son, un stem ou un son de la banque.
        </div>
      )}

      {!folded && (
        <>
          {open && (
            <div className="hw-recess flex flex-wrap items-center gap-2 p-1.5">
              <Knob
                label="Vélocité"
                value={vel}
                min={0.1}
                max={1}
                defaultValue={0.8}
                onChange={(v) => setVel(v)}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 100)} %`}
              />
              <Knob
                label="Attaque"
                value={keys.attack}
                min={0}
                max={2}
                defaultValue={0.005}
                onChange={(v) => handleConfigure({ attack: v })}
                color={color}
                size={34}
                format={(v) => v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`}
              />
              <Knob
                label="Déclin"
                value={keys.decay}
                min={0.01}
                max={3}
                defaultValue={0.3}
                onChange={(v) => handleConfigure({ decay: v })}
                color={color}
                size={34}
                format={(v) => `${v.toFixed(2)} s`}
              />
              <Knob
                label="Maintien"
                value={keys.sustain}
                min={0}
                max={1}
                defaultValue={1}
                onChange={(v) => handleConfigure({ sustain: v })}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 100)} %`}
              />
              <Knob
                label="Relâche"
                value={keys.release}
                min={0.005}
                max={4}
                defaultValue={0.25}
                onChange={(v) => handleConfigure({ release: v })}
                color={color}
                size={34}
                format={(v) => v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`}
              />
              <Knob
                label="Filtre"
                value={keys.cutoff}
                min={0}
                max={1}
                defaultValue={1}
                onChange={(v) => handleConfigure({ cutoff: v })}
                color={color}
                size={34}
                format={() => filterDisplay}
              />
              <Knob
                label="Réso"
                value={keys.reso}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(v) => handleConfigure({ reso: v })}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 100)} %`}
              />
              <Knob
                label="Glide"
                value={keys.glide}
                min={0}
                max={1}
                defaultValue={0}
                onChange={(v) => handleConfigure({ glide: v })}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 1000)} ms`}
              />
              <Knob
                label="Début"
                value={keys.start}
                min={0}
                max={0.95}
                defaultValue={0}
                onChange={(v) => handleConfigure({ start: v })}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 100)} %`}
              />
              <Knob
                label="Volume"
                value={volume}
                min={0}
                max={1.5}
                defaultValue={0.9}
                onChange={(v) => { setVolume(v); keys.setVolume(v); }}
                color={color}
                size={34}
                format={(v) => `${Math.round(v * 100)} %`}
              />
              <div className="text-[10px] text-neutral-500">
                Clavier d&apos;ordinateur : A W S E D F T G Y H U J K O L P ; &apos; · Z / X octave · C / V vélocité · plus bas sur la touche = plus fort
              </div>
            </div>
          )}

          <div className="flex gap-1" style={{ maxWidth: (octs * 7 + 1) * 40 + 36 }}>
            <div className="hw-cheek w-[14px] shrink-0" />
            <div
              className="hw-keybed relative flex-1 select-none touch-none"
              style={{ height: 120 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onLostPointerCapture={handlePointerUp}
            >
              {renderKeys()}
            </div>
            <div className="hw-cheek w-[14px] shrink-0" />
          </div>
        </>
      )}
    </div>
  );
}
