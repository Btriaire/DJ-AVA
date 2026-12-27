"use client";
// Compact Radio-AVA command header: immediate station status and 1-click launch / playback without vertical bloat.
import type { ReactNode } from "react";
import { Icon } from "../prep/parts";

export interface RadioHeroProps {
  name: string;
  artists: number;
  summary: string;
  busy: boolean;
  progress: string;
  ratio: number;
  shows: number;
  facts: string;
  prepDone: boolean;
  canSend: boolean;
  setupVisible: boolean;
  hideIdleLaunch?: boolean;
  cover: ReactNode;
  onLaunch: (fresh: boolean) => void;
  onCancel: () => void;
  onEdit: () => void;
  onPlayFirst: () => void;
  onSeeShows: () => void;
  onPrepareAll: () => void;
}

export function RadioHero(p: RadioHeroProps) {
  return (
    <header className="ra-topbar hw-panel" aria-label="Radio-AVA">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {p.cover ? (
          <div className="shrink-0 overflow-hidden rounded-xl shadow-md">{p.cover}</div>
        ) : (
          <div className="flex h-[116px] w-[116px] shrink-0 items-center justify-center rounded-xl bg-well text-led">
            <Icon name="disc" size={52} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hw-cap">Radio-AVA</span>
            <h1 className="truncate text-base font-black text-white sm:text-lg" title={p.name}>
              {p.name}
            </h1>
          </div>
          <p className="truncate text-xs text-neutral-400">
            {p.busy
              ? p.progress
              : p.shows
                ? p.facts
                : p.artists
                  ? p.summary
                  : "Décris une ambiance dans le Copilote ci-dessous ou passe en Mode expert pour choisir tes artistes."}
          </p>
          {p.busy && (
            <div
              className="mt-1.5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-black/50"
              role="progressbar"
              aria-label="Avancement"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(p.ratio * 100)}
            >
              <div className="h-full rounded-full bg-led transition-[width] duration-300" style={{ width: `${Math.max(4, p.ratio * 100)}%` }} />
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {p.busy ? (
          <button type="button" className="hw-btn px-3 text-xs" onClick={p.onCancel}>
            Arrêter
          </button>
        ) : p.shows ? (
          <>
            <button
              type="button"
              className="hw-go inline-flex items-center gap-1.5 px-3.5 text-xs font-bold"
              onClick={p.onPlayFirst}
              disabled={!p.canSend}
              title="Lancer la première émission en relais A↔B"
            >
              <Icon name="play" size={14} />
              <span>{p.prepDone ? "Jouer (prêt)" : "Jouer l'émission"}</span>
            </button>
            {!p.prepDone && (
              <button
                type="button"
                className="hw-btn inline-flex items-center gap-1 px-2.5 text-xs"
                onClick={p.onPrepareAll}
                title="Télécharge les titres, fabrique les annonces, prépare les stems"
              >
                <Icon name="bolt" size={13} />
                <span>Tout préparer</span>
              </button>
            )}
            <button
              type="button"
              className="hw-btn inline-flex items-center gap-1 px-2.5 text-xs"
              onClick={() => p.onLaunch(false)}
              title="Recompose avec les titres déjà connus"
            >
              <Icon name="refresh" size={13} />
              <span>Relancer</span>
            </button>
            <button
              type="button"
              className="hw-btn px-2.5 text-xs"
              onClick={() => p.onLaunch(true)}
              title="Cherche des titres que tu n'as pas encore"
            >
              Nouveaux titres
            </button>
            {!p.setupVisible && (
              <button type="button" className="hw-btn px-2.5 text-xs" onClick={p.onEdit}>
                Configurer
              </button>
            )}
          </>
        ) : p.hideIdleLaunch ? null : (
          <button
            type="button"
            className="hw-go inline-flex items-center gap-1.5 px-4 text-xs font-bold"
            onClick={() => p.onLaunch(false)}
            disabled={!p.artists}
            title={p.artists ? "Lancer la composition de la radio (⌘↵)" : "Ajoute au moins un artiste ou utilise le Copilote"}
          >
            <Icon name="play" size={14} />
            <span>Lancer la radio</span>
          </button>
        )}
      </div>
    </header>
  );
}
