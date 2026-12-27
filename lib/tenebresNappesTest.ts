import {
  NAPPES,
  DEFAULT_NAPPE,
  nappeIndex,
  nappeInfo,
  normalizeNappe,
  pitchCents,
  clampNappe,
  cutoffHz,
  nextNappe,
  chainSeconds,
} from "./tenebresNappes";

export function tenebresNappesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

  check(NAPPES.length === 18, "NAPPES doit contenir 18 nappes");
  check(new Set(NAPPES.map(n => n.id)).size === NAPPES.length, "Les identifiants de nappes doivent être uniques");
  check(NAPPES.every(n => n.file.startsWith("/tenebres/nappes/") && n.file.endsWith(".ogg")), "Chaque fichier de nappe doit être un .ogg sous /tenebres/nappes/");
  check(NAPPES.some(n => n.id === DEFAULT_NAPPE.nappe), "DEFAULT_NAPPE doit désigner une nappe existante");
  check(nappeIndex(DEFAULT_NAPPE.nappe) >= 0 && nappeIndex(DEFAULT_NAPPE.nappe) < NAPPES.length, "nappeIndex doit renvoyer un indice valide pour la nappe par défaut");
  check(nappeInfo("zzz").id === NAPPES[0].id, "nappeInfo doit renvoyer la première nappe pour un id inconnu");
  check(normalizeNappe({ nappe: "zzz" }).nappe === DEFAULT_NAPPE.nappe, "normalizeNappe doit retomber sur la nappe par défaut");
  check(normalizeNappe({ nappe: NAPPES[0].id }).nappe === NAPPES[0].id, "normalizeNappe doit conserver une nappe valide");
  check(pitchCents(0) === 0 && pitchCents(20) === 1200 && pitchCents(-3) === -300 && pitchCents(99) === 1200, "pitchCents doit être neutre au centre et borné");
  const clamped = clampNappe({ volume: 0.2 }, DEFAULT_NAPPE);
  check(clamped.volume === 0.2 && clamped.reverb === DEFAULT_NAPPE.reverb, "clampNappe doit préserver la durée d'une nappe valide");
  check(near(cutoffHz(0), 180, 1), "cutoffHz(0) doit être proche de 180");
  check(near(cutoffHz(1), 18000, 180), "cutoffHz(1) doit être proche de 18000");
  check(near(cutoffHz(0.5), 1800, 18), "cutoffHz(0.5) doit être proche de 1800");
  check(normalizeNappe({ volume: 5 }).volume === 1, "normalizeNappe doit borner le volume à 1");
  check(normalizeNappe({ fadeSec: -3 }).fadeSec === 0, "normalizeNappe doit borner fadeSec à 0");
  check(normalizeNappe({ volume: NaN }).volume === DEFAULT_NAPPE.volume, "normalizeNappe doit remplacer un volume NaN par la valeur par défaut");
  check(normalizeNappe({ loop: "oui" } as unknown as Parameters<typeof normalizeNappe>[0]).loop === DEFAULT_NAPPE.loop, "normalizeNappe doit corriger un loop invalide");
  check(nextNappe(NAPPES[NAPPES.length - 1].id) === NAPPES[0].id, "nextNappe doit boucler du dernier au premier");
  check(nextNappe("zzz") === NAPPES[0].id, "nextNappe doit retomber sur la première nappe pour un id inconnu");
  check(chainSeconds(1) === 10, "chainSeconds(1) doit valoir 10");
  check(chainSeconds(9999) === 600, "chainSeconds doit être plafonné à 600");
  check(chainSeconds(NaN) === 60, "chainSeconds(NaN) doit valoir 60");

  return fails;
}
