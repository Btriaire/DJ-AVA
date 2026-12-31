// Where the Explorer searches: spotDL and Spotify unless told otherwise, YouTube videos only when asked
export type Src = "spotdl" | "spotify" | "youtube";
export type Srcs = Record<Src, boolean>;

export const SRC_DEFAULT: Srcs = { spotdl: true, spotify: true, youtube: false };
export const SRC_NAME: Record<Src, string> = { spotdl: "spotDL", spotify: "Spotify", youtube: "YouTube" };

export const SRC_STORE = "djsynth.explore.src.v1";
export const SRC_KEYS: readonly Src[] = ["spotdl", "spotify", "youtube"];

export function readSrcs(text: string | null): Srcs {
  if (!text) return SRC_DEFAULT;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return SRC_DEFAULT;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return SRC_DEFAULT;
  const rec = value as Record<string, unknown>;
  const out: Srcs = { spotdl: false, spotify: false, youtube: false };
  for (const key of SRC_KEYS) {
    const item = rec[key];
    if (typeof item !== "boolean") return SRC_DEFAULT;
    out[key] = item;
  }
  if (!out.spotdl && !out.spotify && !out.youtube) return SRC_DEFAULT;
  return out;
}

function sameSrcs(a: Srcs, b: Srcs): boolean {
  return a.spotdl === b.spotdl && a.spotify === b.spotify && a.youtube === b.youtube;
}

export function selfTest(): void {
  const fail = (label: string): never => {
    throw new Error(`srcs: ${label}`);
  };
  if (!sameSrcs(readSrcs(null), SRC_DEFAULT)) fail("null");
  if (!sameSrcs(readSrcs("x"), SRC_DEFAULT)) fail("bad json");
  if (!sameSrcs(readSrcs(JSON.stringify({ spotdl: false, spotify: false, youtube: false })), SRC_DEFAULT)) fail("all off");
  const good: Srcs = { spotdl: false, spotify: true, youtube: true };
  if (!sameSrcs(readSrcs(JSON.stringify(good)), good)) fail("good value");
}
