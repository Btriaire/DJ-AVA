"use client";
// What the Explorer remembers and plays: the pages visited, the excerpt being heard, the tempos learnt on the way, the basket.
import { useCallback, useEffect, useRef, useState } from "react";
import { blend, mergeSongs, pickSeeds, sortVersions, type ArtistPage, type ExploreOp, type Found, type ListPage, type MapData, type Song } from "@/lib/explore";
import { loadLibrary } from "@/lib/library";
import { peaksOf } from "@/lib/wavePeaks";
import { readSrcs, SRC_STORE, type Srcs } from "@/lib/srcs";

export type Fact = { bpm: number; camelot: string } | "busy" | "none";
export type Page =
  | { op: "find"; q: string; title: string; data: Found }
  | { op: "artist"; q: string; title: string; data: ArtistPage }
  | { op: "album" | "playlist" | "radio" | "spotify" | "mix" | "versions"; q: string; title: string; data: ListPage };

export async function ask<T>(op: ExploreOp, q: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`/api/spotdl/explore?op=${op}&q=${encodeURIComponent(q)}`, { signal });
  const j = (await r.json().catch(() => ({ error: "Réponse illisible" }))) as T & { error?: string };
  if (!r.ok || j.error) throw new Error(j.error ?? "Le catalogue ne répond pas");
  return j;
}
export const suggest = (q: string, signal: AbortSignal) => ask<string[]>("suggest", q, signal);

const KEY = "djsynth.explore.v1";
interface Kept { basket: Song[]; recent: { op: Page["op"]; q: string; title: string }[]; passed: string[] }
function kept(): Kept {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Kept>; return { basket: Array.isArray(o.basket) ? o.basket.filter((s) => typeof s?.id === "string" && typeof s.title === "string") : [], recent: Array.isArray(o.recent) ? o.recent.filter((r) => typeof r?.q === "string" && typeof r.title === "string").slice(0, 12) : [], passed: Array.isArray(o.passed) ? o.passed.filter((x) => typeof x === "string") : [] }; } catch { return { basket: [], recent: [], passed: [] }; }
}

// what goes with several songs at once, without those already owned, chosen or passed over. q is their ids.
async function askMix(q: string): Promise<ListPage> {
  const ids = q.split(","), got = await Promise.allSettled(ids.map((id) => ask<ListPage>("radio", id))), lists = got.flatMap((r) => (r.status === "fulfilled" ? [r.value.tracks] : []));
  if (!lists.length) throw new Error((got[0] as PromiseRejectedResult | undefined)?.reason?.message ?? "Le catalogue ne répond pas");
  const k = kept(), tracks = blend(lists, new Set([...ids, ...k.passed, ...k.basket.map((s) => s.id), ...loadLibrary().tracks.flatMap((t) => (t.source === "youtube" && t.url ? [t.url] : []))]));
  return { id: q, title: "Trouvailles", by: `D'après ${lists.length} titre${lists.length > 1 ? "s" : ""}`, art: tracks[0]?.artwork ?? null, tracks };
}

const chosen = (): Srcs => readSrcs(typeof localStorage === "undefined" ? null : localStorage.getItem(SRC_STORE));
const NONE: Found = { tracks: [], artists: [], albums: [], playlists: [] };
// The sources that are on answer side by side; `show` is called at each answer, the quickest first. YouTube's videos stay apart, below.
async function askFind(q: string, show: (f: Found) => void): Promise<void> {
  const on = chosen(); let studio = NONE, spot: Song[] = [], videos: Song[] | undefined;
  const put = () => show({ ...studio, tracks: mergeSongs(studio.tracks, spot), videos });
  const jobs = [on.spotdl && ask<Found>("find", q).then((f) => { studio = f; put(); }), on.spotify && ask<ListPage>("spotfind", q).then((f) => { spot = f.tracks; put(); }), on.youtube && ask<ListPage>("videos", q).then((f) => { videos = f.tracks; put(); })].filter((x) => !!x);
  const got = await Promise.allSettled(jobs);
  if (got.every((g) => g.status === "rejected")) throw (got[0] as PromiseRejectedResult).reason;
}

async function askVersions(q: string): Promise<ListPage> {
  const video = chosen().youtube, tracks = sortVersions(q, (await ask<{ tracks: Song[] }>("versions", q)).tracks.filter((t) => video || t.from !== "youtube"));
  return { id: q, title: q.split("\t").at(-1)!, by: q.split("\t").at(-2) ?? "", art: tracks[0]?.artwork ?? null, tracks };
}

// finds drawn from the library, asked for the first time the home page is seen
export function useForYou(on: boolean) {
  const [seeds, setSeeds] = useState(() => pickSeeds(loadLibrary().tracks, 5, Math.random() * 2e9).join(",")), [got, setGot] = useState<{ q: string; songs: Song[]; error: string } | null>(null);
  const need = on && !!seeds && got?.q !== seeds;
  useEffect(() => {
    if (!need) return;
    let live = true;
    askMix(seeds).then((d) => live && setGot({ q: seeds, songs: d.tracks, error: "" }), (e: Error) => live && setGot({ q: seeds, songs: [], error: e.message }));
    return () => { live = false; };
  }, [need, seeds]);
  return { seeds, songs: got?.songs ?? [], error: got?.error ?? "", busy: !!seeds && got?.q !== seeds, again: () => { setGot(null); setSeeds(pickSeeds(loadLibrary().tracks, 5, Math.random() * 2e9).join(",")); } };
}

export function usePages() {
  const [pages, setPages] = useState<Page[]>([]), [at, setAt] = useState(-1); // -1 = home
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<{ text: string; again: () => void } | null>(null);
  const [maps, setMaps] = useState<Record<string, MapData | "none">>({}), turn = useRef(0), [keep, setKeep] = useState(kept);
  const live = useRef({ pages, at });
  useEffect(() => { live.current = { pages, at }; }, [pages, at]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* storage full: kept for this session */ } }, [keep]);
  useEffect(() => { void fetch("/api/spotdl/search?warm=1").catch(() => {}); }, []);

  const go = useCallback(async function open(op: Page["op"], q: string, title: string): Promise<void> {
    const my = ++turn.current;
    setBusy(title); setError(null);
    try {
      if (op === "find") {
        let at = -1;
        await askFind(q, (data) => {
          if (my !== turn.current) return;
          const page: Page = { op, q, title, data };
          if (at < 0) {
            const next = [...live.current.pages.slice(0, live.current.at + 1), page].slice(-40);
            at = next.length - 1; setPages(next); setAt(at); live.current = { pages: next, at };
            setKeep((k) => ({ ...k, recent: [{ op, q, title }, ...k.recent.filter((r) => !(r.op === op && r.q === q))].slice(0, 12) })); window.scrollTo({ top: 0 });
          } else setPages((l) => l.map((p, i) => (i === at ? page : p)));
        });
        if (my === turn.current) setBusy(null);
        return;
      }
      const data = op === "mix" ? await askMix(q) : op === "versions" ? await askVersions(q) : await ask<Page["data"]>(op, q);
      if (my !== turn.current) return;
      const name = op === "artist" ? (data as ArtistPage).name : op === "radio" || op === "mix" || op === "versions" ? title : (data as ListPage).title;
      const next = [...live.current.pages.slice(0, live.current.at + 1), { op, q, title: name, data } as Page].slice(-40);
      setPages(next); setAt(next.length - 1); setBusy(null);
      setKeep((k) => ({ ...k, recent: [{ op, q, title: name }, ...k.recent.filter((r) => !(r.op === op && r.q === q))].slice(0, 12) }));
      window.scrollTo({ top: 0 });
      if (op === "artist") void ask<MapData>("map", q).then((m) => setMaps((x) => ({ ...x, [q]: m })), () => setMaps((x) => ({ ...x, [q]: "none" })));
    } catch (e) {
      if (my !== turn.current) return;
      setBusy(null); setError({ text: (e as Error).message, again: () => void open(op, q, title) });
    }
  }, []);
  const walk = (i: number) => { turn.current++; setBusy(null); setError(null); setAt(i); };
  return { page: at >= 0 ? pages[at] : null, pages, at, busy, error, maps, go, walk, basket: keep.basket, recent: keep.recent, passed: keep.passed, pass: (id: string) => setKeep((k) => ({ ...k, passed: [...k.passed.filter((x) => x !== id), id].slice(-3000) })), setBasket: (fn: (b: Song[]) => Song[]) => setKeep((k) => ({ ...k, basket: fn(k.basket) })) };
}

export interface Heard { song: Song; state: "loading" | "playing" | "paused" | "error"; peaks: Float32Array | null }
const src = (s: Song) => `/api/spotdl/clip?id=${s.id}&dur=${Math.round(s.duration)}`;
const TASTE = 20; // seconds of each song when they are heard one after the other

export function usePreview(active: boolean, sink: () => string) {
  const audio = useRef<HTMLAudioElement | null>(null), turn = useRef(0), turnSong = useRef(""), url = useRef(""), queue = useRef<Song[]>([]);
  const [heard, setHeard] = useState<Heard | null>(null), [chain, setChain] = useState(false), [facts, setFacts] = useState<Record<string, Fact>>({});
  const asked = useRef(new Set<string>()), chained = useRef(false), playRef = useRef<(s: Song, list?: Song[]) => void>(() => {});
  useEffect(() => { chained.current = chain; }, [chain]);

  const learn = useCallback(async (s: Song) => {
    if (asked.current.has(s.id)) return;
    asked.current.add(s.id);
    setFacts((f) => ({ ...f, [s.id]: "busy" }));
    let got: Fact = "none";
    try { const r = await fetch(`/api/radio/analyze?id=${s.id}&dur=${Math.round(s.duration)}`); if (r.ok) { const j = (await r.json()) as { bpm?: number; camelot?: string }; if (j.bpm) got = { bpm: Math.round(j.bpm * 10) / 10, camelot: j.camelot ?? "" }; } } catch { /* shown as unknown */ }
    if (got === "none") asked.current.delete(s.id); // may be asked again
    setFacts((f) => ({ ...f, [s.id]: got }));
  }, []);

  const stop = useCallback(() => { turn.current++; audio.current?.pause(); setHeard(null); }, []);
  const step = useCallback((by: number) => { const l = queue.current, i = l.findIndex((x) => x.id === turnSong.current); const n = l[i + by]; if (n) playRef.current(n); else if (by > 0) stop(); }, [stop]);

  const play = useCallback(async (song: Song, list?: Song[]) => {
    if (list) queue.current = list;
    const a = (audio.current ??= new Audio()), my = ++turn.current;
    a.pause(); turnSong.current = song.id;
    setHeard({ song, state: "loading", peaks: null });
    try {
      const r = await fetch(src(song));
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      if (my !== turn.current) return;
      if (url.current) URL.revokeObjectURL(url.current);
      a.src = url.current = URL.createObjectURL(blob);
      const out = sink(); // the headphones of the console when they are chosen: the public does not hear the search
      await (a as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId?.(out).catch(() => {});
      a.onended = () => { if (chained.current) step(1); else setHeard((h) => h && { ...h, state: "paused" }); };
      a.ontimeupdate = () => { if (chained.current && a.currentTime > TASTE && !a.paused) step(1); };
      await a.play();
      if (my !== turn.current) return;
      setHeard({ song, state: "playing", peaks: null });
      void learn(song);
      const here = queue.current.findIndex((x) => x.id === song.id);
      for (const next of queue.current.slice(here + 1, here + 3)) void fetch(src(next)).catch(() => {}); // the next ones are ready when they are asked for
      const ctx = new OfflineAudioContext(1, 1, 22050), buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (my === turn.current) setHeard((h) => h && { ...h, peaks: peaksOf(buf.getChannelData(0), 0, buf.length, 240) });
    } catch { if (my === turn.current) { setHeard({ song, state: "error", peaks: null }); if (chained.current) step(1); } }
  }, [learn, sink, step]);
  const setRate = useCallback((r: number) => { const a = (audio.current ??= new Audio()); a.defaultPlaybackRate = a.playbackRate = r; }, []); // the pitch is kept, and the next excerpt starts at it
  useEffect(() => { playRef.current = (s) => void play(s); }, [play]);
  const toggle = useCallback((song: Song, list?: Song[]) => {
    const a = audio.current;
    if (heard?.song.id !== song.id || heard.state === "error" || !a) { void play(song, list); return; }
    if (heard.state === "playing") { a.pause(); setHeard({ ...heard, state: "paused" }); } else if (heard.state === "paused") { void a.play(); setHeard({ ...heard, state: "playing" }); }
  }, [heard, play]);
  useEffect(() => { if (!active) audio.current?.pause(); }, [active]);
  useEffect(() => () => { audio.current?.pause(); if (url.current) URL.revokeObjectURL(url.current); }, []);
  const shown = heard && !active && heard.state === "playing" ? { ...heard, state: "paused" as const } : heard;
  return { heard: shown, facts, learn, play, toggle, stop, step, chain, setChain, setRate, warm: (s: Song) => void fetch(src(s)).catch(() => {}), clock: () => ({ at: audio.current?.currentTime ?? 0, of: audio.current?.duration || 90 }), seek: (x: number) => { const a = audio.current; if (a?.duration) a.currentTime = x * a.duration; } };
}
