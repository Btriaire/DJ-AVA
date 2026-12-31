import type { SetLook } from "./setLook";
import type { VideoMeta } from "@/lib/videoMeta";
import type { DjOptions, MixStep } from "@/lib/mixPlan";
import type { QualityLevel } from "@/lib/quality";
// Persistent media library for the DJ app.
// - Track/playlist metadata lives in localStorage (small, synchronous).
// - The actual audio for imported files lives in IndexedDB (blobs, survives reload).
import { DeckSettings } from "./audio/Deck";

export type TrackSource = "local" | "youtube" | "audius" | "soundcloud" | "deezer" | "spotify";

export interface LibTrack {
  id: string;
  name: string;
  source: TrackSource;
  url?: string; // youtube / audius stream or page link
  deck: "A" | "B" | null; // which deck this single is filed under
  fxA?: DeckSettings; // captured FX snapshot for deck A
  fxB?: DeckSettings; // captured FX snapshot for deck B
  art?: string; // cover/poster: remote URL (audius/yt) or small data-URL thumbnail (local ID3)
  stemHash?: string; // content hash of the audio; if its stems are cached server-side, badge it
  durationSec?: number; // track length — lets a set be built by ear-length, not guesswork
  bpm?: number; // tempo captured from the source search result (Audius/YouTube), if any
  bpmEstimated?: boolean; // true when bpm came from the server analysis (lib/analyze.ts), not the source
  later?: boolean; // marked "to play later" from a search result, to prepare its stems in batch
  theme?: string; // free-text theme (e.g. "warm-up", "peak") used to classify and filter
  group?: string; // free-text group / label / family of records (e.g. "Detroit", "Berlin")
  bpmConfidence?: number; // 0..1 confidence of the estimated bpm
  camelot?: string; // key in Camelot notation, from the server analysis
  abr?: number; // audio bitrate in kbps (yt-dlp for youtube, file size / duration for local files)
  quality?: QualityLevel; // HQ / STD / LQ, from abr — see lib/quality.ts
  meta?: VideoMeta; // parsed video description / yt-dlp metadata (label, format, tracklist…), shown in the details block
  height?: number; // video height in pixels (720, 1080, 2160…) from yt-dlp, for the video quality filter
  addedAt: number;
  stars?: number; // 1..5, the DJ's own mark
  tags?: string[]; // free words, several per song (lib/smartCollections.ts)
  notes?: string; // DJ personal cue/mix notes edited in Préparation
  cues?: { id: string; timeSec: number; label: string; color: string }[]; // Interactive Hot Cues saved in Préparation
  plays?: number; // times really played on a deck (lib/playCount.ts)
  lastPlayed?: number;
}

export type TransitionType = "fade" | "cut" | "smooth" | "filter" | "highpass" | "loop" | "echo" | "wash" | "brake" | "reverse" | "dub" | "flanger" | "gate" | "noise" | "roll" | "eq" | "drop" | "perso1" | "perso2" | "perso3" | "perso4";

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  posterLook?: string; // the cover was drawn by lib/setPoster.ts with this look: it is redrawn when the set is renamed
  posterLine?: string; // the line under the name on a drawn poster (date, place)
  transitionSec?: number; // crossfade length (s) used between tracks when this set auto-mixes
  transitionType?: TransitionType; // crossfade curve/style — see TRANSITION_TYPES in MediaLibrary
  preloadSec?: number; // seconds before a track ends to start warming the next one (fewer gaps)
  mixPlan?: MixStep[]; // how to go from each song to the next (lib/mixPlan.ts), followed by the relay when dj.auto is not false
  dj?: DjOptions; // the DJ options this set was prepared with
  cover?: string; // the set's own picture (small JPEG data URL); the mosaic of its tracks when absent
  shelf?: string; // where it is put away on the page of the sets (lib/setShelf.ts)
  pinned?: boolean;
  from?: string; // the collection it was made from: songs that join it later are offered
  left?: string[]; // songs of that collection the DJ does not want here
  look?: SetLook; // its colour, its generated cover, its title on the cover (lib/setLook.ts)
}

export interface LibraryData {
  tracks: LibTrack[];
  playlists: Playlist[];
}

const LS_KEY = "djsynth.library.v1"; // full library (tracks + playlists)
const LS_PL_KEY = "djsynth.playlists.v1"; // playlists ONLY — tiny, quota-safe mirror
const DB_NAME = "djsynth";
const STORE = "audio";

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// No set without a title: one that has just been named waits here, in memory, until its first title; it is never stored nor listed.
let waiting: Playlist | null = null;
export const filled = (d: LibraryData): LibraryData => (d.playlists.every((p) => p.trackIds?.length) ? d : { ...d, playlists: d.playlists.filter((p) => p.trackIds?.length) });

export function loadLibrary(withWaiting = false): LibraryData { // withWaiting: for the page where the set is being filled
  if (typeof window === "undefined") return { tracks: [], playlists: [] };
  let tracks: LibTrack[] = [];
  let playlists: Playlist[] = [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw) as LibraryData;
      tracks = d.tracks ?? [];
      playlists = d.playlists ?? []; // legacy: playlists used to live only here
    }
  } catch {
    /* corrupt main blob — fall through, playlists may still be in their own key */
  }
  // The dedicated playlists key (written first, never starved by the quota)
  // wins if present, so playlists survive even when the heavy track blob can't.
  try {
    const rawPl = localStorage.getItem(LS_PL_KEY);
    if (rawPl) {
      const pl = JSON.parse(rawPl) as Playlist[];
      if (Array.isArray(pl)) playlists = pl;
    }
  } catch {
    /* keep whatever we recovered from the main blob */
  }
  playlists = playlists.filter((p) => p.trackIds?.length);
  if (withWaiting && waiting && !playlists.some((p) => p.id === waiting!.id)) playlists.push(waiting);
  return { tracks, playlists };
}

let lastSaveSlim = false;
export function wasLastSaveSlim(): boolean {
  return lastSaveSlim;
}

// Returns true on success. Playlists are tiny ({id,name,trackIds[]}) and are
// saved to their OWN key FIRST, so they always survive even if the heavy
// track/cover-art blob blows the localStorage quota. The full library is then
// written; on quota failure we retry once WITHOUT the heavy cover-art data-URLs
// (the only large field) so the essential metadata — including a deletion —
// still persists.
// ---- the bin: sets that disappear from the library (deleted, or lost to a bug) are kept for recovery --------------
const LS_TRASH_KEY = "djsynth.playlists.trash.v1";
export interface TrashEntry {
  at: number;
  playlists: Playlist[]; // the whole list of sets as it was before it shrank
}

export function loadPlaylistTrash(): TrashEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(LS_TRASH_KEY) ?? "[]") as TrashEntry[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// before a save that makes the list of sets shorter, the previous list goes into the bin (the last 6 are kept)
function keepShrunkPlaylists(next: Playlist[]) {
  try {
    const prev = JSON.parse(localStorage.getItem(LS_PL_KEY) ?? "[]") as Playlist[];
    if (!Array.isArray(prev) || prev.length === 0) return;
    const gone = prev.filter((p) => !next.some((n) => n.id === p.id));
    if (gone.length === 0) return;
    const trash = [{ at: Date.now(), playlists: prev }, ...loadPlaylistTrash()].slice(0, 6);
    localStorage.setItem(LS_TRASH_KEY, JSON.stringify(trash));
  } catch {
    // the bin is a convenience: never block a save for it
  }
}

export const LIBRARY_EVENT = "djsynth:library"; // a background job wrote to the library: the views that keep a copy read it again
// one song changed, on what is stored now: the views and the background jobs write to the same library
export function patchTrack(id: string, patch: Partial<LibTrack>): boolean {
  const lib = loadLibrary();
  const ok = saveLibrary({ ...lib, tracks: lib.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  if (ok) window.dispatchEvent(new Event(LIBRARY_EVENT));
  return ok;
}

export function saveLibrary(all: LibraryData, withWaiting = false): boolean {
  if (typeof window === "undefined") return false;
  if (withWaiting) waiting = all.playlists.findLast((p) => !p.trackIds?.length) ?? null;
  else if (all.playlists.some((p) => p.id === waiting?.id && p.trackIds?.length)) waiting = null;
  const data = filled(all);
  keepShrunkPlaylists(data.playlists);
  // 1. playlists first, in their own minuscule key — quota-safe.
  let plOk = true;
  try {
    localStorage.setItem(LS_PL_KEY, JSON.stringify(data.playlists));
  } catch {
    plOk = false;
  }
  // 2. the full library (tracks carry the heavy cover-art).
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
    lastSaveSlim = false;
    return true;
  } catch {
    try {
      const slim: LibraryData = {
        ...data,
        tracks: data.tracks.map((t) =>
          t.art && t.art.startsWith("data:") ? { ...t, art: undefined } : t
        ),
      };
      localStorage.setItem(LS_KEY, JSON.stringify(slim));
      lastSaveSlim = true;
      return true;
    } catch {
      // Even slim tracks won't fit — but the playlists are safe in their own
      // key, so don't raise the scary "save failed" warning for that case.
      return plOk;
    }
  }
}

// --- IndexedDB blob store -------------------------------------------------
// Open the DB at a given version (or the current one when omitted). Always
// (re)creates our object store inside the upgrade transaction.
function rawOpen(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req =
      version === undefined ? indexedDB.open(DB_NAME) : indexedDB.open(DB_NAME, version);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () =>
      reject(new Error("IndexedDB bloqué — ferme les autres onglets de l'app puis recharge"));
  });
}

// Self-healing open: works regardless of the on-disk version. A stale "djsynth"
// created by an earlier build may exist WITHOUT our object store; if so we
// re-open at version+1 to trigger an upgrade that creates the store. This avoids
// VersionError (hardcoding a lower version than the existing DB) entirely.
async function openDB(): Promise<IDBDatabase> {
  let db = await rawOpen();
  if (!db.objectStoreNames.contains(STORE)) {
    const next = db.version + 1;
    db.close();
    db = await rawOpen(next);
  }
  return db;
}

export async function idbPutBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function idbGetBlob(id: string): Promise<Blob | null> {
  const db = await openDB();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const r = tx.objectStore(STORE).get(id);
      r.onsuccess = () => resolve((r.result as Blob) ?? null);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}

// --- cover art -----------------------------------------------------------
// Pull the embedded picture from an MP3's ID3v2 tag (APIC frame) and downscale
// it to a tiny JPEG data-URL so it can live in localStorage without blowing the
// quota. Returns null when there's no tag / no picture / not in the browser.
// the sound of a song of the library, wherever it comes from
export async function trackBytes(t: LibTrack): Promise<ArrayBuffer> {
  if (t.source === "local") {
    const blob = await idbGetBlob(t.id);
    if (!blob) throw new Error("Morceau local introuvable");
    return blob.arrayBuffer();
  }
  const r = await fetch(`/api/${t.source}/stream?id=${encodeURIComponent(t.url ?? "")}`);
  if (!r.ok) throw new Error("Téléchargement impossible");
  return r.arrayBuffer();
}

export async function extractCover(file: File): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const head = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null; // "ID3"
    const buf = new Uint8Array(await file.arrayBuffer());
    const ver = buf[3]; // major version (3 or 4)
    const syncsafe = (a: number, b: number, c: number, d: number) =>
      (a << 21) | (b << 14) | (c << 7) | d;
    const tagSize = syncsafe(buf[6], buf[7], buf[8], buf[9]);
    let i = 10;
    const end = Math.min(10 + tagSize, buf.length);
    while (i + 10 <= end) {
      const id = String.fromCharCode(buf[i], buf[i + 1], buf[i + 2], buf[i + 3]);
      if (id === "\0\0\0\0") break;
      const size =
        ver >= 4
          ? syncsafe(buf[i + 4], buf[i + 5], buf[i + 6], buf[i + 7])
          : (buf[i + 4] << 24) | (buf[i + 5] << 16) | (buf[i + 6] << 8) | buf[i + 7];
      const dataStart = i + 10;
      if (size <= 0 || dataStart + size > buf.length) break;
      if (id === "APIC") {
        let p = dataStart + 1; // skip text-encoding byte
        while (p < dataStart + size && buf[p] !== 0) p++; // MIME (null-terminated)
        const mime = String.fromCharCode(...buf.slice(dataStart + 1, p)) || "image/jpeg";
        p++; // null
        p++; // picture type
        while (p < dataStart + size && buf[p] !== 0) p++; // description (null-terminated)
        p++; // null
        const pic = buf.slice(p, dataStart + size);
        const blob = new Blob([pic], { type: mime });
        return await thumbnail(blob);
      }
      i = dataStart + size;
    }
    return null;
  } catch {
    return null;
  }
}

// draw a Blob image onto a 120px canvas and return a compact JPEG data-URL
function thumbnail(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const size = 120;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        return resolve(null);
      }
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export async function addLocalTrack(
  blob: Blob,
  name: string,
  extra: Partial<LibTrack> = {}
): Promise<LibTrack> {
  const track: LibTrack = { id: uid(), name, source: "local", deck: null, addedAt: Date.now(), ...extra };
  await idbPutBlob(track.id, blob);
  const data = loadLibrary();
  data.tracks = [track, ...data.tracks];
  if (!saveLibrary(data)) {
    await idbDelBlob(track.id);
    throw new Error("stockage navigateur plein");
  }
  return track;
}

export async function idbListBlobIds(): Promise<string[]> {
  const db = await openDB();
  try {
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const r = tx.objectStore(STORE).getAllKeys();
      r.onsuccess = () => resolve(r.result as string[]);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}

export interface LibraryAudit {
  missing: LibTrack[];
  orphans: string[];
}

export async function auditLibrary(tracks: LibTrack[]): Promise<LibraryAudit> {
  const storedIds = await idbListBlobIds();
  const localTracks = tracks.filter((t) => t.source === "local");
  const missing: LibTrack[] = [];
  const orphans: string[] = [];

  const storedIdsSet = new Set(storedIds);
  for (const track of localTracks) {
    if (!storedIdsSet.has(track.id)) {
      missing.push(track);
    }
  }

  const trackIdsSet = new Set(localTracks.map((t) => t.id));
  for (const id of storedIds) {
    if (!id.includes("__") && !trackIdsSet.has(id)) { // "x__y": kept by a module (synth and scratch sounds, saved session), not a song
      orphans.push(id);
    }
  }

  return { missing, orphans };
}

export async function removeOrphanBlobs(ids: string[]): Promise<void> {
  for (const id of ids) {
    await idbDelBlob(id);
  }
}

export async function storageUsage(): Promise<{ usedMb: number; quotaMb: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage, quota } = await navigator.storage.estimate();
  if (usage === undefined || quota === undefined) return null;
  const toMb = (bytes: number) => bytes / (1024 * 1024);
  return { usedMb: toMb(usage), quotaMb: toMb(quota) };
}

export async function idbDelBlob(id: string): Promise<void> {

  const db = await openDB();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}
