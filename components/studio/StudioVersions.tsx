"use client";

import { useEffect, useRef, useState } from "react";
import { askText } from "@/lib/ask";
import { Menu } from "./Menu";

export interface VersionInfo {
  id: string;
  name: string;
  when: number;
  tracks: number;
  now?: boolean;
}

interface Props {
  list: VersionInfo[];
  busy: boolean;
  onKeep: (name: string) => void;
  onOpen: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDrop: (id: string) => void;
}

function nextVersionName(list: VersionInfo[]): string {
  const names = new Set(list.map((v) => v.name.trim()));
  let n = 1;
  while (names.has(`Version ${n}`)) n += 1;
  return `Version ${n}`;
}

export function whenOf(t: number, now: number): string {
  const diff = Math.max(0, now - t);
  const minute = 60_000;

  if (diff < minute) return "à l'instant";
  if (diff < 60 * minute) return `il y a ${Math.floor(diff / minute)} min`;

  const d = new Date(t);
  const n = new Date(now);
  const time = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const sameDay =
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate();

  if (sameDay) return `aujourd'hui ${time}`;

  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const sameYesterday =
    d.getFullYear() === y.getFullYear() &&
    d.getMonth() === y.getMonth() &&
    d.getDate() === y.getDate();

  if (sameYesterday) return `hier ${time}`;

  const date = d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
  return `${date} ${time}`;
}

export function StudioVersions(p: Props) {
  const [now, setNow] = useState<number>(() => Date.now());
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const n = p.list.length;

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  function clearTimer(): void {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }

  async function handleKeep(): Promise<void> {
    const suggested = nextVersionName(p.list);
    const name = await askText("Nom de cette version", suggested);
    if (name === null) return;
    const clean = name.trim();
    if (!clean) return;
    p.onKeep(clean);
  }

  async function handleRename(v: VersionInfo): Promise<void> {
    const name = await askText("Renommer la version", v.name);
    if (name === null) return;
    const clean = name.trim();
    if (!clean || clean === v.name) return;
    p.onRename(v.id, clean);
  }

  function handleDropClick(id: string): void {
    if (confirmId === id) {
      clearTimer();
      setConfirmId(null);
      p.onDrop(id);
      return;
    }

    clearTimer();
    setConfirmId(id);
    timer.current = setTimeout(() => {
      timer.current = null;
      setConfirmId((cur) => (cur === id ? null : cur));
    }, 3000);
  }

  const sorted = [...p.list].sort((a, b) => b.when - a.when);

  return (
    <Menu
      label={n ? `Versions ${n}` : "Versions"}
      title="Garder plusieurs états du morceau et passer de l'un à l'autre"
      hot={n > 0}
      onOpen={() => setNow(Date.now())}
    >
      <button
        type="button"
        className="hw-btn"
        onClick={() => {
          void handleKeep();
        }}
        disabled={p.busy}
      >
        Garder cette version…
      </button>

      {n === 0 ? (
        <p className="lg-note">
          Une version garde les pistes, les notes, les réglages et les effets.
          Rien n&apos;est recopié : elle ne pèse presque rien.
        </p>
      ) : (
        <div className="sv-list">
          {sorted.map((v) => (
            <div className="sv-row" data-on={v.now} key={v.id}>
              <button
                type="button"
                className="sv-open"
                onClick={() => p.onOpen(v.id)}
                disabled={p.busy}
              >
                <strong>{v.name}</strong>
                <span className="sv-meta">
                  {v.tracks === 1 ? "1 piste" : `${v.tracks} pistes`} ·{" "}
                  {whenOf(v.when, now)}
                </span>
              </button>

              <button
                type="button"
                className="sv-icon"
                aria-label={`Renommer ${v.name}`}
                onClick={() => {
                  void handleRename(v);
                }}
                disabled={p.busy}
              >
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M11.7 2.3a1.3 1.3 0 0 1 1.8 1.8L5.6 12l-2.6.7.7-2.6 8-7.8Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              <button
                type="button"
                className={
                  confirmId === v.id ? "sv-icon sv-confirm" : "sv-icon"
                }
                aria-label={
                  confirmId === v.id
                    ? `Confirmer l'effacement de ${v.name}`
                    : `Effacer ${v.name}`
                }
                onClick={() => handleDropClick(v.id)}
                disabled={p.busy}
              >
                {confirmId === v.id ? (
                  "Effacer ?"
                ) : (
                  <svg
                    viewBox="0 0 16 16"
                    width="14"
                    height="14"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M4 4l8 8M12 4l-8 8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </Menu>
  );
}
