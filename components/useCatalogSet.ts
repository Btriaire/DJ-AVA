"use client";
// A set out of the whole catalogue: songs of a style or around an artist, their tempo read while they are already shown.
import { useCallback, useEffect, useRef, useState } from "react";
import { blend, type Song } from "@/lib/explore";
import type { LibTrack } from "@/lib/library";
import { drawSongs } from "@/lib/oneClick";
import { usable } from "@/lib/wishes";
import { ask } from "./explore/useExplore";
import type { Found, ListPage } from "@/lib/explore";

export interface Wish { kind: "style" | "artist" | "near" | "mix"; q: string; name: string; asks?: string[]; more?: string[] } // mix: several searches crossed, `more` only when they give too little

// The lists people made for these words, crossed: what several of them hold comes first, without hour-long mixes nor karaoke.
async function crossed(asks: string[]): Promise<Song[][]> {
  const found = await Promise.all(asks.map((q) => ask<Found>("find", q).catch(() => null)));
  if (!found.some(Boolean)) throw new Error("Le catalogue ne répond pas. Vérifie ta connexion, puis réessaie.");
  const lists = await Promise.all(found.flatMap((f) => (f?.playlists ?? []).slice(0, 4)).map((p) => ask<ListPage>("playlist", p.id).then((l) => l.tracks, () => [])));
  return [...lists, ...found.map((f) => f?.tracks ?? [])].map((l) => l.filter(usable));
}

async function songsFor(w: Wish, minutes: number): Promise<Song[]> {
  if (w.kind === "mix") {
    const lists = await crossed(w.asks ?? [w.q]), mix = blend(lists, new Set(), 150), sec = mix.reduce((s, x) => s + x.duration, 0);
    return w.more?.length && sec < minutes * 60 * 1.6 ? blend([...lists, ...(await crossed(w.more))], new Set(), 150) : mix;
  }
  if (w.kind === "near") return (await ask<ListPage>("radio", w.q)).tracks;
  const f = await ask<Found>("find", w.q);
  if (w.kind === "artist") { // their own songs, and those that go with them
    const first = f.tracks.find((t) => t.artistId && t.artistId === f.artists[0]?.id) ?? f.tracks[0];
    return first ? [...f.tracks.filter((t) => t.artistId === first.artistId).slice(0, 8), ...(await ask<ListPage>("radio", first.id)).tracks] : [];
  }
  const lists = await Promise.all(f.playlists.slice(0, 3).map((p) => ask<ListPage>("playlist", p.id).then((l) => l.tracks.slice(0, 60), () => []))); // made by people who know the style
  const all = lists.flat();
  return all.length >= 20 ? all : [...all, ...f.tracks];
}

export function useCatalogSet(minutes: number, known: LibTrack[]) {
  const [wish, setWish] = useState<Wish | null>(null), [state, setState] = useState<{ busy: boolean; error: string; songs: Song[]; drawn: LibTrack[]; read: number }>({ busy: false, error: "", songs: [], drawn: [], read: 0 });
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []); // closed: nothing more is asked
  const draw = useCallback(async (songs: Song[], min: number) => {
    const my = ++turn.current, have = new Map(known.filter((t) => t.source === "youtube" && t.bpm).map((t) => [t.url, t]));
    let left = min * 60 * 2.5; // lists crossed: the songs several of them hold come first, the draw stays among those
    const best = songs[0]?.near ? songs.filter((s) => { const ok = left > 0; left -= s.duration; return ok; }) : songs;
    const drawn = drawSongs(best, min, Math.floor(Math.random() * 1e6)).map((t) => { const k = have.get(t.id); return k ? { ...t, bpm: k.bpm, camelot: k.camelot } : t; });
    const todo = drawn.filter((t) => !t.bpm); let read = drawn.length - todo.length;
    setState({ busy: false, error: drawn.length < 2 ? "Pas assez de titres pour en faire un set. Essaie autre chose." : "", songs, drawn, read });
    await Promise.all([0, 1, 2, 3].map(async () => { // four at a time, as many as the server takes
      for (let t = todo.shift(); t && my === turn.current; t = todo.shift()) {
        const one = t, got = await fetch(`/api/radio/analyze?id=${one.id}&dur=${Math.round(one.durationSec ?? 0)}`).then((r) => (r.ok ? (r.json() as Promise<{ bpm?: number; camelot?: string }>) : null), () => null).catch(() => null);
        if (my !== turn.current) return;
        read++; const n = read;
        setState((s) => ({ ...s, read: n, drawn: s.drawn.map((x) => (x.id === one.id && got?.bpm ? { ...x, bpm: Math.round(got.bpm * 10) / 10, camelot: got.camelot } : x)) }));
      }
    }));
  }, [known]);
  const go = async (w: Wish, min = minutes) => {
    const my = ++turn.current;
    setWish(w); setState({ busy: true, error: "", songs: [], drawn: [], read: 0 });
    try { const songs = await songsFor(w, min); if (my === turn.current) await draw(songs, min); }
    catch (e) { if (my === turn.current) setState({ busy: false, error: (e as Error).message, songs: [], drawn: [], read: 0 }); }
  };
  return { wish, ...state, go, again: (min = minutes) => void draw(state.songs, min) };
}
