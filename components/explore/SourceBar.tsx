"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readSrcs, SRC_DEFAULT, SRC_KEYS, SRC_NAME, SRC_STORE, type Src, type Srcs } from "@/lib/srcs";
import "./sourceBar.css";

const ON_LINE: Record<Src, string> = {
  spotdl: "Versions studio",
  spotify: "Catalogue Spotify",
  youtube: "Toutes les vidéos",
};
const OFF_LINE = "Éteint : clique pour l'ajouter";

let cachedRaw: string | null = null;
let cachedSrcs: Srcs | null = null;

function rawFromStorage(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(SRC_STORE);
  } catch {
    return null;
  }
}

function getSnapshot(): Srcs {
  const raw = rawFromStorage();
  if (cachedSrcs !== null && raw === cachedRaw) return cachedSrcs;
  cachedRaw = raw;
  cachedSrcs = readSrcs(raw);
  return cachedSrcs;
}

function getServerSnapshot(): Srcs {
  return SRC_DEFAULT;
}

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(onChange);
    };
  }
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === SRC_STORE) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function writeSrcs(next: Srcs): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SRC_STORE, JSON.stringify(next));
    } catch {
      // ignore storage failures
    }
  }
  emit();
}

function flipped(cur: Srcs, s: Src): Srcs | null {
  const next: Srcs = { spotdl: cur.spotdl, spotify: cur.spotify, youtube: cur.youtube };
  if (next[s]) {
    const active = (next.spotdl ? 1 : 0) + (next.spotify ? 1 : 0) + (next.youtube ? 1 : 0);
    if (active <= 1) return null;
    next[s] = false;
  } else {
    next[s] = true;
  }
  return next;
}

export function useSrcs(): [Srcs, (s: Src) => void] {
  const srcs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const flip = useCallback((s: Src): void => {
    const next = flipped(getSnapshot(), s);
    if (next !== null) writeSrcs(next);
  }, []);
  return [srcs, flip];
}

export function SourceBar({
  srcs,
  onFlip,
  counts,
  busy,
}: {
  srcs: Srcs;
  onFlip: (s: Src) => void;
  counts?: Partial<Record<Src, number>>;
  busy?: boolean;
}) {
  return (
    <div className="src-bar" role="group" aria-label="Où chercher">
      <span className="src-cap">Chercher dans</span>
      {SRC_KEYS.map((s) => {
        const on = srcs[s];
        const count = counts?.[s];
        const line = on ? ON_LINE[s] : OFF_LINE;
        return (
          <button
            key={s}
            type="button"
            className="src-btn"
            data-src={s}
            aria-pressed={on}
            onClick={() => onFlip(s)}
            disabled={busy}
          >
            <i aria-hidden="true" />
            <b>{SRC_NAME[s]}</b>
            <span>{line}</span>
            {typeof count === "number" ? <em>{count}</em> : null}
          </button>
        );
      })}
    </div>
  );
}
