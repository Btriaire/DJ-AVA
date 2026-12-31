"use client";

import type { CSSProperties } from "react";
import { fmtDur } from "@/components/prep/parts";
import { colorFor, type Song } from "./HifiPlayer";

export type Store = "cd" | "k7" | "liste";

export const STORES: readonly [Store, string][] = [
  ["cd", "CD"],
  ["k7", "Cassettes"],
  ["liste", "Liste"],
];

export function upcoming(
  n: number,
  index: number,
  repeat: boolean,
): { next: number[]; done: number[] } {
  if (index < 0) {
    return { next: Array.from({ length: n }, (_, i) => i), done: [] };
  }

  const next: number[] = [];
  for (let i = index + 1; i < n; i += 1) {
    next.push(i);
  }
  if (repeat) {
    for (let i = 0; i < index; i += 1) {
      next.push(i);
    }
  }

  const done = repeat ? [] : Array.from({ length: index }, (_, i) => i);
  return { next, done };
}

type ShelfSong = Song & { dur: number };

function ShelfBox({
  t,
  i,
  rang,
  next,
  onPlay,
}: {
  t: ShelfSong;
  i: number;
  rang: number;
  next?: boolean;
  onPlay: (i: number) => void;
}) {
  const duree = t.dur ? ` (${fmtDur(t.dur)})` : "";

  return (
    <li
      style={
        {
          "--c": colorFor(t.id),
          "--art": t.art ? `url("${t.art}")` : undefined,
          "--i": rang,
        } as CSSProperties
      }
      data-next={next || undefined}
    >
      <button
        type="button"
        className="hf-spine"
        title={`${t.title} — ${t.artist}${duree}`}
        aria-label={`Lire ${t.title}${t.artist ? `, ${t.artist}` : ""}`}
        onClick={() => onPlay(i)}
      >
        <i>{i + 1}</i>
        <b>{t.title}</b>
        <span>{t.artist}</span>
      </button>
    </li>
  );
}

export function SongShelf({
  songs,
  index,
  repeat,
  store,
  onPlay,
}: {
  songs: (Song & { dur: number })[];
  index: number;
  repeat: boolean;
  store: Store;
  onPlay: (i: number) => void;
}) {
  if (store === "liste") {
    return (
      <ol className="hf-list">
        {songs.map((t, i) => (
          <li key={`${t.id}-${i}`} data-now={i === index || undefined}>
            <button type="button" onClick={() => onPlay(i)}>
              <i>{i + 1}</i>
              <b>{t.title}</b>
              <span>{t.artist}</span>
              <em>{t.dur ? fmtDur(t.dur) : ""}</em>
            </button>
          </li>
        ))}
      </ol>
    );
  }

  const { next, done } = upcoming(songs.length, index, repeat);

  return (
    <div className="hf-store" data-kind={store}>
      <ol className="hf-row" aria-label="À venir">
        {index >= 0 ? (
          <li className="hf-gap">
            <span>{store === "cd" ? "Dans le lecteur" : "Dans la platine"}</span>
          </li>
        ) : null}

        {next.map((i, rang) => {
          const t = songs[i];
          if (!t) {
            return null;
          }
          return (
            <ShelfBox
              key={`${t.id}-${i}`}
              t={t}
              i={i}
              rang={rang}
              next={rang === 0 && index >= 0}
              onPlay={onPlay}
            />
          );
        })}

        {next.length === 0 ? (
          <li className="hf-last">C&apos;est le dernier titre du set.</li>
        ) : null}
      </ol>

      {done.length > 0 ? (
        <div className="hf-heard">
          <h4>Déjà écoutés</h4>
          <ol className="hf-row">
            {done.map((i, rang) => {
              const t = songs[i];
              if (!t) {
                return null;
              }
              return (
                <ShelfBox
                  key={`${t.id}-${i}`}
                  t={t}
                  i={i}
                  rang={rang}
                  onPlay={onPlay}
                />
              );
            })}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

export function selfTest(): void {
  const same = (a: number[], b: number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

  const check = (
    label: string,
    got: { next: number[]; done: number[] },
    wantNext: number[],
    wantDone: number[],
  ): void => {
    if (!same(got.next, wantNext) || !same(got.done, wantDone)) {
      throw new Error(`upcoming ${label}`);
    }
  };

  check("arret", upcoming(3, -1, false), [0, 1, 2], []);
  check("milieu", upcoming(4, 1, false), [2, 3], [0]);
  check("dernier", upcoming(4, 3, false), [], [0, 1, 2]);
  check("repeat", upcoming(4, 1, true), [2, 3, 0], []);
  check("repeat dernier", upcoming(4, 3, true), [0, 1, 2], []);
}
