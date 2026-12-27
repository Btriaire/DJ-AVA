"use client";
import { FORCES, FORCE_HINT, FORCE_LABEL, GENRES, GENRE_HINT, GENRE_LABEL, type Genre } from "@/lib/djForce";
import { setDjLive, useDjLive } from "@/lib/djLive";

// DJ intelligent, always at hand: on / off, its force and the style it plays, in the top bar of every view.
export function DjLiveControl() {
  const live = useDjLive();
  return (
    <span className="inline-flex flex-wrap items-center gap-1" role="group" aria-label="DJ intelligent">
      <button
        type="button"
        onClick={() => setDjLive({ on: !live.on })}
        aria-pressed={live.on}
        className={`hw-btn inline-flex items-center gap-1.5 px-2.5 ${live.on ? "hw-btn-on" : ""}`}
        title="DJ intelligent : quand il est actif, il intervient sur les morceaux qui jouent (filtres, échos, réverbs, stems...), sur un set ou sur ce que tu joues à la main. Sa force règle la fréquence et l'intensité."
      >
        DJ {live.on ? "On" : "Off"}
      </button>
      <select
        className="hw-btn px-1.5"
        value={live.force}
        onChange={(e) => setDjLive({ force: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 })}
        aria-label="Force du DJ intelligent"
        title={FORCE_HINT[live.force]}
      >
        {FORCES.map((f) => (
          <option key={f} value={f}>{`${f} · ${FORCE_LABEL[f]}`}</option>
        ))}
      </select>
      <select
        className="hw-btn max-w-[150px] px-1.5"
        value={live.genre}
        onChange={(e) => setDjLive({ genre: e.target.value as Genre })}
        aria-label="Style joué par le DJ intelligent"
        title={`Style : ${GENRE_HINT[live.genre]}`}
      >
        {GENRES.map((g) => (
          <option key={g} value={g}>{GENRE_LABEL[g]}</option>
        ))}
      </select>
      {live.on && (
        <span
          className="text-[11px] font-bold"
          style={{ color: live.stems > 0 ? "var(--sk-led)" : live.stemsAvail > 0 ? "var(--sk-warn)" : "var(--sk-soft)" }}
          title={
            live.stems > 0
              ? "Le morceau qui joue est joué par ses stems : le DJ les utilise (batterie, voix, basse...)"
              : live.stemsAvail > 0
                ? "Les stems de ce morceau existent : le DJ les charge et les active au début de la prochaine mesure."
                : "Ce morceau n'a pas de stems : le DJ n'utilise que les effets. Prépare les stems du set (bouton Préparer) avant de le jouer."
          }
        >
          {live.stems > 0 ? "stems actifs" : live.stemsAvail > 0 ? "stems en chargement" : "sans stems"}
        </span>
      )}
      {live.on && (
        <span
          className="hw-screen inline-flex min-h-(--sk-h) items-center gap-1.5 px-2 text-[11px] font-bold"
          title="Dernière intervention du DJ et nombre de gestes depuis qu'il est actif"
          aria-live="polite"
        >
          <i aria-hidden className="hw-lamp" data-on={live.action ? "" : undefined} />
          {live.action ? `DJ : ${live.action}` : "DJ à l'écoute"}
          <span className="font-mono text-[10px]">{`${live.moves} geste${live.moves > 1 ? "s" : ""}`}</span>
        </span>
      )}
    </span>
  );
}
