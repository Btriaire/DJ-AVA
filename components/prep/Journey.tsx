"use client";
import type { ReactNode } from "react";
import type { LibTrack, Playlist } from "@/lib/library";
import { Icon } from "./parts";

// The whole workflow in one strip: find tracks -> prepare stems -> build a set -> play it.
// Shared by Préparation and Playlist; each view only supplies the numbers and what a click does.

export interface JourneyStep {
  key: string;
  label: string;
  detail: string;
  state: "done" | "current" | "todo";
  title?: string;
  mark?: string; // instead of its number
  onClick?: () => void; // none: not open yet
}

export interface JourneyInput {
  tracks: LibTrack[];
  playlists: Playlist[];
  stemsReady: number;
  playing: boolean;
  onFind?: () => void;
  onStems?: () => void;
  onCreate?: () => void;
  onPlay?: () => void;
}

export function buildJourney(i: JourneyInput): JourneyStep[] {
  const n = i.tracks.length;
  const sets = i.playlists.filter((p) => p.trackIds.length >= 2).length;
  const done = [n >= 2, n > 0 && i.stemsReady === n, sets > 0, i.playing];
  const current = done.findIndex((d) => !d);
  const state = (k: number): JourneyStep["state"] => (done[k] ? "done" : k === current ? "current" : "todo");
  return [
    { key: "find", label: "Chercher", detail: n ? `${n} titre(s) en bibliothèque` : "ajoute des titres", state: state(0), onClick: i.onFind },
    { key: "stems", label: "Préparer", detail: n ? `stems prêts ${i.stemsReady}/${n}` : "stems des titres", state: state(1), onClick: i.onStems },
    { key: "set", label: "Créer un set", detail: sets ? `${sets} set(s) prêt(s)` : "enchaîner les titres", state: state(2), onClick: i.onCreate },
    { key: "play", label: "Jouer", detail: i.playing ? "en cours" : "sur les platines", state: state(3), onClick: i.onPlay },
  ];
}

export function Journey({ steps, label = "Parcours : de la recherche à la lecture", children }: { steps: JourneyStep[]; label?: string; children?: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-stretch gap-2">
      {steps.map((s, i) => (
        <button key={s.key} type="button" onClick={s.onClick} disabled={!s.onClick} title={s.title} aria-current={s.state === "current" ? "step" : undefined} className="hw-btn flex min-w-[140px] flex-1 items-center gap-2.5 px-2.5 py-1.5 text-left">
          <span aria-hidden className="hw-screen flex h-7 w-7 shrink-0 flex-col items-center justify-center gap-[3px]">
            <span className="hw-lamp" data-on={s.state !== "todo" || undefined} style={s.state === "done" ? { ["--led" as string]: "var(--sk-ok)" } : undefined} />
            <span className="text-[11px] leading-none">{s.state === "done" ? <Icon name="check" size={10} /> : s.mark ?? i + 1}</span>
          </span>
          <span className="min-w-0">
            <span className="block truncate">{s.label}</span>
            <span className="block truncate text-[11px] font-normal">{s.detail}</span>
          </span>
        </button>
      ))}
      {children}
    </nav>
  );
}
