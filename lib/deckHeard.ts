export interface HeardDeck {
  playing: boolean;
  name: string;
  duration: number;
  coverArt: string;
  origin: { id: string; art?: string } | null;
}

export interface HeardSong {
  side: "A" | "B";
  id: string;
  name: string;
  art: string;
  dur: number;
}

function deckId(name: string, origin: HeardDeck["origin"]): string {
  return origin && origin.id ? origin.id : `deck:${name}`;
}

function deckSong(side: "A" | "B", d: HeardDeck): HeardSong | null {
  if (!d.name) return null;
  return {
    side,
    id: deckId(d.name, d.origin),
    name: d.name,
    art: d.coverArt || (d.origin && d.origin.art) || "",
    dur: Math.round(d.duration),
  };
}

function sameFields(a: HeardSong, b: HeardSong): boolean {
  return a.side === b.side && a.id === b.id && a.name === b.name && a.art === b.art && a.dur === Math.round(b.dur);
}

export function heardSide(
  a: { playing: boolean },
  b: { playing: boolean },
  crossfade: number,
  was: "A" | "B" | null
): "A" | "B" | null {
  if (a.playing && !b.playing) return "A";
  if (!a.playing && b.playing) return "B";
  if (!a.playing && !b.playing) return null;
  // both play
  if (crossfade < 0.45) return "A";
  if (crossfade > 0.55) return "B";
  if (was === "A" && a.playing) return "A";
  if (was === "B" && b.playing) return "B";
  return "A";
}

export function heardSong(
  a: HeardDeck,
  b: HeardDeck,
  crossfade: number,
  was: HeardSong | null
): HeardSong | null {
  const side = heardSide(a, b, crossfade, was ? was.side : null);
  if (side === null) {
    // pause: keep was if the same song is still loaded on that side
    if (!was) return null;
    const d = was.side === "A" ? a : b;
    if (!d.name) return null;
    const id = deckId(d.name, d.origin);
    if (id !== was.id && d.name !== was.name) return null;
    return was;
  }
  const song = deckSong(side, side === "A" ? a : b);
  if (!song) return null;
  if (was && sameFields(song, was)) return was;
  return song;
}

export function shownPlace(ids: readonly string[], cur: number, heard: HeardSong | null): number {
  if (!heard) return cur;
  if (ids[cur] === heard.id) return cur;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] === heard.id) {
      const d = Math.abs(i - cur);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return best;
}

export function selfTest(): void {
  const ok = (v: boolean, m: string): void => {
    if (!v) throw new Error(m);
  };
  const must = <T>(v: T | null, m: string): T => {
    if (v === null) throw new Error(m);
    return v;
  };
  const d = (
    playing: boolean,
    name: string,
    duration = 100,
    coverArt = "",
    origin: HeardDeck["origin"] = null
  ): HeardDeck => ({ playing, name, duration, coverArt, origin });

  // heardSide rules
  ok(heardSide(d(true, "A"), d(false, "B"), 0.5, null) === "A", "only A");
  ok(heardSide(d(false, "A"), d(true, "B"), 0.5, null) === "B", "only B");
  ok(heardSide(d(false, "A"), d(false, "B"), 0.5, "A") === null, "none");
  ok(heardSide(d(true, "A"), d(true, "B"), 0, "B") === "A", "fade 0");
  ok(heardSide(d(true, "A"), d(true, "B"), 1, "A") === "B", "fade 1");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.44, "B") === "A", "fade under 0.45");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.56, "A") === "B", "fade over 0.55");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.5, "A") === "A", "fade zone keeps A");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.5, "B") === "B", "fade zone keeps B");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.45, "B") === "B", "fade 0.45 keeps was");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.55, "A") === "A", "fade 0.55 keeps was");
  ok(heardSide(d(true, "A"), d(true, "B"), 0.5, null) === "A", "fade zone defaults A");

  // heardSong fields and defaults
  const a = d(true, "Alpha", 123.4, "coverA", { id: "origA", art: "artA" });
  const b = d(false, "Beta", 200.6, "", { id: "origB", art: "artB" });
  const sA = must(heardSong(a, b, 0, null), "song A");
  ok(sA.side === "A" && sA.id === "origA" && sA.name === "Alpha", "song A identity");
  ok(sA.art === "coverA" && sA.dur === 123, "song A art and rounded duration");

  const sB = must(
    heardSong(d(false, "Alpha"), d(true, "Beta", 200.6, "cB", null), 0, null),
    "song B"
  );
  ok(sB.side === "B" && sB.id === "deck:Beta" && sB.art === "cB" && sB.dur === 201, "song B defaults");

  const sArt = must(
    heardSong(d(true, "Art", 10, "", { id: "i", art: "oa" }), d(false, "x"), 0, null),
    "origin art"
  );
  ok(sArt.id === "i" && sArt.art === "oa", "origin art fallback");

  const sPlain = must(heardSong(d(true, "Plain", 10, "", null), d(false, "x"), 0, null), "plain");
  ok(sPlain.id === "deck:Plain" && sPlain.art === "", "deck id and empty art");

  const sEmpty = must(
    heardSong(d(true, "Empty", 10, "", { id: "", art: "" }), d(false, "x"), 0, null),
    "empty origin"
  );
  ok(sEmpty.id === "deck:Empty", "empty origin id falls back");

  ok(heardSong(d(true, "", 10), d(false, "Beta"), 0, null) === null, "deck without name");

  // same object when unchanged
  ok(heardSong(a, b, 0, sA) === sA, "same object unchanged");
  ok(heardSong({ ...a, duration: 123.2 }, b, 0, sA) === sA, "same object rounded duration");
  const changedDur = must(heardSong({ ...a, duration: 124 }, b, 0, sA), "changed duration");
  ok(changedDur !== sA && changedDur.dur === 124, "new object on duration change");
  const changedArt = must(heardSong({ ...a, coverArt: "other" }, b, 0, sA), "changed art");
  ok(changedArt !== sA && changedArt.art === "other", "new object on art change");

  // crossfade side changes
  const bothA = d(true, "A song", 10);
  const bothB = d(true, "B song", 20);
  const wasA = must(heardSong(bothA, bothB, 0.2, null), "both A");
  const wasB = must(heardSong(bothA, bothB, 0.8, null), "both B");
  ok(heardSong(bothA, bothB, 0.5, wasA) === wasA, "crossfade zone keeps A object");
  ok(heardSong(bothA, bothB, 0.5, wasB) === wasB, "crossfade zone keeps B object");
  const switched = must(heardSong(bothA, bothB, 0.8, wasA), "switched B");
  ok(switched.side === "B" && switched !== wasA, "crossfade switches side");

  // pause behavior
  const pausedA = { ...a, playing: false };
  const pausedB = { ...b, playing: false };
  ok(heardSong(pausedA, pausedB, 0.5, sA) === sA, "pause keeps was");
  ok(
    heardSong({ ...pausedA, origin: { id: "new", art: "" } }, pausedB, 0.5, sA) === sA,
    "pause same name"
  );
  ok(
    heardSong({ ...pausedA, name: "Renamed", origin: { id: "origA", art: "" } }, pausedB, 0.5, sA) === sA,
    "pause same id"
  );
  ok(
    heardSong({ ...pausedA, name: "Other", origin: { id: "other", art: "" } }, pausedB, 0.5, sA) === null,
    "pause other song"
  );
  ok(
    heardSong(
      { ...pausedA, name: "Zed", origin: null },
      { ...pausedB, name: "Alpha", origin: null },
      0.5,
      sA
    ) === null,
    "pause checks was side"
  );
  ok(heardSong({ ...pausedA, name: "" }, pausedB, 0.5, sA) === null, "pause no name");

  // shownPlace rules
  const song = (id: string): HeardSong => ({ side: "A", id, name: id, art: "", dur: 1 });
  ok(shownPlace(["a", "b", "c"], 1, null) === 1, "nothing heard keeps cur");
  ok(shownPlace(["a", "b", "c"], 1, song("b")) === 1, "cur holds heard");
  ok(shownPlace(["a", "b", "c", "d"], 0, song("c")) === 2, "nearest index");
  ok(shownPlace(["a", "b", "c"], 2, song("z")) === -1, "missing gives -1");
  ok(shownPlace([], 0, song("z")) === -1, "empty list missing");
  ok(shownPlace([], 3, null) === 3, "empty list no heard");
  ok(shownPlace(["x", "a", "b", "c", "x", "y"], 5, song("x")) === 4, "song twice nearest");
  ok(shownPlace(["x", "a", "b", "c", "x", "y"], 0, song("x")) === 0, "cur duplicate");
}
