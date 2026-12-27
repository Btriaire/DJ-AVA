import type { LibTrack } from "./library";

/**
 * Vérifie si deux clés Camelot sont harmoniquement compatibles.
 * @param a Clé Camelot du premier titre (ex: "8A")
 * @param b Clé Camelot du second titre (ex: "8B")
 * @returns true si compatible ou si une clé est absente
 */
export function isHarmonicCamelot(a?: string, b?: string): boolean {
  if (!a || !b) return true;

  const parseKey = (key: string): { num: number; letter: string } | null => {
    const match = key.match(/^(\d{1,2})([AB])$/);
    if (!match) return null;
    const num = parseInt(match[1], 10);
    if (num < 1 || num > 12) return null;
    return { num, letter: match[2] };
  };

  const keyA = parseKey(a);
  const keyB = parseKey(b);

  if (!keyA || !keyB) return false;

  // Identiques
  if (keyA.num === keyB.num && keyA.letter === keyB.letter) return true;

  // Relatives (même chiffre, lettre différente)
  if (keyA.num === keyB.num && keyA.letter !== keyB.letter) return true;

  // Voisines ±1 avec même lettre (avec wrap 12 <-> 1)
  if (keyA.letter === keyB.letter) {
    const diff = Math.abs(keyA.num - keyB.num);
    if (diff === 1 || diff === 11) return true;
  }

  return false;
}

/**
 * Vérifie si deux BPM sont compatibles.
 * @param refBpm BPM de référence
 * @param candBpm BPM du candidat
 * @param maxPct Tolérance maximale en pourcentage (défaut 6%)
 * @returns true si compatible ou si un BPM est absent/invalid
 */
export function isBpmCompat(refBpm?: number, candBpm?: number, maxPct = 0.06): boolean {
  if (!refBpm || refBpm <= 0 || !candBpm || candBpm <= 0) return true;

  const diff = Math.abs(refBpm - candBpm);
  const threshold = refBpm * maxPct;

  // BPM direct
  if (diff <= threshold) return true;

  // Demi-tempo
  const halfRef = refBpm / 2;
  if (Math.abs(candBpm - halfRef) <= halfRef * maxPct) return true;

  // Double-tempo
  const doubleRef = refBpm * 2;
  if (Math.abs(candBpm - doubleRef) <= doubleRef * maxPct) return true;

  return false;
}

/**
 * Vérifie la compatibilité complète entre deux titres.
 * @param ref Titre de référence
 * @param cand Titre candidat
 * @returns true si BPM et Camelot sont compatibles
 */
export function isTrackCompat(
  ref: { bpm?: number; camelot?: string },
  cand: { bpm?: number; camelot?: string }
): boolean {
  return isBpmCompat(ref.bpm, cand.bpm) && isHarmonicCamelot(ref.camelot, cand.camelot);
}

/**
 * Calcule un score de compatibilité (0-100).
 * @param ref Titre de référence
 * @param cand Titre candidat
 * @returns Score de compatibilité
 */
export function compatScore(
  ref: { bpm?: number; camelot?: string },
  cand: { bpm?: number; camelot?: string }
): number {
  let score = 0;

  // Score Camelot
  if (ref.camelot && cand.camelot) {
    const parseKey = (key: string): { num: number; letter: string } | null => {
      const match = key.match(/^(\d{1,2})([AB])$/);
      if (!match) return null;
      const num = parseInt(match[1], 10);
      if (num < 1 || num > 12) return null;
      return { num, letter: match[2] };
    };

    const keyA = parseKey(ref.camelot);
    const keyB = parseKey(cand.camelot);

    if (keyA && keyB) {
      if (keyA.num === keyB.num && keyA.letter === keyB.letter) {
        score += 40; // Clé exacte
      } else if (keyA.num === keyB.num) {
        score += 28; // Relative
      } else if (keyA.letter === keyB.letter) {
        const diff = Math.abs(keyA.num - keyB.num);
        if (diff === 1 || diff === 11) {
          score += 28; // Voisine
        }
      }
    }
  }

  // Score BPM
  if (ref.bpm && ref.bpm > 0 && cand.bpm && cand.bpm > 0) {
    const diff = Math.abs(ref.bpm - cand.bpm);
    const threshold = ref.bpm * 0.06;

    if (diff <= threshold) {
      // Très proche : score proportionnel à la proximité
      const proximity = 1 - (diff / threshold);
      score += Math.round(60 * proximity);
    } else {
      // Vérifier demi/double tempo
      const halfRef = ref.bpm / 2;
      const doubleRef = ref.bpm * 2;
      const halfDiff = Math.abs(cand.bpm - halfRef);
      const doubleDiff = Math.abs(cand.bpm - doubleRef);
      const halfThreshold = halfRef * 0.06;
      const doubleThreshold = doubleRef * 0.06;

      if (halfDiff <= halfThreshold) {
        const proximity = 1 - (halfDiff / halfThreshold);
        score += Math.round(60 * proximity);
      } else if (doubleDiff <= doubleThreshold) {
        const proximity = 1 - (doubleDiff / doubleThreshold);
        score += Math.round(60 * proximity);
      }
    }
  }

  return Math.min(100, score);
}

/**
 * Calcule les offsets cumulés pour chaque morceau dans le set.
 * @param tracks Liste des morceaux avec durée
 * @param overlapSec Durée de chevauchement entre morceaux
 * @returns Tableau des instants de départ en secondes
 */
export function cumulativeOffsets(
  tracks: Pick<LibTrack, "durationSec">[],
  overlapSec = 0
): number[] {
  const offsets: number[] = [];
  let current = 0;

  for (let i = 0; i < tracks.length; i++) {
    offsets.push(current);
    if (i < tracks.length - 1) {
      current += Math.max(0, (tracks[i].durationSec ?? 0) - overlapSec);
    }
  }

  return offsets;
}

/**
 * Formate une tracklist texte propre.
 * @param setName Nom du set
 * @param tracks Liste des morceaux
 * @param overlapSec Durée de chevauchement entre morceaux
 * @returns String formatée
 */
export function formatTracklist(
  setName: string,
  tracks: Pick<LibTrack, "name" | "bpm" | "camelot" | "durationSec">[],
  overlapSec = 0
): string {
  const offsets = cumulativeOffsets(tracks, overlapSec);

  const formatTime = (sec: number): string => {
    const totalSec = Math.floor(sec);
    const min = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(min).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const formatDuration = (sec: number): string => {
    const totalSec = Math.floor(sec);
    const min = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(min).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Calculer la durée totale
  let totalDuration = 0;
  for (let i = 0; i < tracks.length; i++) {
    totalDuration += tracks[i].durationSec ?? 0;
    if (i < tracks.length - 1) {
      totalDuration -= overlapSec;
    }
  }
  if (totalDuration < 0) totalDuration = 0;

  const lines: string[] = [
    `${setName} (${tracks.length} titres · ${formatDuration(totalDuration)})`,
    "=".repeat(Math.min(60, Math.max(24, setName.length + 18))),
  ];
  tracks.forEach((t, i) => {
    const num = String(i + 1).padStart(2, "0");
    const at = formatTime(offsets[i] ?? 0);
    const meta = [t.bpm ? `${Math.round(t.bpm)} BPM` : "", t.camelot ?? ""].filter(Boolean).join(" · ");
    const dur = t.durationSec ? ` (${formatDuration(t.durationSec)})` : "";
    lines.push(`${num}. [${at}] ${t.name}${meta ? ` — ${meta}` : ""}${dur}`);
  });
  return lines.join("\n");
}

export function pickChainedCompatible(
  seed: Pick<LibTrack, "id" | "bpm" | "camelot">,
  library: LibTrack[],
  usedIds: ReadonlySet<string>,
  count = 3
): LibTrack[] {
  const picked: LibTrack[] = [];
  let current = seed;
  const seen = new Set(usedIds);
  for (let i = 0; i < count; i++) {
    const candidates = library.filter((t) => !seen.has(t.id));
    if (!candidates.length) break;
    const compat = candidates.filter((t) => isTrackCompat(current, t));
    const pool = compat.length ? compat : candidates;
    const sorted = [...pool].sort((a, b) => {
      const s = compatScore(current, b) - compatScore(current, a);
      if (s !== 0) return s;
      const aKnown = a.bpm != null && a.camelot != null ? 1 : 0;
      const bKnown = b.bpm != null && b.camelot != null ? 1 : 0;
      return bKnown - aKnown;
    });
    const best = sorted[0];
    if (!compat.length && compatScore(current, best) <= 0) break;
    picked.push(best);
    seen.add(best.id);
    current = best;
  }
  return picked;
}

export function buildStarterSet(library: LibTrack[], count = 6): LibTrack[] {
  if (!library.length) return [];
  const scored = library
    .map((t) => ({
      t,
      neighbors: library.filter((o) => o.id !== t.id && isTrackCompat(t, o)).length,
      known: t.bpm != null && t.camelot != null ? 1 : 0,
    }))
    .sort((a, b) => b.neighbors - a.neighbors || b.known - a.known);
  const seed = scored[0].t;
  return [seed, ...pickChainedCompatible(seed, library, new Set([seed.id]), count - 1)];
}

export function selfTest(): void {
  const is = (ok: boolean, m: string) => {
    if (!ok) throw new Error("setCompat " + m);
  };
  is(isHarmonicCamelot("8A", "8A"), "exact");
  is(isHarmonicCamelot("12A", "1A"), "wrap 12A-1A");
  is(isHarmonicCamelot("8A", "8B"), "relative");
  is(!isHarmonicCamelot("8A", "3A"), "clash 8A-3A");
  is(isBpmCompat(124, 128), "bpm close");
  is(!isBpmCompat(124, 150), "bpm far");
  is(isBpmCompat(70, 140), "half/double");
  is(isTrackCompat({ bpm: 124, camelot: "8A" }, { bpm: 126, camelot: "9A" }), "track compat");
  const off = cumulativeOffsets([{ durationSec: 200 }, { durationSec: 180 }, { durationSec: 210 }], 10);
  is(off[0] === 0 && off[1] === 190 && off[2] === 360, `offsets ${off.join(",")}`);
  const txt = formatTracklist("Club Set", [{ name: "Track A", bpm: 124, camelot: "8A", durationSec: 200 }, { name: "Track B", bpm: 126, camelot: "9A", durationSec: 180 }], 10);
  is(txt.includes("01. [00:00] Track A") && txt.includes("02. [03:10] Track B"), "tracklist");

  const mk = (id: string, bpm: number, camelot: string): LibTrack => ({ id, name: id, addedAt: 0, bpm, camelot, durationSec: 180 } as LibTrack);
  const lib = [mk("a", 124, "8A"), mk("b", 126, "9A"), mk("c", 128, "10A"), mk("d", 174, "3B")];
  const chain = pickChainedCompatible(lib[0], lib, new Set(["a"]), 2);
  is(chain.length === 2 && chain[0].id === "b" && chain[1].id === "c", "pickChainedCompatible");
  const starter = buildStarterSet(lib, 3);
  is(starter.length === 3 && !starter.some((t) => t.id === "d"), "buildStarterSet avoids incompatible");
}
