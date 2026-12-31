import { tempoScore, harmonicScore } from "./setPicker";

export interface FreshSong { id: string; name: string; source: string; bpm?: number; camelot?: string; stars?: number; durationSec?: number; genre?: string }

export const songKey = (name: string): string => {
  let s = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let prev = "";
  do {
    prev = s;
    s = s.replace(/\[[^\]]*\]|\([^)]*\)/g, " ");
  } while (s !== prev);
  s = s.replace(/\s+[-\u2014]\s+/g, "\u0001");
  s = s.replace(/[^\p{L}\p{N}\u0001]+/gu, " ").trim();
  const parts = s.split("\u0001").map(p => p.trim()).filter(Boolean);
  if (parts.length === 2 && parts[0]! > parts[1]!) parts.reverse();
  return parts.join(" ");
};

export type Heard = Record<string, number>;

export function noteHeard(h: Heard, name: string, now: number, max = 600): Heard {
  const out: Heard = { ...h, [songKey(name)]: now };
  const keys = Object.keys(out);
  if (keys.length > max) {
    keys.sort((a, b) => (out[a] ?? 0) - (out[b] ?? 0));
    for (const k of keys.slice(0, keys.length - max)) delete out[k];
  }
  return out;
}

export function pickFresh<T extends FreshSong>(lib: readonly T[], now: { name: string; bpm?: number; camelot?: string } | null, heard: Heard, taken: ReadonlySet<string>, time: number, rnd: () => number = Math.random): T | null {
  const nowKey = now ? songKey(now.name) : null;
  const nonNow = lib.filter(s => nowKey === null || songKey(s.name) !== nowKey);
  if (!nonNow.length) return null;
  const notTaken = nonNow.filter(s => !taken.has(songKey(s.name)));
  let base: T[] = notTaken.length ? notTaken : [...nonNow];
  const short = base.filter(s => (s.durationSec ?? 0) <= 900);
  if (short.length) base = short;
  const cutoff = time - 12 * 60 * 60 * 1000;
  const fresh = base.filter(s => {
    const last = heard[songKey(s.name)];
    return last === undefined || last <= cutoff;
  });
  if (fresh.length) base = fresh;
  else {
    const oldest = [...base].sort((a, b) => (heard[songKey(a.name)] ?? -Infinity) - (heard[songKey(b.name)] ?? -Infinity));
    base = oldest.slice(0, Math.max(1, Math.ceil(base.length / 4)));
  }
  const nowGenre = now && nowKey !== null ? lib.find(s => songKey(s.name) === nowKey)?.genre : undefined;
  const nb = now?.bpm ?? 0;
  const nc = now?.camelot ?? "";
  const score = (s: T): number => 2 * tempoScore(nb, s.bpm ?? 0) + harmonicScore(nc, s.camelot ?? "") + 0.3 * (s.stars ?? 0) + (s.genre && nowGenre && s.genre === nowGenre ? 1 : 0);
  const scored = base.map(s => ({ s, v: score(s) }));
  const best = scored.reduce((m, x) => Math.max(m, x.v), -Infinity);
  const pool = scored.filter(x => x.v >= best - 1 - 1e-9).map(x => x.s);
  if (!pool.length) return null;
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor(rnd() * pool.length)));
  return pool[i] ?? null;
}

export function extend<T extends FreshSong>(queue: readonly T[], extra: readonly T[], at: number, ahead: number, lib: readonly T[], heard: Heard, time: number, rnd: () => number = Math.random): T[] {
  const out = [...extra];
  const full = [...queue, ...out];
  const taken = new Set(full.map(s => songKey(s.name)));
  let h = heard;
  while (full.length - at - 1 < ahead) {
    const nowSong = full.length ? full[full.length - 1]! : null;
    const nxt = pickFresh(lib, nowSong, h, taken, time, rnd);
    if (!nxt) break;
    out.push(nxt);
    full.push(nxt);
    taken.add(songKey(nxt.name));
    h = noteHeard(h, nxt.name, time);
  }
  return out;
}

export function selfTest(): void {
  const k1 = songKey("Café - Démons (Live) [Remix]");
  const k2 = songKey("Démons — Café");
  if (k1 !== k2 || k1 !== "cafe demons") throw new Error("songKey order/accent");
  if (songKey("Été 2024!") !== "ete 2024") throw new Error("songKey accent");
  const mk = (i: number): FreshSong => ({ id: `s${i}`, name: `Song ${i}`, source: "test", bpm: 110 + i, camelot: i % 2 ? "8A" : "9B", stars: i % 6, genre: i % 3 ? "rock" : "pop" });
  const lib10 = Array.from({ length: 10 }, (_, i) => mk(i));
  const now = { name: "Song 0", bpm: 120, camelot: "8A" };
  const taken = new Set([songKey("Song 1"), songKey("Song 2"), songKey("Song 3")]);
  let seed = 123456789;
  const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 200; i++) {
    const p = pickFresh(lib10, now, {}, taken, 1_000_000, rnd);
    if (!p) throw new Error("pickFresh null");
    const key = songKey(p.name);
    if (key === songKey(now.name) || taken.has(key)) throw new Error("pickFresh excluded");
  }
  const solo: FreshSong = { id: "solo", name: "Solo", source: "test" };
  if (pickFresh([solo], { name: "Solo" }, {}, new Set<string>(), 0) !== null) throw new Error("solo not null");
  const lib6 = Array.from({ length: 6 }, (_, i) => mk(i));
  const q = [lib6[0]!];
  const ext = extend(q, [], 0, 50, lib6, {}, 1_000_000, rnd);
  const all = [...q, ...ext];
  if (all.length < 51) throw new Error("extend length");
  for (let i = 1; i < all.length; i++) {
    if (songKey(all[i]!.name) === songKey(all[i - 1]!.name)) throw new Error("extend neighbour");
  }
  const freshSong: FreshSong = { id: "f", name: "Fresh", source: "test", bpm: 120, camelot: "8A", stars: 0 };
  const heardHigh: FreshSong = { id: "h", name: "Heard", source: "test", bpm: 120, camelot: "8A", stars: 5 };
  const h0: Heard = { [songKey("Heard")]: 1_000_000 - 1000 };
  const pf = pickFresh([freshSong, heardHigh], null, h0, new Set<string>(), 1_000_000, () => 0);
  if (!pf || songKey(pf.name) !== songKey("Fresh")) throw new Error("fresh before heard");
  let h: Heard = {};
  const base: Heard = { [songKey("Old")]: 1 };
  const next = noteHeard(base, "New", 2);
  if (next === base || Object.keys(base).length !== 1) throw new Error("noteHeard new object");
  for (let i = 0; i < 5; i++) h = noteHeard(h, `Cap ${i}`, i + 1, 3);
  if (Object.keys(h).length !== 3 || h[songKey("Cap 0")] !== undefined || h[songKey("Cap 4")] !== 5) throw new Error("noteHeard cap");
}
