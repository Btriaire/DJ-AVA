"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useSongs, type TabProps } from "./vstTabs";
import {
  refOf,
  songRef,
  cutsOf,
  findRiffs,
  bankCuts,
  keysOf,
  CUT_KINDS,
  BANK_NAME,
  type BankKind,
  type Cut,
  type CutKind,
  type SongRef,
} from "@/lib/audio/vstCuts";
import {
  buildMap,
  hueOf,
  loadMap,
  moveEdge,
  saveMap,
  spots,
  type KeyPart,
  type Layout,
} from "@/lib/keyMap";
import { keepSound } from "@/lib/keptSounds";
import { noteName } from "@/lib/sampleFont";
import { HwButton } from "../hw/HwButton";
import "./keyMap.css";

type MapData = {
  layout: Layout;
  spots: [number, number][];
  parts: KeyPart[];
};

type SongListItem = { id: string; name: string; hash: string };
type SongEntry = { key: string; name: string; song?: SongListItem; ref?: SongRef };
type Selected = { ref: SongRef; name: string; key: string };
type RefCandidate = { ref: SongRef; name: string; id: string };

const EMPTY_SONGS: readonly SongListItem[] = [];
const BANKS: BankKind[] = ["voice", "bass", "note", "pad", "held"];
const LAYOUTS: [Layout, string][] = [
  ["two", "2 zones"],
  ["three", "3 zones"],
  ["four", "4 zones"],
  ["keys", "Un son par touche"],
];

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function errorText(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string") return e;
  return "Erreur";
}

function readString(o: unknown, key: string): string | null {
  if (typeof o !== "object" || o === null) return null;
  const rec = o as Record<string, unknown>;
  const val = rec[key];
  return typeof val === "string" ? val : null;
}

function refHash(r: SongRef | null): string | null {
  return r ? readString(r, "hash") : null;
}

function refLabel(r: SongRef | null): string | null {
  return r ? readString(r, "name") ?? readString(r, "title") : null;
}

function soundLabel(p: KeyPart): string {
  if (p.bank) return BANK_NAME[p.bank] ?? String(p.bank);
  if (p.cut) return p.cut.label || "Son";
  return "Son";
}

function formatDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function mergeCuts(a: Cut[], b: Cut[]): Cut[] {
  const seen = new Set<string>();
  const out: Cut[] = [];
  for (const c of [...a, ...b]) {
    const k = `${c.kind}:${c.at}:${c.sec}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

function nextEmpty(
  mapSpots: [number, number][],
  parts: KeyPart[],
  from: number,
): number {
  for (let off = 1; off < mapSpots.length; off++) {
    const idx = (from + off) % mapSpots.length;
    const spot = mapSpots[idx];
    if (!spot) continue;
    const [lo, hi] = spot;
    if (!parts.some((p) => p.lo === lo && p.hi === hi)) return idx;
  }
  return -1;
}

export function KeyMapDesk({
  v,
  redo,
  tell,
  kept,
}: TabProps & { kept: () => void }) {
  void redo;

  const songsData = useSongs();
  const songs: readonly SongListItem[] = songsData?.songs ?? EMPTY_SONGS;

  const deckRef = refOf(v.activeDeck());
  const deckHash = refHash(deckRef);

  const [map, setMap] = useState<MapData>(() => {
    const loaded = loadMap(v.vst);
    return loaded ?? { layout: "two", spots: spots("two"), parts: [] };
  });
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [filling, setFilling] = useState(false);
  const [q, setQ] = useState("");
  const [chosen, setSel] = useState<Selected | null>(null), [opening, setOpening] = useState<Selected | null>(null);
  const [found, setFound] = useState<{ of: string; list: Cut[] } | null>(null);
  const [riffsBusy, setRiffsBusy] = useState(false);
  const [tab, setTab] = useState<CutKind>(() => CUT_KINDS[0]?.[0] ?? "riff");
  const [keepName, setKeepName] = useState("");

  const buildSeq = useRef(0);
  const stripRef = useRef<HTMLDivElement>(null);

  const locked = busy || filling;

  const orderedSongs = useMemo<SongListItem[]>(() => {
    const arr = [...songs];
    if (deckHash) {
      const i = arr.findIndex((s) => s.hash === deckHash);
      if (i > 0) {
        const picked = arr.splice(i, 1)[0];
        if (picked) arr.unshift(picked);
      }
    }
    return arr;
  }, [songs, deckHash]);

  const songNameByHash = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of songs) m.set(s.hash, s.name);
    return m;
  }, [songs]);

  const entries = useMemo<SongEntry[]>(() => {
    const out: SongEntry[] = [];
    const matched = deckHash
      ? orderedSongs.some((s) => s.hash === deckHash)
      : false;
    if (deckRef && !matched) {
      out.push({
        key: "deck",
        name: refLabel(deckRef) ?? "Morceau de la platine",
        ref: deckRef,
      });
    }
    for (const s of orderedSongs) {
      out.push({
        key: s.id,
        name: s.name,
        song: s,
        ref: deckHash && s.hash === deckHash ? deckRef ?? undefined : undefined,
      });
    }
    return out;
  }, [deckRef, deckHash, orderedSongs]);

  const filteredSongs = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries
      .filter((e) => !needle || e.name.toLowerCase().includes(needle))
      .slice(0, 60);
  }, [entries, q]);

  // the song shown: the one chosen, else the one on the deck, else the first of the list
  const first = deckHash ? undefined : orderedSongs[0];
  useEffect(() => {
    if (!first) return;
    let alive = true;
    songRef(first).then(
      (r) => { if (alive && r) setOpening({ ref: r, name: first.name, key: first.id }); },
      (e) => { if (alive) tell(errorText(e)); },
    );
    return () => { alive = false; };
  }, [first, tell]);
  const sel: Selected | null = chosen ?? (deckRef ? { ref: deckRef, name: refLabel(deckRef) ?? "Morceau de la platine", key: "deck" } : opening);

  const selRef = sel?.ref ?? null, selHash = selRef?.hash ?? "", refNow = useRef(selRef);
  useEffect(() => { refNow.current = selRef; });
  useEffect(() => {
    const ref = refNow.current;
    if (!selHash || !ref) return;
    let alive = true;
    cutsOf(ref).then(
      (list) => { if (alive) setFound({ of: selHash, list }); },
      (e) => { if (alive) { setFound({ of: selHash, list: [] }); tell(errorText(e)); } },
    );
    return () => { alive = false; };
  }, [selHash, tell]);
  const cuts = found?.of === selHash ? found.list : null, cutsBusy = !!selHash && !cuts;

  const persist = (data: MapData) => {
    try {
      saveMap(v.vst, {
        layout: data.layout,
        spots: data.spots,
        parts: data.parts,
      });
    } catch (e) {
      tell(errorText(e));
    }
  };

  const build = async (parts: KeyPart[], after?: () => void): Promise<void> => {
    const id = ++buildSeq.current;
    setBusy(true);
    try {
      const s = await buildMap(parts, v.bpm());
      if (id !== buildSeq.current) return;
      v.setSound(s);
      after?.();
    } catch (e) {
      if (id === buildSeq.current) tell(errorText(e));
    } finally {
      if (id === buildSeq.current) setBusy(false);
    }
  };

  const currentSpot =
    map.spots.length > 0 ? map.spots[Math.min(at, map.spots.length - 1)] : undefined;
  const currentPart = currentSpot
    ? map.parts.find((p) => p.lo === currentSpot[0] && p.hi === currentSpot[1])
    : undefined;

  const partSongName = (p: KeyPart): string => {
    const h = refHash(p.ref);
    return (h ? songNameByHash.get(h) : undefined) ?? refLabel(p.ref) ?? "Morceau";
  };

  const changeLayout = (layout: Layout) => {
    if (locked || layout === map.layout) return;
    const nextSpots = spots(layout);
    const sorted = [...map.parts].sort((a, b) => a.lo - b.lo);
    const keptParts = sorted
      .slice(0, nextSpots.length)
      .map((p, i) => {
        const spot = nextSpots[i];
        return spot ? { ...p, lo: spot[0], hi: spot[1] } : p;
      });
    const next: MapData = {
      layout,
      spots: nextSpots,
      parts: keptParts,
    };
    setMap(next);
    setAt((a) => Math.min(a, Math.max(0, nextSpots.length - 1)));
    persist(next);
    void build(keptParts);
  };

  const clearAll = () => {
    if (locked) return;
    const next: MapData = { ...map, parts: [] };
    setMap(next);
    setAt(0);
    persist(next);
    void build([]);
  };

  const place = (ref: SongRef, bank: BankKind | null, cut: Cut | null) => {
    if (locked || map.spots.length === 0) return;
    const i = clamp(at, 0, map.spots.length - 1);
    const spot = map.spots[i];
    if (!spot) return;
    const [lo, hi] = spot;
    const part: KeyPart = {
      lo,
      hi,
      ref,
      oct: 0,
      ...(bank ? { bank } : {}),
      ...(cut ? { cut } : {}),
    };
    const parts = [
      ...map.parts.filter((p) => !(p.lo === lo && p.hi === hi)),
      part,
    ].sort((a, b) => a.lo - b.lo);
    const next: MapData = { ...map, parts };
    setMap(next);
    persist(next);
    const mid = Math.round((lo + hi) / 2);
    void build(parts, () => {
      v.noteOn(mid, 0.85, 1.5);
      const empty = nextEmpty(next.spots, next.parts, i);
      if (empty >= 0) setAt(empty);
    });
  };

  const chooseSong = async (entry: SongEntry) => {
    if (locked) return;
    if (entry.ref) {
      setSel({ ref: entry.ref, name: entry.name, key: entry.key });
      return;
    }
    if (!entry.song) return;
    try {
      const r = await songRef(entry.song);
      if (!r) {
        tell("Morceau introuvable");
        return;
      }
      setSel({ ref: r, name: entry.name, key: entry.key });
    } catch (e) {
      tell(errorText(e));
    }
  };

  const searchRiffs = async () => {
    if (!sel || locked || riffsBusy) return;
    setRiffsBusy(true);
    try {
      const r = await findRiffs(sel.ref);
      setFound((was) => ({ of: selHash, list: mergeCuts(was?.of === selHash ? was.list : [], r) }));
      if (r.length === 0) tell("Aucun riff trouvé");
    } catch (e) {
      tell(errorText(e));
    } finally {
      setRiffsBusy(false);
    }
  };

  const shiftOct = (d: number) => {
    if (locked || !currentSpot || !currentPart) return;
    const [lo, hi] = currentSpot;
    const parts = map.parts.map((p) =>
      p.lo === lo && p.hi === hi ? { ...p, oct: (p.oct ?? 0) + d } : p,
    );
    const next: MapData = { ...map, parts };
    setMap(next);
    persist(next);
    void build(parts);
  };

  const playCurrent = () => {
    if (!currentSpot || !currentPart) return;
    const mid = Math.round((currentSpot[0] + currentSpot[1]) / 2);
    v.noteOn(mid, 0.85, 1.5);
  };

  const removeCurrent = () => {
    if (locked || !currentSpot || !currentPart) return;
    const [lo, hi] = currentSpot;
    const parts = map.parts.filter((p) => !(p.lo === lo && p.hi === hi));
    const next: MapData = { ...map, parts };
    setMap(next);
    persist(next);
    void build(parts);
  };

  const candidateRefs = async (limit: number): Promise<RefCandidate[]> => {
    const out: RefCandidate[] = [];
    const seen = new Set<string>();
    const add = (ref: SongRef | null, name: string, fallbackKey: string) => {
      if (!ref) return;
      const h = refHash(ref);
      const id = h ?? fallbackKey;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ ref, name, id });
    };

    if (deckRef) {
      add(deckRef, refLabel(deckRef) ?? "Morceau de la platine", "deck");
    }
    for (const s of orderedSongs) {
      if (out.length >= limit) break;
      if (deckHash && s.hash === deckHash) continue;
      if (seen.has(s.hash)) continue;
      try {
        const r = await songRef(s);
        add(r, s.name, s.id);
      } catch {
        /* skip */
      }
    }
    return out;
  };

  const fillAuto = async () => {
    if (locked) return;
    setFilling(true);
    try {
      if (map.layout === "keys") {
        const cand = await candidateRefs(6);
        if (cand.length === 0) {
          tell("Aucun morceau disponible");
          return;
        }
        const pools: { ref: SongRef; cuts: Cut[] }[] = [];
        for (const c of cand) {
          try {
            const list = await cutsOf(c.ref);
            const usable = [
              ...list.filter((x) => x.kind === "note"),
              ...list.filter((x) => x.kind !== "note"),
            ];
            if (usable.length > 0) pools.push({ ref: c.ref, cuts: usable });
          } catch {
            /* skip */
          }
        }
        if (pools.length === 0) {
          tell("Aucune coupe disponible");
          return;
        }
        const selected: { ref: SongRef; cut: Cut }[] = [];
        let round = 0;
        while (selected.length < 12) {
          let progressed = false;
          for (const pool of pools) {
            const cut = pool.cuts[round];
            if (cut) {
              selected.push({ ref: pool.ref, cut });
              progressed = true;
              if (selected.length >= 12) break;
            }
          }
          if (!progressed) break;
          round++;
        }
        if (selected.length === 0) {
          tell("Aucune coupe disponible");
          return;
        }
        const targetSpots = map.spots.slice(0, Math.min(12, map.spots.length));
        const parts: KeyPart[] = selected
          .slice(0, targetSpots.length)
          .map((s, i) => {
            const spot = targetSpots[i];
            return {
              lo: spot ? spot[0] : 0,
              hi: spot ? spot[1] : 0,
              ref: s.ref,
              cut: s.cut,
              oct: 0,
            };
          });
        const next: MapData = { ...map, parts };
        setMap(next);
        setAt(0);
        persist(next);
        await build(parts);
        return;
      }

      const need = map.spots.length;
      const cand = await candidateRefs(Math.max(8, need + 6));
      if (cand.length === 0) {
        tell("Aucun morceau disponible");
        return;
      }
      const cache = new Map<string, Cut[]>();
      const parts: KeyPart[] = [];
      let ci = 0;

      for (let si = 0; si < map.spots.length; si++) {
        const spot = map.spots[si];
        if (!spot) continue;
        const [lo, hi] = spot;
        const banks: BankKind[] =
          si === 0
            ? ["bass"]
            : si === map.spots.length - 1
              ? ["voice", "note"]
              : ["held", "note"];

        let placed = false;
        while (ci < cand.length && !placed) {
          const c = cand[ci];
          if (!c) break;
          ci++;

          let list = cache.get(c.id);
          if (!list) {
            try {
              list = await cutsOf(c.ref);
            } catch {
              list = [];
            }
            cache.set(c.id, list);
          }
          const safeList: Cut[] = list ?? [];
          for (const b of banks) {
            if (keysOf(bankCuts(safeList, b)) >= 3) {
              parts.push({ lo, hi, ref: c.ref, bank: b, oct: 0 });
              placed = true;
              break;
            }
          }
        }
      }

      if (parts.length === 0) {
        tell("Aucun son ne convient");
        return;
      }
      const sorted = parts.sort((a, b) => a.lo - b.lo);
      const next: MapData = { ...map, parts: sorted };
      setMap(next);
      setAt(0);
      persist(next);
      await build(sorted);
    } catch (e) {
      tell(errorText(e));
    } finally {
      setFilling(false);
    }
  };

  const onEdgeKey = (i: number, e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    if (locked) return;
    const cur = map.spots[i];
    const nxt = map.spots[i + 1];
    if (!cur || !nxt) return;
    const m = clamp(
      cur[1] + (e.key === "ArrowRight" ? 1 : -1),
      cur[0],
      nxt[1] - 1,
    );
    const res = moveEdge(map.parts, map.spots, i, m);
    const next: MapData = { ...map, parts: res.parts, spots: res.spots };
    setMap(next);
    persist(next);
    void build(res.parts);
  };

  const startDrag = (i: number, e: ReactPointerEvent<HTMLDivElement>) => {
    if (locked || e.button !== 0) return;
    const strip = stripRef.current;
    if (!strip) return;
    const rect = strip.getBoundingClientRect();
    if (rect.width <= 0) return;
    e.preventDefault();
    let latest: MapData = map;

    const move = (ev: PointerEvent) => {
      const cur = latest.spots[i];
      const nxt = latest.spots[i + 1];
      if (!cur || !nxt) return;
      const raw = Math.floor(((ev.clientX - rect.left) / rect.width) * 73) + 24;
      const m = clamp(raw, cur[0], nxt[1] - 1);
      const res = moveEdge(latest.parts, latest.spots, i, m);
      latest = { ...latest, parts: res.parts, spots: res.spots };
      setMap(latest);
    };

    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      persist(latest);
      void build(latest.parts);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const keepSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (locked || map.parts.length === 0) return;
    const ref = map.parts[0]?.ref ?? sel?.ref ?? deckRef;
    if (!ref) {
      tell("Choisis d'abord un son");
      return;
    }
    const name = keepName.trim() || "Clavier";
    try {
      await keepSound(name, { ref, map: map.parts, morphs: [] });
      kept();
      tell("Clavier gardé");
      setKeepName("");
    } catch (err) {
      tell(errorText(err));
    }
  };

  const bankRows = cuts
    ? BANKS.map((b) => ({
        bank: b,
        count: keysOf(bankCuts(cuts, b)),
      })).filter((r) => r.count >= 2)
    : [];

  const kindCuts = cuts
    ? cuts.filter((c) => c.kind === tab).slice(0, 24)
    : [];

  return (
    <div className="km-desk">
      <div className="km-row">
        <span className="km-label">Partage du clavier</span>
        {LAYOUTS.map(([layout, label]) => (
          <HwButton
            key={layout}
            label={label}
            title={label}
            on={map.layout === layout}
            disabled={locked}
            onClick={() => changeLayout(layout)}
          />
        ))}
        <HwButton
          label="Remplir tout seul"
          title="Remplir les zones avec des morceaux différents"
          disabled={locked}
          onClick={() => void fillAuto()}
        />
        <HwButton
          label="Vider"
          title="Retirer tous les sons du clavier"
          disabled={locked || map.parts.length === 0}
          onClick={clearAll}
        />
        {busy && <span className="km-busy">Lecture…</span>}
        {filling && <span className="km-busy">Remplissage…</span>}
      </div>

      <div
        ref={stripRef}
        className="km-strip"
        role="group"
        aria-label="Clavier de morceaux"
      >
        <div className="km-piano" aria-hidden="true" />
        {map.spots.map((spot, i) => {
          const [lo, hi] = spot;
          const part = map.parts.find((p) => p.lo === lo && p.hi === hi);
          const left = ((lo - 24) / 73) * 100;
          const width = ((hi - lo + 1) / 73) * 100;
          const hue = part ? hueOf(map.parts.indexOf(part)) : 210; // the colour its keys wear
          const style = {
            left: `${left}%`,
            width: `${width}%`,
            "--h": hue,
          } as unknown as CSSProperties;
          const isKeys = map.layout === "keys";
          return (
            <button
              key={`${map.layout}-${i}`}
              type="button"
              className={`km-spot${isKeys ? " km-spot-key" : ""}`}
              style={style}
              aria-pressed={at === i}
              disabled={locked}
              onClick={() => setAt(i)}
              title={
                isKeys
                  ? noteName(lo)
                  : part
                    ? `${partSongName(part)} — ${soundLabel(part)}`
                    : "Vide"
              }
            >
              {isKeys ? (
                <span className="km-spot-note">{noteName(lo)}</span>
              ) : part ? (
                <>
                  <span className="km-spot-n">{i + 1}</span>
                  <span className="km-spot-song">{partSongName(part)}</span>
                  <span className="km-spot-sound">{soundLabel(part)}</span>
                  <span className="km-spot-range">
                    {noteName(lo)} à {noteName(hi)}
                  </span>
                </>
              ) : (
                <span className="km-spot-empty">Vide : choisis un son</span>
              )}
            </button>
          );
        })}
        {map.layout !== "keys" &&
          map.spots.slice(0, -1).map((cur, i) => {
            const nxt = map.spots[i + 1];
            if (!nxt) return null;
            const left = ((cur[1] + 1 - 24) / 73) * 100;
            return (
              <div
                key={`edge-${i}`}
                className="km-edge"
                role="slider"
                tabIndex={0}
                aria-label={`Limite entre les zones ${i + 1} et ${i + 2}`}
                aria-valuemin={cur[0]}
                aria-valuemax={nxt[1] - 1}
                aria-valuenow={cur[1]}
                aria-valuetext={noteName(cur[1])}
                style={{ left: `${left}%` } as CSSProperties}
                onKeyDown={(e) => onEdgeKey(i, e)}
                onPointerDown={(e) => startDrag(i, e)}
              />
            );
          })}
      </div>

      <div className="km-cols">
        <section className="km-songs">
          <input
            className="km-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Chercher un morceau"
            aria-label="Chercher un morceau"
            disabled={locked}
          />
          <div className="km-song-list">
            {filteredSongs.length === 0 ? (
              <div className="km-empty">Aucun morceau</div>
            ) : (
              filteredSongs.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={`km-song${sel?.key === entry.key ? " is-on" : ""}`}
                  aria-pressed={sel?.key === entry.key}
                  disabled={locked}
                  onClick={() => void chooseSong(entry)}
                  title={entry.name}
                >
                  {entry.name}
                </button>
              ))
            )}
          </div>
        </section>

        <section className="km-sounds">
          {!sel ? (
            <div className="km-empty">Choisis un morceau à gauche.</div>
          ) : (
            <>
              <div className="km-sel">{sel.name}</div>
              {cutsBusy ? (
                <div className="km-empty">Chargement…</div>
              ) : cuts === null ? (
                <div className="km-empty">Aucune coupe</div>
              ) : (
                <>
                  {bankRows.length > 0 && (
                    <>
                      <div className="km-title">Tout l&apos;instrument</div>
                      <div className="km-banks">
                        {bankRows.map(({ bank, count }) => (
                          <button
                            key={bank}
                            type="button"
                            className="km-cut km-bank"
                            disabled={locked}
                            onClick={() => place(sel.ref, bank, null)}
                            title={`${BANK_NAME[bank] ?? bank} : ${count} notes`}
                          >
                            {BANK_NAME[bank] ?? bank} {count}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="km-tabs" role="tablist">
                    {CUT_KINDS.map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        role="tab"
                        aria-selected={tab === k}
                        className="km-tab"
                        disabled={locked}
                        onClick={() => setTab(k)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="km-cuts">
                    {kindCuts.length === 0 ? (
                      tab === "riff" ? (
                        <HwButton
                          label={riffsBusy ? "Recherche…" : "Chercher ses riffs"}
                          title="Analyser le morceau, environ une minute"
                          disabled={locked || riffsBusy || cutsBusy}
                          onClick={() => void searchRiffs()}
                        />
                      ) : (
                        <div className="km-empty">Aucune coupe</div>
                      )
                    ) : (
                      kindCuts.map((c, idx) => (
                        <button
                          key={`${c.kind}:${c.at}:${idx}`}
                          type="button"
                          className="km-cut"
                          disabled={locked}
                          onClick={() => place(sel.ref, null, c)}
                          title={c.label}
                        >
                          {c.label} {formatDur(c.sec)}
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>

      {currentPart && (
        <div className="km-row">
          <HwButton
            label="Octave −"
            title="Baisser d'une octave"
            disabled={locked}
            onClick={() => shiftOct(-1)}
          />
          <HwButton
            label="Octave +"
            title="Monter d'une octave"
            disabled={locked}
            onClick={() => shiftOct(1)}
          />
          <HwButton
            label="Écouter"
            title="Jouer le son choisi"
            disabled={locked}
            onClick={playCurrent}
          />
          <HwButton
            label="Retirer"
            title="Retirer le son de cette zone"
            disabled={locked}
            onClick={removeCurrent}
          />
        </div>
      )}

      <form className="km-keep" onSubmit={(e) => void keepSubmit(e)}>
        <input
          className="km-search"
          type="text"
          value={keepName}
          onChange={(e) => setKeepName(e.target.value)}
          placeholder="Nom du clavier"
          aria-label="Nom du clavier"
          disabled={locked}
        />
        <button
          type="submit"
          className="hw-btn"
          disabled={locked || map.parts.length === 0}
        >
          Garder ce clavier
        </button>
      </form>
    </div>
  );
}
