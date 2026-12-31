"use client";

import { Fragment, type CSSProperties } from "react";

export interface SceneGridProps {
  tracks: { id: string; name: string; hue: number; thumb?: string }[];
  sections: { id: string; label: string; len: number }[];
  filled: boolean[][];
  peaks: (track: string, section: number) => number[];
  now: Record<string, number | null>;
  next: Record<string, number | null | undefined>;
  playing: boolean;
  phase: number;
  rec: boolean;
  wait: number;
  onCell: (track: string, section: number) => void;
  onScene: (section: number) => void;
  onHush: () => void;
  onStop: () => void;
  onRec: () => void;
  onWait: (w: number) => void;
  onWrite: () => void;
  canWrite: boolean;
}

const WAITS: { w: number; label: string }[] = [
  { w: 0, label: "Tout de suite" },
  { w: 4, label: "1 mesure" },
  { w: 8, label: "2 mesures" },
  { w: 16, label: "4 mesures" },
];

const BARS = Array.from({ length: 24 }, (_, i) => i);

function hueStyle(hue: number): CSSProperties {
  return { "--h": hue } as CSSProperties;
}

function barsText(len: number): string {
  const bars = len / 4;
  const n = Number.isInteger(bars) ? String(bars) : bars.toFixed(1);
  return `${n} mes.`;
}

function Wave({ values }: { values: number[] }) {
  return (
    <svg className="sc-wave" viewBox="0 0 24 12" preserveAspectRatio="none" aria-hidden="true">
      {BARS.map((i) => {
        const v = Math.max(0, Math.min(1, values[i] ?? 0));
        const h = Math.max(0.8, v * 11);
        return (
          <rect
            key={i}
            x={i + 0.18}
            y={6 - h / 2}
            width={0.64}
            height={h}
            rx={0.25}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

export default function SceneGrid({
  tracks,
  sections,
  filled,
  peaks,
  now,
  next,
  playing,
  phase,
  rec,
  wait,
  onCell,
  onScene,
  onHush,
  onStop,
  onRec,
  onWait,
  onWrite,
  canWrite,
}: SceneGridProps) {
  const p = Math.max(0, Math.min(1, phase));
  const pct = Math.round(p * 100);

  return (
    <section className="sc-shell" aria-label="Grille des scènes">
      <div className="sc-top">
        <button type="button" className="sc-stop" onClick={onStop} aria-label="Arrêter la lecture">
          <span className="sc-stop-ico" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="sc-rec"
          onClick={onRec}
          aria-pressed={rec}
          aria-label={rec ? "Enregistrement actif, arrêter l'enregistrement" : "Enregistrer"}
        >
          <span className="sc-rec-lamp" aria-hidden="true" />
          <span className="sc-rec-txt">Rec</span>
        </button>

        <div className="sc-shift">
          <span className="sc-shift-label" id="sc-shift-lbl">
            Départ
          </span>
          <div className="sc-seg" role="group" aria-labelledby="sc-shift-lbl">
            {WAITS.map((o) => (
              <button
                key={o.w}
                type="button"
                className="sc-seg-btn"
                aria-pressed={wait === o.w}
                onClick={() => onWait(o.w)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className="sc-phase"
          role="progressbar"
          aria-label="Position dans la mesure"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="sc-phase-fill" style={{ width: `${pct}%` }} />
        </div>

        <button type="button" className="sc-write" onClick={onWrite} disabled={!canWrite}>
          Écrire dans l’arrangement
        </button>
      </div>

      {sections.length === 0 ? (
        <p className="sc-empty-msg">
          Pose d’abord des repères (menu Repères) : chaque partie devient une colonne.
        </p>
      ) : (
        <div className="sc-scroll" role="region" aria-label="Pistes et parties">
          <div
            className="sc-grid"
            style={{ gridTemplateColumns: `168px repeat(${sections.length}, minmax(92px, 1fr))` }}
          >
            <div className="sc-corner" aria-hidden="true">
              Pistes
            </div>

            {sections.map((s, si) => (
              <button
                key={s.id}
                type="button"
                className="sc-scene"
                onClick={() => onScene(si)}
                aria-label={`Lancer ${s.label}, ${barsText(s.len)}`}
              >
                <svg className="sc-tri" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 2l7 4-7 4z" fill="currentColor" />
                </svg>
                <span className="sc-scene-lbl">{s.label}</span>
                <span className="sc-scene-bars">{barsText(s.len)}</span>
              </button>
            ))}

            {tracks.map((t, ti) => {
              const cur = now[t.id] ?? null;
              const nxt = next[t.id];
              return (
                <Fragment key={t.id}>
                  <div className="sc-track" style={hueStyle(t.hue)}>
                    <span className="sc-color" aria-hidden="true" />
                    {t.thumb ? (
                      <img className="sc-thumb" src={t.thumb} alt="" width={28} height={28} />
                    ) : null}
                    <span className="sc-name">{t.name}</span>
                  </div>

                  {sections.map((s, si) => {
                    const isFilled = filled[ti]?.[si] ?? false;
                    const isPlay = playing && cur === si;
                    const isWait = isFilled && !isPlay && nxt === si;
                    const vals = isFilled ? peaks(t.id, si) : [];
                    const cls = `sc-pad${isPlay ? " sc-play" : ""}${isWait ? " sc-wait" : ""}${isFilled ? "" : " sc-empty"}`;
                    const state = !isFilled ? "vide" : isPlay ? "en lecture" : isWait ? "en attente" : "";
                    const label = state ? `${t.name}, ${s.label}, ${state}` : `${t.name}, ${s.label}`;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={cls}
                        style={hueStyle(t.hue)}
                        disabled={!isFilled}
                        aria-pressed={isPlay}
                        aria-label={label}
                        onClick={() => onCell(t.id, si)}
                      >
                        {isFilled ? <Wave values={vals} /> : null}
                      </button>
                    );
                  })}
                </Fragment>
              );
            })}
          </div>

          <div className="sc-foot">
            <button type="button" className="sc-hush" onClick={onHush}>
              Tout couper
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
