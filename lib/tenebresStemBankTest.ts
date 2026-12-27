
import {
  CATEGORIES,
  STEM_TO_CATEGORY,
  darkness,
  pickSlice,
  playbackRate,
  spectralCentroid,
  stemCategory,
} from "./tenebresStemBank";
import type { BankSlice } from "./tenebresStemBank";

export function tenebresStemBankTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  check(stemCategory("drums") === "impact", "drums doit être impact");
  check(stemCategory("VOCALS") === "voix", "VOCALS doit être voix");
  check(stemCategory("zzz") === null, "stem inconnu doit renvoyer null");

  const sombre: BankSlice = { t: 0, dur: 1, score: 1, centroidHz: 80 };
  const clair: BankSlice = { t: 0, dur: 1, score: 0, centroidHz: 4000 };
  check(darkness(sombre) > darkness(clair), "une tranche grave et forte doit être plus sombre");
  check(darkness({ t: 0, dur: 1, score: Number.NaN, centroidHz: 500 }) === 0, "valeur non finie doit donner 0");

  check(pickSlice([], "nappe", null, () => 0.5) === -1, "liste vide doit renvoyer -1");
  const seule: BankSlice[] = [{ t: 0, dur: 2, score: 0.5, centroidHz: 500 }];
  check(pickSlice(seule, "nappe", null, () => 0.5) === 0, "une seule tranche doit renvoyer 0");

  const deux: BankSlice[] = [
    { t: 0, dur: 2, score: 0.5, centroidHz: 500 },
    { t: 3, dur: 2, score: 0.4, centroidHz: 600 },
  ];
  check(pickSlice(deux, "nappe", 0, () => 0.5) === 1, "la tranche précédente doit être évitée");

  check(playbackRate(0) === 1, "playbackRate(0) doit valoir 1");
  check(Math.abs(playbackRate(12) - 2) < 1e-9, "playbackRate(12) doit valoir 2");
  check(Math.abs(playbackRate(-12) - 0.5) < 1e-9, "playbackRate(-12) doit valoir 0.5");

  for (const stem of Object.keys(STEM_TO_CATEGORY)) {
    const cat = stemCategory(stem);
    check(cat !== null && CATEGORIES.includes(cat), `catégorie invalide pour ${stem}`);
  }

  const sr = 8000;
  const sinus = new Float32Array(sr);
  for (let i = 0; i < sr; i++) sinus[i] = Math.sin((2 * Math.PI * 100 * i) / sr);
  const centroide = spectralCentroid(sinus, sr, 0, 1);
  check(Math.abs(centroide - 100) < 15, `centroïde d'un sinus 100 Hz (200 passages à zéro) attendu ~100, obtenu ${centroide}`);

  return fails;
}
