import type { SoundMeta } from "./soundBank";

// IndexedDB persistence for the sound bank.
// Every exported function is defensive: it resolves to null, [] or false and never rejects.

const DB_NAME = "ruche-palama-sound-bank";
const DB_VERSION = 1;
const META_STORE = "metas";
const WAV_STORE = "waves";

interface WavRecord {
  id: string;
  wav: ArrayBuffer;
}

let databasePromise: Promise<IDBDatabase | null> | null = null;

function indexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) {
    return databasePromise;
  }
  if (!indexedDbAvailable()) {
    databasePromise = Promise.resolve(null);
    return databasePromise;
  }
  const opening = new Promise<IDBDatabase | null>((resolve) => {
    const start = (): IDBOpenDBRequest | null => {
      try {
        return indexedDB.open(DB_NAME, DB_VERSION);
      } catch {
        return null;
      }
    };
    const request = start();
    if (!request) {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(WAV_STORE)) {
        db.createObjectStore(WAV_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      databasePromise = null;
      resolve(null);
    };
    request.onblocked = () => {
      databasePromise = null;
      resolve(null);
    };
  });
  databasePromise = opening;
  return opening;
}

function requestValue(request: IDBRequest<unknown>): Promise<unknown> {
  return new Promise<unknown>((resolve) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      resolve(null);
    };
  });
}

function transactionResult(tx: IDBTransaction): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    tx.oncomplete = () => {
      resolve(true);
    };
    tx.onabort = () => {
      resolve(false);
    };
    tx.onerror = () => {
      resolve(false);
    };
  });
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function isSoundMeta(value: unknown): value is SoundMeta {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<Record<keyof SoundMeta, unknown>>;
  if (typeof candidate.id !== "string" || candidate.id.length === 0) {
    return false;
  }
  if (typeof candidate.name !== "string") {
    return false;
  }
  if (candidate.kind !== "loop" && candidate.kind !== "shot") {
    return false;
  }
  if (typeof candidate.stem !== "string") {
    return false;
  }
  if (typeof candidate.bars !== "number" || !Number.isFinite(candidate.bars)) {
    return false;
  }
  if (typeof candidate.bpm !== "number" || !Number.isFinite(candidate.bpm)) {
    return false;
  }
  if (typeof candidate.sampleRate !== "number" || !Number.isFinite(candidate.sampleRate)) {
    return false;
  }
  if (typeof candidate.channels !== "number" || !Number.isFinite(candidate.channels)) {
    return false;
  }
  if (typeof candidate.seconds !== "number" || !Number.isFinite(candidate.seconds)) {
    return false;
  }
  if (typeof candidate.keepPitch !== "boolean") {
    return false;
  }
  if (!Array.isArray(candidate.tags)) {
    return false;
  }
  const tags: unknown[] = candidate.tags;
  for (const tag of tags) {
    if (typeof tag !== "string") {
      return false;
    }
  }
  return typeof candidate.createdAt === "number" && Number.isFinite(candidate.createdAt);
}

// Builds a plain, cloneable record so unexpected runtime objects cannot break the write.
function toStoredMeta(meta: SoundMeta): SoundMeta {
  const tags: string[] = [];
  if (Array.isArray(meta.tags)) {
    for (const tag of meta.tags) {
      if (typeof tag === "string") {
        tags.push(tag);
      }
    }
  }
  return {
    id: String(meta.id),
    name: typeof meta.name === "string" ? meta.name : "",
    kind: meta.kind === "shot" ? "shot" : "loop",
    stem: typeof meta.stem === "string" ? meta.stem : "",
    bars: toNumber(meta.bars, 1),
    bpm: toNumber(meta.bpm, 120),
    sampleRate: toNumber(meta.sampleRate, 44100),
    channels: toNumber(meta.channels, 2),
    seconds: toNumber(meta.seconds, 0),
    keepPitch: meta.keepPitch === true,
    tags,
    ...(typeof meta.song === "string" && meta.song ? { song: meta.song } : {}),
    createdAt: toNumber(meta.createdAt, Date.now()),
  };
}

export async function listSoundMetas(): Promise<SoundMeta[]> {
  const db = await openDatabase();
  if (!db) {
    return [];
  }
  try {
    const store = db.transaction(META_STORE, "readonly").objectStore(META_STORE);
    const request = store.getAll();
    const rows = await new Promise<unknown>((resolve) => {
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        resolve(null);
      };
    });
    if (!Array.isArray(rows)) {
      return [];
    }
    const list: unknown[] = rows;
    const metas: SoundMeta[] = [];
    for (const row of list) {
      if (isSoundMeta(row)) {
        metas.push(row);
      }
    }
    metas.sort((a, b) => a.createdAt - b.createdAt);
    return metas;
  } catch {
    return [];
  }
}

export async function readSoundWav(id: string): Promise<ArrayBuffer | null> {
  if (!id) {
    return null;
  }
  const db = await openDatabase();
  if (!db) {
    return null;
  }
  try {
    const store = db.transaction(WAV_STORE, "readonly").objectStore(WAV_STORE);
    const row = await requestValue(store.get(id));
    if (!row || typeof row !== "object") {
      return null;
    }
    const wav = (row as { wav?: unknown }).wav;
    return wav instanceof ArrayBuffer ? wav : null;
  } catch {
    return null;
  }
}

export async function writeSound(meta: SoundMeta, wav: ArrayBuffer): Promise<boolean> {
  if (!meta || !meta.id || !(wav instanceof ArrayBuffer)) {
    return false;
  }
  const db = await openDatabase();
  if (!db) {
    return false;
  }
  try {
    const record = toStoredMeta(meta);
    const payload: WavRecord = { id: record.id, wav };
    const tx = db.transaction([META_STORE, WAV_STORE], "readwrite");
    tx.objectStore(META_STORE).put(record);
    tx.objectStore(WAV_STORE).put(payload);
    return await transactionResult(tx);
  } catch {
    return false;
  }
}

export async function writeMeta(meta: SoundMeta): Promise<boolean> {
  if (!meta || !meta.id) {
    return false;
  }
  const db = await openDatabase();
  if (!db) {
    return false;
  }
  try {
    const record = toStoredMeta(meta);
    const tx = db.transaction(META_STORE, "readwrite");
    tx.objectStore(META_STORE).put(record);
    return await transactionResult(tx);
  } catch {
    return false;
  }
}

export async function removeSound(id: string): Promise<boolean> {
  if (!id) {
    return false;
  }
  const db = await openDatabase();
  if (!db) {
    return false;
  }
  try {
    const tx = db.transaction([META_STORE, WAV_STORE], "readwrite");
    tx.objectStore(META_STORE).delete(id);
    tx.objectStore(WAV_STORE).delete(id);
    return await transactionResult(tx);
  } catch {
    return false;
  }
}

export async function storageUsage(): Promise<{ used: number; quota: number } | null> {
  if (typeof navigator === "undefined") {
    return null;
  }
  const manager: StorageManager | undefined = navigator.storage;
  if (!manager || typeof manager.estimate !== "function") {
    return null;
  }
  try {
    const estimate = await manager.estimate();
    const used = typeof estimate.usage === "number" ? estimate.usage : 0;
    const quota = typeof estimate.quota === "number" ? estimate.quota : 0;
    return { used, quota };
  } catch {
    return null;
  }
}
