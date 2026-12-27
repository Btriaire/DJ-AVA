// Header of the main views: the name plate, the main key, quick access to the latest sets
"use client";

import { SetArt } from "./SetArt";
import { setAccent } from "@/lib/setLook";
import type { ReactNode } from "react";
import type { LibTrack, Playlist } from "@/lib/library";

export const AMBIENTS = ["#22d3ee", "#a78bfa", "#34d399", "#ffcc00", "#f97316", "#60a5fa"] as const;

export function AmbientHero({ label, cover, overline, title, subtitle, actions, children, level = 2 }: {
  level?: 1 | 2; // 1 when the hero is the page title
  label: string;
  cover?: ReactNode;
  overline: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const H = level === 1 ? "h1" : "h2";
  return (
    <section aria-label={label} className="hw-group overflow-hidden">
      <header className="hw-plate flex flex-wrap items-baseline gap-x-3 px-4 py-2"><H className="min-w-0 text-[20px] font-bold">{title}</H>{overline !== title && <span className="text-[13px]">{overline}</span>}</header>
      <div className="flex flex-wrap items-center gap-5 p-4">
        {cover}
        <div className="flex min-w-0 flex-1 basis-[280px] flex-col gap-3">
          {subtitle && <div className="text-[13px]">{subtitle}</div>}
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
      </div>
      {children && <div className="border-t border-line p-4">{children}</div>}
    </section>
  );
}

export function QuickSets({
  tracks,
  playlists,
  onLaunch,
  title = "Accès rapide",
  max = 6,
}: {
  tracks: LibTrack[];
  playlists: Playlist[];
  onLaunch?: (id: string) => void;
  title?: string;
  max?: number;
}) {
  if (playlists.length === 0) return null;
  const trackMap = new Map(tracks.map(t => [t.id, t]));
  const recent = [...playlists].reverse().slice(0, max);

  return (
    <>
      <h3 className="hw-cap mb-3">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
        {recent.map((p, i) => {
          const pTracks = p.trackIds.map(id => trackMap.get(id)).filter(Boolean) as LibTrack[];
          return (
            <div
              key={p.id}
              className="prep-row group relative flex items-center gap-3 overflow-hidden pr-3"
            >
              <SetArt set={p} tracks={pTracks} accent={setAccent(p, i, AMBIENTS)} size={56} />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-white truncate">{p.name}</div>
                <div className="text-[12px] text-neutral-200">{pTracks.length} titres</div>
              </div>
              {/* slides in on hover or keyboard focus */}
              <span className="translate-x-1 opacity-0 transition-[opacity,transform] duration-150 focus-within:translate-x-0 focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none">
                <PlayDisc size={36} onClick={() => onLaunch?.(p.id)} disabled={pTracks.length < 2 || !onLaunch} label={`Jouer ${p.name}`} />
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function PlayDisc({ size = 56, onClick, disabled, label }: { size?: 56 | 36; onClick?: () => void; disabled?: boolean; label: string }) {
  const sizeClass = size === 56 ? "w-14 h-14" : "w-9 h-9";
  const iconSize = size === 56 ? 26 : 14;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`${sizeClass} hw-transport hw-transport-play`}
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 5v14l11-7z" />
      </svg>
    </button>
  );
}

