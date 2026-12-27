// Server-side Audius helpers. Audius is decentralized: we first ask the
// registry for a discovery node, then hit its v1 API. All requests go through
// our own API routes so the browser only ever talks same-origin (no CORS).
const APP = "DJSynth";

let cachedHost: string | null = null;
let hostTs = 0;

export async function getDiscoveryHost(): Promise<string> {
  if (cachedHost && Date.now() - hostTs < 3_600_000) return cachedHost;
  const r = await fetch("https://api.audius.co", { cache: "no-store" });
  const j = (await r.json()) as { data: string[] };
  const hosts = j.data?.filter(Boolean) ?? [];
  if (!hosts.length) throw new Error("Aucun nœud Audius disponible");
  cachedHost = hosts[Math.floor(Math.random() * hosts.length)];
  hostTs = Date.now();
  return cachedHost;
}

export function appName() {
  return APP;
}

export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  artwork: string | null;
  genre?: string;
  bpm?: number | null;
  source?: "audius" | "youtube" | "soundcloud" | "deezer" | "spotify"; // which catalog the result came from
}

interface RawTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  bpm?: number | null;
  is_streamable?: boolean;
  user?: { name?: string };
  artwork?: { "150x150"?: string };
}

export function normalizeTrack(t: RawTrack): AudiusTrack {
  return {
    id: t.id,
    title: t.title,
    artist: t.user?.name ?? "Inconnu",
    duration: t.duration,
    artwork: t.artwork?.["150x150"] ?? null,
    genre: t.genre,
    bpm: t.bpm ?? null,
    source: "audius",
  };
}

// --- crate-digging helpers (server-side) used by the AI auto-playlist ---

// full metadata for one track (used to enrich a seed with genre / bpm)
export async function audiusGetTrack(id: string): Promise<AudiusTrack | null> {
  try {
    const host = await getDiscoveryHost();
    const url = `${host}/v1/tracks/${id}?app_name=${appName()}`;
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { data?: RawTrack };
    return j.data ? normalizeTrack(j.data) : null;
  } catch {
    return null;
  }
}
