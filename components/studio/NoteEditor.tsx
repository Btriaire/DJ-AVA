"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import NoteGrid from "./NoteGrid";
import { Menu } from "./Menu";
import type { Clip, Note } from "@/lib/studioClips";
import * as N from "@/lib/studioNotes";

type Tool = "draw" | "erase" | "pick";
type Scale = { root: number; steps: readonly number[]; label: string };
type Drum = { midi: number; name: string };
type Row = {
  midi: number;
  name: string;
  label: string;
  black: boolean;
  home: boolean;
  out: boolean;
};

const PITCH_NAMES = [
  "Do",
  "Do#",
  "Re",
  "Re#",
  "Mi",
  "Fa",
  "Fa#",
  "Sol",
  "Sol#",
  "La",
  "La#",
  "Si",
] as const;

const BLACK = new Set<number>([1, 3, 6, 8, 10]);

const STEP_OPTIONS = [
  { value: 0, label: "Libre" },
  { value: 1, label: "1/4" },
  { value: 0.5, label: "1/8" },
  { value: 0.25, label: "1/16" },
  { value: 0.125, label: "1/32" },
  { value: 1 / 3, label: "1/8 T" },
  { value: 1 / 6, label: "1/16 T" },
] as const;

function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

function pitchName(midi: number): string {
  const pc = mod12(midi);
  const octave = Math.floor(midi / 12) - 2;
  return `${PITCH_NAMES[pc]}${octave}`;
}

function inScaleMidi(midi: number, scale: Scale | null): boolean {
  if (!scale) return true;
  return scale.steps.includes(mod12(midi - scale.root));
}

const NONE: Note[] = [];

export type NoteEditorProps = {
  clip: Clip;
  name: string;
  sound: string;
  hue: number;
  drums?: Drum[];
  scale: Scale | null;
  ghosts: { hue: number; notes: Note[] }[];
  beatsPerBar: number;
  playhead: () => number | null;
  onNotes: (l: Note[]) => void;
  onClip: (p: Partial<Clip>) => void;
  onHear: (midi: number, vel: number, on: boolean) => void;
  onInstrument: () => void;
  onClose: () => void;
  extra?: ReactNode;
};

export default function NoteEditor({
  clip,
  name,
  sound,
  hue,
  drums,
  scale,
  ghosts,
  beatsPerBar,
  playhead,
  onNotes,
  onClip,
  onHear,
  onInstrument,
  onClose,
  extra,
}: NoteEditorProps) {
  const notes = clip.notes ?? NONE;

  const [tool, setTool] = useState<Tool>("draw");
  const [step, setStep] = useState<number>(0.25);
  const [zoom, setZoom] = useState<number>(() => Math.round(Math.min(120, Math.max(28, (innerWidth - 420) / Math.max(4, clip.len))))) /* the whole block in view */;
  const [swing, setSwing] = useState<number>(0);
  const [force, setForce] = useState<number>(1);
  const [fold, setFold] = useState<boolean>(false);
  const [showGhosts, setShowGhosts] = useState<boolean>(true);
  const [picked, setPicked] = useState<Set<number>>(() => new Set<number>());

  const rows = useMemo<Row[]>(() => {
    const used = new Set<number>(notes.map((n) => n.midi));
    let base: Row[];

    if (drums) {
      base = drums.map((d) => ({
        midi: d.midi,
        name: d.name,
        label: d.name,
        black: false,
        home: false,
        out: false,
      }));
    } else {
      const homePc = scale ? mod12(scale.root) : 0;
      base = [];
      for (let midi = 108; midi >= 21; midi -= 1) {
        const pc = mod12(midi);
        const label = pitchName(midi);
        base.push({
          midi,
          name: label,
          label,
          black: BLACK.has(pc),
          home: pc === homePc,
          out: scale ? !inScaleMidi(midi, scale) : false,
        });
      }
    }

    if (!fold) return base;

    const filtered = base.filter((r) => used.has(r.midi));
    return filtered.length > 0 ? filtered : base;
  }, [notes, drums, scale, fold]);

  const selected: ReadonlySet<number> = picked.size > 0 ? picked : new Set(notes.map((_, i) => i));

  const apply = (next: typeof notes) => {
    if (next.length !== notes.length) setPicked(new Set<number>());
    onNotes(next);
  };

  const run = (fn: (l: typeof notes, p: ReadonlySet<number>) => typeof notes) => {
    apply(fn(notes, selected));
  };

  const selectedNotes = [...selected].reduce<typeof notes>((acc, i) => {
    const n = notes[i];
    if (n) acc.push(n);
    return acc;
  }, []);

  const midis = selectedNotes.map((n) => n.midi);
  const chord = !drums && midis.length > 0 ? N.chordName(midis) : "";
  const avgVel =
    selectedNotes.length > 0
      ? selectedNotes.reduce((s, n) => s + n.vel, 0) / selectedNotes.length
      : 0.8;

  const hasScale = (m: number) => (scale ? inScaleMidi(m, scale) : true);

  const buildChord = (m: number): number[] => {
    if (!scale) return [m, m + 4, m + 7];
    const steps = Array.isArray(scale.steps) ? (scale.steps as unknown as number[]) : [];
    if (steps.length < 3) return [m, m + 4, m + 7];

    const rootPc = mod12(m - scale.root);
    let idx = steps.findIndex((s) => mod12(s) === rootPc);
    if (idx < 0) {
      let best = 0;
      let bestDist = 99;
      steps.forEach((s, i) => {
        const d = Math.min(mod12(s - rootPc), mod12(rootPc - s));
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      idx = best;
    }

    const n = steps.length;
    const interval = (deg: number): number => {
      const target = idx + deg;
      const oct = Math.floor(target / n);
      const i = ((target % n) + n) % n;
      return oct * 12 + steps[i] - steps[idx];
    };

    return [m, m + interval(2), m + interval(4)];
  };

  const bpb = beatsPerBar > 0 ? beatsPerBar : 1;
  const currentBars = Math.max(1, Math.round(clip.turn / bpb));

  const eraseSelected = () => {
    if (notes.length === 0) return;
    apply(notes.filter((_, i) => !selected.has(i)));
  };

  return (
    <section className="ne">
      <div className="ne-bar">
        <button
          type="button"
          className="ne-who"
          onClick={onInstrument}
          title="Instrument"
        >
          <strong>{name}</strong>
          <small>{sound}</small>
        </button>

        <div className="ne-tools">
          <button
            type="button"
            className="ne-tool"
            aria-label="Dessiner"
            aria-pressed={tool === "draw"}
            title="Dessiner"
            onClick={() => setTool("draw")}
          >
            <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 13l1.5-3.5L11 3l2 2-6.5 6.5L3 13z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="ne-tool"
            aria-label="Effacer"
            aria-pressed={tool === "erase"}
            title="Effacer"
            onClick={() => setTool("erase")}
          >
            <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 11l5-5 4 4-5 5H5l-2-2z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="ne-tool"
            aria-label="Choisir"
            aria-pressed={tool === "pick"}
            title="Choisir"
            onClick={() => setTool("pick")}
          >
            <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M4 2l8 6-3 1 2 4-2 1-2-4-3 2z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <select
          value={step}
          onChange={(e) => setStep(Number(e.target.value))}
          aria-label="Grille"
        >
          {STEP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            if (step > 0) run((l, p) => N.quantize(l, p, step, force, swing));
          }}
          disabled={step === 0}
        >
          Caler
        </button>

        <Menu label="Rythme" title="Rythme">
          <button
            type="button"
            onClick={() => {
              if (step > 0) run((l, p) => N.lengths(l, p, step));
            }}
          >
            Caler les longueurs
          </button>
          <button
            type="button"
            onClick={() => {
              if (step > 0) run((l, p) => N.legato(l, p, step));
            }}
          >
            Lier
          </button>
          <button type="button" onClick={() => run((l, p) => N.staccato(l, p, 0.5))}>
            Détacher
          </button>
          <button type="button" onClick={() => run((l, p) => N.faster(l, p, 2))}>
            Deux fois plus vite
          </button>
          <button type="button" onClick={() => run((l, p) => N.faster(l, p, 0.5))}>
            Deux fois plus lent
          </button>
          <button type="button" onClick={() => run((l, p) => N.backwards(l, p, clip.turn))}>
            À l&apos;envers
          </button>
          <button
            type="button"
            onClick={() =>
              run((l, p) =>
                N.humanize(l, p, step * force * 0.1, force * 0.1, Math.random)
              )
            }
          >
            Humaniser
          </button>
          <label>
            <span>Force</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={force}
              onChange={(e) => setForce(Number(e.target.value))}
            />
          </label>
          <label>
            <span>Swing</span>
            <input
              type="range"
              min={0}
              max={0.6}
              step={0.01}
              value={swing}
              onChange={(e) => setSwing(Number(e.target.value))}
            />
          </label>
        </Menu>

        {!drums && (
          <Menu label="Hauteurs" title="Hauteurs">
            <button type="button" onClick={() => run((l, p) => N.transpose(l, p, 1))}>
              Monter d&apos;un demi-ton
            </button>
            <button type="button" onClick={() => run((l, p) => N.transpose(l, p, -1))}>
              Descendre d&apos;un demi-ton
            </button>
            <button type="button" onClick={() => run((l, p) => N.transpose(l, p, 12))}>
              Monter d&apos;une octave
            </button>
            <button type="button" onClick={() => run((l, p) => N.transpose(l, p, -12))}>
              Descendre d&apos;une octave
            </button>
            {scale && (
              <button
                type="button"
                onClick={() => run((l, p) => N.scaleFit(l, p, hasScale))}
              >
                Mettre dans la gamme
              </button>
            )}
            <button type="button" onClick={() => run((l, p) => N.mirror(l, p))}>
              Miroir
            </button>
            <button type="button" onClick={() => run((l, p) => N.double(l, p, 12))}>
              Doubler à l&apos;octave
            </button>
            <button type="button" onClick={() => run((l, p) => N.chords(l, p, buildChord))}>
              Accords de la gamme
            </button>
            <button
              type="button"
              onClick={() => {
                if (step > 0) run((l, p) => N.strum(l, p, step));
              }}
            >
              Égrener
            </button>
            <button
              type="button"
              onClick={() => {
                if (step > 0) run((l, p) => N.arpeggio(l, p, step, "up", Math.random));
              }}
            >
              Arpège montant
            </button>
            <button
              type="button"
              onClick={() => {
                if (step > 0) run((l, p) => N.arpeggio(l, p, step, "down", Math.random));
              }}
            >
              Arpège descendant
            </button>
            <button
              type="button"
              onClick={() => {
                if (step > 0) run((l, p) => N.arpeggio(l, p, step, "updown", Math.random));
              }}
            >
              Arpège aller-retour
            </button>
            <button
              type="button"
              onClick={() => {
                if (step > 0) run((l, p) => N.arpeggio(l, p, step, "rand", Math.random));
              }}
            >
              Arpège au hasard
            </button>
          </Menu>
        )}

        <Menu label="Force" title="Force">
          <label>
            <span>Niveau moyen</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={avgVel}
              onChange={(e) => run((l, p) => N.level(l, p, Number(e.target.value)))}
            />
          </label>
          <button type="button" onClick={() => run((l, p) => N.ramp(l, p, 0.2, 1))}>
            Crescendo
          </button>
          <button type="button" onClick={() => run((l, p) => N.ramp(l, p, 1, 0.2))}>
            Décrescendo
          </button>
          <button type="button" onClick={() => run((l, p) => N.loud(l, p, 0.1))}>
            +10 %
          </button>
          <button type="button" onClick={() => run((l, p) => N.loud(l, p, -0.1))}>
            -10 %
          </button>
        </Menu>

        <Menu label="Notes" title="Notes">
          <button
            type="button"
            onClick={() => setPicked(new Set(notes.map((_, i) => i)))}
          >
            Tout choisir
          </button>
          <button type="button" onClick={() => run((l, p) => N.repeat(l, p, 2))}>
            Répéter
          </button>
          <button
            type="button"
            onClick={() =>
              run((l, p) =>
                N.split(l, p, Math.max(0, Math.min(clip.turn, playhead() ?? clip.turn / 2)))
              )
            }
          >
            Couper en deux
          </button>
          <button type="button" onClick={() => run((l, p) => N.glue(l, p))}>
            Coller les notes
          </button>
          <button type="button" onClick={eraseSelected}>
            Effacer
          </button>
        </Menu>

        <select
          value={String(currentBars)}
          onChange={(e) => {
            const n = Number(e.target.value);
            const turn = n * bpb;
            onClip({ turn, len: Math.max(clip.len, turn) });
          }}
          aria-label="Longueur"
        >
          {[1, 2, 4, 8, 16].map((n) => (
            <option key={n} value={n}>
              {n} mesure{n > 1 ? "s" : ""}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-pressed={fold}
          onClick={() => setFold(!fold)}
        >
          Lignes utiles
        </button>
        <button
          type="button"
          aria-pressed={showGhosts}
          onClick={() => setShowGhosts(!showGhosts)}
        >
          Autres pistes
        </button>

        <label>
          <span>Zoom</span>
          <input
            type="range"
            min={20}
            max={220}
            step={1}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>

        <div className="ne-state">
          <span>
            {picked.size > 0
              ? `${picked.size} choisie${picked.size > 1 ? "s" : ""}`
              : `${notes.length} note${notes.length > 1 ? "s" : ""}`}
          </span>
          {chord && <span>{chord}</span>}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'editeur"
          title="Fermer l'editeur"
        >
          <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M4 4l8 8M12 4L4 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {extra}

      <div className="ne-grid">
        <NoteGrid
          notes={notes}
          ghosts={showGhosts ? ghosts ?? [] : []}
          size={clip.turn}
          rows={rows}
          drums={!!drums}
          step={step}
          zoom={zoom}
          hue={hue}
          tool={tool}
          picked={picked}
          onPicked={setPicked}
          onNotes={onNotes}
          onHear={onHear}
          onSize={(b) => onClip({ turn: b, len: Math.max(clip.len, b) })}
          playhead={playhead}
        />
      </div>
    </section>
  );
}
