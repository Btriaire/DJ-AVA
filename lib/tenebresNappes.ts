// Logique pure des nappes sombres : aucune dépendance audio, aucun import React.

export interface NappeInfo {
  id: string;
  label: string;
  hint: string;
  file: string;
  seconds: number;
  hue: number;
}

export const NAPPES: NappeInfo[] = [
  { id: "drone-loop", label: "Drone sombre", hint: "Nappe longue et grave, bouclée", file: "/tenebres/nappes/drone-loop.ogg", seconds: 307, hue: 265 },
  { id: "searching", label: "Recherche", hint: "Drone qui rôde, tension lente", file: "/tenebres/nappes/searching.ogg", seconds: 105, hue: 250 },
  { id: "insistent", label: "Insistant", hint: "Fond oppressant qui ne lâche pas", file: "/tenebres/nappes/insistent.ogg", seconds: 129, hue: 240 },
  { id: "freezer", label: "Gel", hint: "Nappe glaciale, courte et bouclable", file: "/tenebres/nappes/freezer.ogg", seconds: 31, hue: 215 },
  { id: "ambient-01", label: "Ambiance 01", hint: "Ambiance horreur calme", file: "/tenebres/nappes/ambient-01.ogg", seconds: 48, hue: 230 },
  { id: "paranoia", label: "Paranoïa", hint: "Drone inquiet, vibrations basses", file: "/tenebres/nappes/paranoia.ogg", seconds: 170, hue: 275 },
  { id: "boucle-horreur", label: "Boucle horreur", hint: "Boucle sombre, rythme discret", file: "/tenebres/nappes/boucle-horreur.ogg", seconds: 183, hue: 285 },
  { id: "cliche", label: "Piste horreur", hint: "Musique de film d'épouvante", file: "/tenebres/nappes/cliche.ogg", seconds: 155, hue: 295 },
  { id: "cryptide", label: "Cryptide", hint: "Ambiance sci-fi, créature cachée", file: "/tenebres/nappes/cryptide.ogg", seconds: 59, hue: 200 },
  { id: "enfers", label: "Enfers", hint: "Gouffre sonore, très grave", file: "/tenebres/nappes/enfers.ogg", seconds: 59, hue: 280 },
  { id: "surreel", label: "Surréel", hint: "Nappe irréelle et étrange", file: "/tenebres/nappes/surreel.ogg", seconds: 59, hue: 260 },
  { id: "infestation", label: "Infestation", hint: "Bourdonnement de salle de contrôle", file: "/tenebres/nappes/infestation.ogg", seconds: 48, hue: 150 },
  { id: "journal", label: "Journal du capitaine", hint: "Nappe spatiale, lente et triste", file: "/tenebres/nappes/journal.ogg", seconds: 59, hue: 210 },
  { id: "texture-1", label: "Texture 1", hint: "Petite texture sombre", file: "/tenebres/nappes/texture-1.ogg", seconds: 5, hue: 190 },
  { id: "texture-2", label: "Texture 2", hint: "Petite texture sombre", file: "/tenebres/nappes/texture-2.ogg", seconds: 2, hue: 195 },
  { id: "texture-3", label: "Texture 3", hint: "Petite texture sombre", file: "/tenebres/nappes/texture-3.ogg", seconds: 2, hue: 200 },
  { id: "texture-4", label: "Texture 4", hint: "Petite texture sombre", file: "/tenebres/nappes/texture-4.ogg", seconds: 1, hue: 205 },
  { id: "texture-5", label: "Texture 5", hint: "Petite texture sombre", file: "/tenebres/nappes/texture-5.ogg", seconds: 3, hue: 210 },
];

export interface NappeSettings {
  nappe: string;      // id d'une nappe de NAPPES
  volume: number;     // 0 a 1
  fadeSec: number;    // 0 a 12 secondes, fondu entrée et sortie
  cutoff: number;     // 0 a 1, filtre passe-bas, 1 = ouvert
  reverb: number;     // 0 a 1, quantité de réverbération
  pitch: number;      // -12 a 12 demi-tons (entier)
  loop: boolean;      // true = boucle la nappe
  chain: boolean;     // true = après chainSec secondes, enchaîne la nappe suivante (fondu croisé)
  chainSec: number;   // 10 a 600 secondes
}

export const DEFAULT_NAPPE: NappeSettings = {
  nappe: "drone-loop",
  volume: 0.6,
  fadeSec: 4,
  cutoff: 1,
  reverb: 0.3,
  pitch: 0,
  loop: true,
  chain: false,
  chainSec: 60,
};

// Convertit une valeur quelconque en nombre fini, sinon renvoie le repli.
function toFiniteNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(",", "."));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

// Borne une valeur quelconque dans un intervalle fermé.
function clampRange(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = toFiniteNumber(value, fallback);
  return Math.min(max, Math.max(min, numeric));
}

export function clampUnit(value: unknown, fallback: number): number {
  const safeFallback = Math.min(1, Math.max(0, toFiniteNumber(fallback, 0)));
  const numeric = toFiniteNumber(value, Number.NaN);
  if (!Number.isFinite(numeric)) return safeFallback;
  return Math.min(1, Math.max(0, numeric));
}

export function cutoffHz(unit: number): number {
  const ratio = Math.pow(18000 / 180, clampUnit(unit, 1));
  return 180 * ratio;
}

export function pitchCents(semitones: number): number {
  const numeric = Math.round(toFiniteNumber(semitones, 0));
  return Math.min(12, Math.max(-12, numeric)) * 100;
}

export function chainSeconds(value: unknown): number {
  const numeric = toFiniteNumber(value, Number.NaN);
  if (!Number.isFinite(numeric)) return 60;
  return Math.min(600, Math.max(10, Math.round(numeric)));
}

export function nappeIndex(id: string): number {
  if (typeof id !== "string") return -1;
  return NAPPES.findIndex((nappe) => nappe.id === id);
}

export function nappeInfo(id: string): NappeInfo {
  const index = nappeIndex(id);
  return index === -1 ? NAPPES[0]! : NAPPES[index]!;
}

export function nextNappe(id: string): string {
  const index = nappeIndex(id);
  if (index === -1) return NAPPES[0]!.id;
  const suivant = (index + 1) % NAPPES.length;
  return NAPPES[suivant]!.id;
}

export function normalizeNappe(raw: unknown): NappeSettings {
  const source: Record<string, unknown> =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};

  const idBrut = typeof source.nappe === "string" ? source.nappe : "";
  const nappe = nappeIndex(idBrut) === -1 ? DEFAULT_NAPPE.nappe : idBrut;

  const pitch = Math.min(12, Math.max(-12, Math.round(toFiniteNumber(source.pitch, DEFAULT_NAPPE.pitch))));

  return {
    nappe,
    volume: clampUnit(source.volume, DEFAULT_NAPPE.volume),
    fadeSec: clampRange(source.fadeSec, 0, 12, DEFAULT_NAPPE.fadeSec),
    cutoff: clampUnit(source.cutoff, DEFAULT_NAPPE.cutoff),
    reverb: clampUnit(source.reverb, DEFAULT_NAPPE.reverb),
    pitch,
    loop: typeof source.loop === "boolean" ? source.loop : DEFAULT_NAPPE.loop,
    chain: typeof source.chain === "boolean" ? source.chain : DEFAULT_NAPPE.chain,
    chainSec: chainSeconds(source.chainSec ?? DEFAULT_NAPPE.chainSec),
  };
}

export function clampNappe(patch: Partial<NappeSettings>, current: NappeSettings): NappeSettings {
  const base = normalizeNappe(current);
  const source: Record<string, unknown> =
    typeof patch === "object" && patch !== null ? (patch as Record<string, unknown>) : {};
  const fusion: Record<string, unknown> = { ...base };
  for (const cle of Object.keys(source)) {
    const valeur = source[cle];
    if (valeur !== undefined) fusion[cle] = valeur;
  }
  return normalizeNappe(fusion);
}
