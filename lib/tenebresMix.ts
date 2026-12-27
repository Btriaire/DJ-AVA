export const MASTER_TARGET_RMS = 0.18; // niveau RMS visé pour chaque échantillon décodé (environ -15 dBFS)
export const MIN_SAMPLE_GAIN = 0.5; // -6 dB
export const MAX_SAMPLE_GAIN = 8; // +18 dB
export const BUS_BOOST = 1.6; // le niveau utilisateur est multiplié par ce facteur sur le bus
export const MAX_BUS = 1.5; // plafond du bus
export const MAX_VOICES = 24; // voix simultanées avant d'arrêter les plus anciennes
export const MIN_VOICES = 4;
export const MAX_VOICES_LIMIT = 64;

// Borne une valeur dans un intervalle fermé.
function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

// Gain à appliquer à un échantillon pour viser MASTER_TARGET_RMS.
export function sampleGain(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 1e-5) return 1;
  return clamp(MASTER_TARGET_RMS / rms, MIN_SAMPLE_GAIN, MAX_SAMPLE_GAIN);
}

// Niveau effectif du bus : coupé si fermé, sinon niveau normalisé puis amplifié.
export function busLevel(level: number, open: boolean): number {
  if (!open) return 0;
  const base = Number.isFinite(level) ? clamp(level, 0, 1) : 0.8;
  return Math.min(base * BUS_BOOST, MAX_BUS);
}

// Nombre de voix simultanées autorisées, entier borné.
export function voiceCap(value: unknown): number {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n)) return MAX_VOICES;
  return clamp(Math.round(n), MIN_VOICES, MAX_VOICES_LIMIT);
}

// Nombre de voix à arrêter pour respecter le plafond.
export function overflow(count: number, cap: number = MAX_VOICES): number {
  if (!Number.isFinite(count) || !Number.isFinite(cap)) return 0;
  return Math.max(0, count - cap);
}
