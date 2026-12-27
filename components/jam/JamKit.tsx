"use client";
import { ReactNode, useEffect, useRef, useState } from "react";
import { ActivityLed } from "./ActivityLed";
import { onJamChange, type PadDef } from "@/lib/audio/jamModules";
import { keyLabel } from "./jamKeys";
import { HwKnob } from "../hw/HwKnob";

// the head of a module: its name (already on the plate when it is in the rack), what it does in a few words, then its own keys
export function JamHead({ title, tag, children }: { title: string; tag: ReactNode; children?: ReactNode }) {
  return <header className="flex flex-wrap items-center gap-2"><h3 className="hw-title2">{title}</h3><span className="text-[11px] text-soft first-letter:uppercase">{tag}</span>{children}</header>;
}

export function JamShell({
  title,
  tag,
  color,
  status,
  deckName,
  pref,
  onPref,
  lit,
  warning,
  onReset,
  stemsOff,
  stemsLoading,
  onEnableStems,
  children,
}: {
  stemsLoading?: boolean;
  warning?: string | null; // something asked for cannot work on this song
  onReset?: () => void;
  stemsOff?: boolean; // stems prepared but not playing: a button switches them on
  onEnableStems?: () => void;
  title: string;
  tag: string;
  color?: string;
  status: "ok" | "nostems" | "stopped";
  deckName: "A" | "B";
  pref: "auto" | "A" | "B";
  onPref: (p: "auto" | "A" | "B") => void;
  lit?: () => boolean; // flashes the activity LED on each note the module plays
  children: ReactNode;
}) {
  const statusText =
    status === "ok"
      ? `Deck ${deckName} · en jeu`
      : status === "stopped"
      ? `Deck ${deckName} · à l'arrêt`
      : "Active les stems du deck";

  return (
    <section
      className="hw-panel relative flex flex-col gap-3 overflow-hidden p-3"
      aria-label={title}
    >
      <JamHead title={title} tag={tag}>
        {lit && <ActivityLed lit={lit} color={color ?? "var(--sk-led)"} />}
        {onReset && (
          <button type="button" onClick={onReset} className="hw-btn ml-auto px-2" title="Remet le module à zéro : effets coupés, réglages par défaut">
            RAZ
          </button>
        )}
        <div className={`${onReset ? "" : "ml-auto "}flex items-center gap-1.5 px-1 text-[11px] font-bold`}>
          <i aria-hidden="true" className="hw-lamp" data-on={status === "stopped" ? undefined : true} style={{ ["--led" as string]: status === "ok" ? "var(--sk-ok)" : "var(--sk-warn)" }} />
          {statusText}
        </div>
        <div role="group" aria-label="Sur quel deck jouer" className="flex items-center gap-1">
          {([["auto","Auto"],["A","A"],["B","B"]] as const).map(([v, text]) => (
            <button
              key={v}
              type="button"
              onClick={() => onPref(v)}
              aria-pressed={pref === v}
              className={`hw-btn px-2 ${pref === v ? "hw-btn-on" : ""}`}
            >
              {text}
            </button>
          ))}
        </div>
      </JamHead>
      {status === "nostems" && (
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-warn">
          {stemsLoading ? (
            <>Chargement des stems du morceau…</>
          ) : stemsOff && onEnableStems ? (
            <>
              Les stems de ce morceau sont prêts mais coupés.
              <button type="button" onClick={onEnableStems} className="hw-go px-3">Activer les stems</button>
            </>
          ) : (
            <>Stems non préparés : prépare ce morceau dans Préparation.</>
          )}
        </div>
      )}
      {warning && status !== "nostems" && <div className="text-[12px] text-warn">{warning}</div>}
      {children}
    </section>
  );
}

export function JamPad({
  label,
  sub,
  color,
  mode,
  active,
  onChange,
  hint,
}: {
  hint?: string; // the computer key that plays this pad
  label: string;
  sub?: string;
  color?: string;
  mode: "hold" | "toggle";
  active: boolean;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (mode !== "hold") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(true);
  };

  const handlePointerUp = () => {
    if (mode === "hold" && active) onChange(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mode === "hold" && (e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      onChange(true);
    }
  };

  const handleKeyUp = () => {
    if (mode === "hold" && active) onChange(false);
  };

  return (
    <button
      ref={ref}
      className={`hw-pad h-14 w-full px-1 text-[11px] font-bold leading-tight ${active ? "hw-pad-loaded" : ""}`}
      style={color ? { ["--rgb" as string]: color } : undefined}
      aria-pressed={active}
      title={mode === "hold" ? "Maintenir" : "Activer / couper"}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      onClick={mode === "toggle" ? () => onChange(!active) : undefined}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
    >
      {hint && <span className="absolute left-1.5 top-[5px] text-[10px] font-normal leading-none text-soft">{hint}</span>}
      <div className={`flex flex-col items-center justify-center ${hint ? "pt-2.5" : ""}`}>
        {label}
        {sub && (
          <span className="text-[10px] text-soft">{sub}</span>
        )}
      </div>
    </button>
  );
}

export { HwSeg as JamSeg } from "../hw/HwSeg";

export function useJamRefresh(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), 1000); // deck status; every change of a module also refreshes at once
    const off = onJamChange(() => setN((x) => x + 1)); // a pad pressed on the keyboard lights up at once
    return () => { clearInterval(id); off(); };
  }, []);
  return n;
}

// the pads of a module, from its own definitions (the same ones the computer keyboard plays)
export function JamPads({ m, list, color, className, keys }: { m: { press: (id: string, on: boolean, list?: PadDef[]) => void; padActive: (p: PadDef) => boolean }; list: PadDef[]; color?: string; className: string; keys?: string[] }) {
  return (
    <div className={className}>
      {list.map((p, i) => (
        <JamPad key={p.id} label={p.label} sub={p.sub} color={color} mode={p.mode} active={m.padActive(p)} hint={keys?.[i] ? keyLabel(keys[i]) : undefined} onChange={(on) => m.press(p.id, on, list)} />
      ))}
    </div>
  );
}

// REMPLACER: the module takes its stem over (the original fades out over one bar), the same key in every module
export function JamSwap({ m, what, onChange }: { m: { swapped: boolean; toggleSwap: () => void; softAmount: number; setSoftAmount: (v: number) => void }; what: string; onChange: () => void }) {
  return (
    <>
      <button
        type="button"
        className={`hw-btn px-3 ${m.swapped ? "hw-btn-on" : ""}`}
        aria-pressed={m.swapped}
        onClick={() => { m.toggleSwap(); onChange(); }}
        title={`Le module rejoue ${what} du morceau et l'original s'efface en une mesure (appuie encore pour le rendre)`}
      >
        Remplacer
      </button>
      <div className="flex items-center gap-2" title="Niveau de douceur : 0 = son brut (rien dans le circuit), 50 % = l'ancienne Douce (filtre, compresseur lent, même salle, original gardé dessous avec Remplacer), au-delà le son se ferme davantage">
        <HwKnob label="Douceur" skin="black" size={44} ticks={11} value={m.softAmount} min={0} max={1} defaultValue={0} format={(v) => (v < 0.02 ? "brut" : `${Math.round(v * 100)} %`)} onChange={(v) => { m.setSoftAmount(v); onChange(); }} />
      </div>
    </>
  );
}
