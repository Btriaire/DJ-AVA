"use client";
import { Icon } from "../prep/parts";
import type { RadioArtist } from "@/lib/radio";

export interface ArtistsPanelProps {
  artists: RadioArtist[];
  max?: number; // how many artists a radio may hold
  locked: boolean;
  onRemove: (id: string) => void;
  onLove: (id: string, love: 1 | 2 | 3) => void;
  onClear: () => void;
  onTopic: (id: string) => void; // an artist, or a style with that name
  variant?: "artist" | "composer" | "collection"; // a classical radio talks about composers
  onRegenerate?: (id: string) => void; // a new list of songs for one artist
  onMore?: (id: string) => void; // more songs by the same artist
  // Sticky launch controls right under the list (zero scrolling back up)
  durationMin?: number;
  durationChoices?: readonly number[];
  durationLabel?: (m: number) => string;
  onDuration?: (m: number) => void;
  fastMode?: boolean;
  onToggleFast?: (fast: boolean) => void;
  wantedTotal?: number;
  onLaunch?: () => void;
}

export function ArtistsPanel({
  artists,
  max = 150,
  locked,
  onRemove,
  onLove,
  onClear,
  onTopic,
  variant = "artist",
  onRegenerate,
  onMore,
  durationMin,
  durationChoices,
  durationLabel,
  onDuration,
  fastMode,
  onToggleFast,
  wantedTotal,
  onLaunch,
}: ArtistsPanelProps) {
  const composer = variant === "composer";
  return (
    <section className="hw-panel flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="hw-cap">Dans ta radio</h2>
        <div className="flex items-center gap-2">
          {artists.length > 0 && !locked && (
            <button
              type="button"
              className="hw-btn px-3"
              onClick={onClear}
            >
              Tout retirer
            </button>
          )}
          <span className="rounded bg-well px-2 py-0.5 text-[12px] font-mono tabular-nums text-neutral-300">
            {artists.length}/{max}
          </span>
        </div>
      </div>

      {artists.length === 0 && <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-[13px] text-neutral-200">{composer ? "Choisis 2 ou 3 compositeurs." : "Ajoute 3 ou 4 noms : ils apparaissent ici."}</p>}

      {artists.length > 0 && (
        <ul className="grid max-h-[420px] gap-1.5 overflow-y-auto">
          {artists.map((a) => {
            const hue = Array.from(a.name).reduce((sum, c) => sum + c.charCodeAt(0), 0) * 7 % 360;
            const initials = a.name.split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join("");

            return (
              <li key={a.id} className="prep-row flex items-center gap-2.5 border-line px-2.5 py-2">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-black text-[12px] text-white"
                  style={{ backgroundColor: `oklch(0.38 0.08 ${hue})` }}
                >
                  {initials}
                </div>
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-neutral-100" title={a.name}>
                  {a.name}
                </span>
                {!composer && variant !== "collection" && <button type="button" className="hw-btn px-1.5" disabled={locked} onClick={() => onTopic(a.id)} title={a.topic ? "Compris comme un style : la radio prend les titres les plus écoutés. Clique si c'est un artiste." : "Compris comme un artiste. Clique si c'est un style."}>{a.topic ? "style" : "artiste"}</button>}
                {onMore && (
                  <button
                    type="button"
                    className="hw-btn flex items-center gap-1 px-1.5"
                    onClick={() => onMore(a.id)}
                    disabled={locked}
                    aria-label={`Autre : plus de titres de ${a.name}`}
                    title={`Autre : plus de titres de ${a.name}, ceux de la liste sont gardés`}
                  >
                    <Icon name="plus" size={13} />
                    
                  </button>
                )}
                {onRegenerate && (
                  <button
                    type="button"
                    className="hw-btn flex items-center gap-1 px-1.5"
                    onClick={() => onRegenerate(a.id)}
                    disabled={locked}
                    aria-label={`Régénérer la liste de ${a.name}`}
                    title={`Régénérer : une nouvelle liste de titres pour ${a.name}`}
                  >
                    <Icon name="refresh" size={13} />
                    
                  </button>
                )}
                <button
                  type="button"
                  className="hw-btn flex items-center gap-1 px-1.5"
                  onClick={() => onLove(a.id, a.love === 3 ? 1 : (a.love + 1) as 1 | 2 | 3)}
                  disabled={locked}
                  aria-label={`Priorité ${a.love} sur 3 : plus de titres de cet artiste`}
                  title={`Priorité ${a.love} sur 3 : plus elle est haute, plus la radio prend de titres`}
                >
                  <span className="flex h-3 w-3 items-center justify-center">
                    <span className="h-1.5 w-0.75" style={{ backgroundColor: a.love >= 1 ? "var(--sk-led)" : "var(--sk-line)" }} />
                  </span>
                  <span className="flex h-3 w-3 items-center justify-center">
                    <span className="h-2.5 w-0.75" style={{ backgroundColor: a.love >= 2 ? "var(--sk-led)" : "var(--sk-line)" }} />
                  </span>
                  <span className="flex h-3 w-3 items-center justify-center">
                    <span className="h-3.5 w-0.75" style={{ backgroundColor: a.love >= 3 ? "var(--sk-led)" : "var(--sk-line)" }} />
                  </span>
                </button>
                <button data-danger
                  type="button"
                  className="hw-flat"
                  onClick={() => onRemove(a.id)}
                  disabled={locked}
                  aria-label={`Retirer ${a.name}`}
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {onLaunch && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          {onDuration && durationChoices && durationMin !== undefined && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="hw-cap">Durée</span>
              <select
                className="prep-input h-8 px-2 text-xs"
                aria-label="Durée de la radio"
                value={durationMin}
                disabled={locked}
                onChange={(e) => onDuration(Number(e.target.value))}
              >
                {durationChoices.map((m) => (
                  <option key={m} value={m}>
                    {durationLabel ? durationLabel(m) : `${m} min`}
                  </option>
                ))}
              </select>
            </div>
          )}
          {onToggleFast && fastMode !== undefined && (
            <div className="prep-seg grid grid-cols-2" role="group" aria-label="Mode de création">
              <button
                type="button"
                className="px-2 text-[11px] font-bold"
                aria-pressed={!fastMode}
                disabled={locked}
                title="Analyse tempo + tonalité pour des enchaînements harmoniques précis"
                onClick={() => onToggleFast(false)}
              >
                Soigné (BPM+Clé)
              </button>
              <button
                type="button"
                className="px-2 text-[11px] font-bold"
                aria-pressed={fastMode}
                disabled={locked}
                title="Instantané : alterne les artistes sans attendre l'analyse"
                onClick={() => onToggleFast(true)}
              >
                Instantané
              </button>
            </div>
          )}
          <button
            type="button"
            className="hw-go flex min-h-10 w-full items-center justify-center gap-2 text-xs font-bold"
            disabled={locked || artists.length === 0}
            onClick={onLaunch}
          >
            <Icon name="play" size={14} />
            <span>{artists.length ? "Lancer la radio (⌘↵)" : "Ajoute au moins 1 nom"}</span>
          </button>
          {artists.length > 0 && wantedTotal !== undefined && (
            <p className="text-center text-[11px] text-neutral-400">
              {fastMode ? `${wantedTotal} titres · démarrage rapide` : `${wantedTotal} titres · ~${Math.max(1, Math.round(wantedTotal / 12))} min d'analyse`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
