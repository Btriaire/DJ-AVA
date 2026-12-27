import {
  encodeWav,
  tempoRatio,
  uniqueName,
  cleanTags,
  filterSounds,
  packBundle,
  unpackBundle,
} from "./soundBank";
import type { SoundMeta, BundleItem } from "./soundBank";
import { cellPad, keepKey, nextUnkept } from "./soundBank";

function readAscii(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function makeMeta(id: string, overrides: Partial<SoundMeta> = {}): SoundMeta {
  const base: SoundMeta = {
    id,
    name: id,
    kind: "loop",
    stem: "drums",
    bars: 4,
    bpm: 120,
    sampleRate: 44100,
    channels: 2,
    seconds: 2,
    keepPitch: false,
    tags: [],
    createdAt: 0,
  };
  return { ...base, ...overrides };
}

function sameStringArray(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) {
      return false;
    }
  }
  return true;
}

function autoKeepFails(): string[] {
  const fails: string[] = [];
  const check = (cond: boolean, msg: string) => { if (!cond) fails.push(msg); };
  check(keepKey('h', 'drums', 1, 2.5) === 'h|drums|1.00|2.50', "keepKey format");
  const list = [{ key: 'a' }, { key: 'b' }];
  const res = nextUnkept(list, new Set(['a']));
  check(res !== null && res.key === 'b', "nextUnkept returns b");
  check(nextUnkept([{ key: 'a' }], new Set(['a'])) === null, "nextUnkept all kept null");
  check(nextUnkept([], new Set()) === null, "nextUnkept empty null");
  return fails;
}
function cellPadFails(): string[] {
  const failures: string[] = [];
  const found: { sound?: string } = { sound: "found" };
  const ownWithSound: { sound?: string } = { sound: "own" };
  const ownNoSound: { sound?: string } = { sound: undefined };

  const r1 = cellPad(found, ownWithSound);
  if (r1 !== ownWithSound) failures.push("cellPad: own with sound should win");

  const r2 = cellPad(found, ownNoSound);
  if (r2 !== found) failures.push("cellPad: found should win over own without sound");

  const r3 = cellPad(undefined, ownNoSound);
  if (r3 !== ownNoSound) failures.push("cellPad: own should be returned if found is undefined");

  const r4 = cellPad(undefined, undefined);
  if (r4 !== undefined) failures.push("cellPad: should return undefined if both are undefined");

  return failures;
}

export function soundBankTest(): string[] {
  const failures: string[] = [];

  const samples = new Float32Array([0, 0.5, -0.5, 0]);
  const wav = encodeWav([samples], 44100);
  if (wav.byteLength <= 44) {
    failures.push("encodeWav produit un fichier trop court");
  }
  const view = new DataView(wav);
  if (readAscii(view, 0, 4) !== "RIFF") {
    failures.push("encodeWav ne commence pas par RIFF");
  }
  if (readAscii(view, 8, 4) !== "WAVE") {
    failures.push("encodeWav ne contient pas WAVE");
  }

  if (tempoRatio(120, 120, false) !== 1) {
    failures.push("tempoRatio doit renvoyer 1 quand les BPM sont identiques");
  }
  if (tempoRatio(120, 60, false) !== 0.5) {
    failures.push("tempoRatio doit renvoyer 0.5 pour 120 vers 60 sans keepPitch");
  }
  if (tempoRatio(120, 60, true) !== 1) {
    failures.push("tempoRatio doit renvoyer 1 quand keepPitch est vrai");
  }

  if (uniqueName("Kick", []) !== "Kick") {
    failures.push("uniqueName doit conserver un nom libre");
  }
  if (uniqueName("Kick", ["Kick"]) !== "Kick 2") {
    failures.push("uniqueName doit ajouter le suffixe 2");
  }
  if (uniqueName("Kick", ["Kick", "Kick 2"]) !== "Kick 3") {
    failures.push("uniqueName doit ajouter le suffixe 3");
  }

  const tags = cleanTags("  kick , snare ,,  ");
  if (!sameStringArray(tags, ["kick", "snare"])) {
    failures.push("cleanTags doit nettoyer les espaces et les virgules vides");
  }

  const list: SoundMeta[] = [
    makeMeta("a", { name: "Kick Loop", stem: "drums", kind: "loop", tags: ["kick"] }),
    makeMeta("b", { name: "Snare Shot", stem: "drums", kind: "shot", tags: ["snare"] }),
    makeMeta("c", { name: "Bass Loop", stem: "bass", kind: "loop", tags: ["bass"] }),
  ];

  const byStem = filterSounds(list, { stem: "drums" });
  if (byStem.length !== 2) {
    failures.push("filterSounds doit filtrer par stem");
  }

  const byKind = filterSounds(list, { kind: "shot" });
  const firstKind = byKind[0];
  if (byKind.length !== 1 || firstKind === undefined || firstKind.id !== "b") {
    failures.push("filterSounds doit filtrer par kind");
  }

  const byTag = filterSounds(list, { tag: "kick" });
  const firstTag = byTag[0];
  if (byTag.length !== 1 || firstTag === undefined || firstTag.id !== "a") {
    failures.push("filterSounds doit filtrer par tag");
  }

  const byQuery = filterSounds(list, { query: "Kick" });
  const firstQuery = byQuery[0];
  if (byQuery.length !== 1 || firstQuery === undefined || firstQuery.id !== "a") {
    failures.push("filterSounds doit filtrer par query");
  }

  const itemWav = encodeWav([new Float32Array([0, 0.1, -0.1])], 44100);
  const item: BundleItem = { meta: makeMeta("x", { name: "Test" }), wav: itemWav };
  const packed = packBundle([item]);
  if (packed.length === 0) {
    failures.push("packBundle doit produire une chaîne non vide");
  }
  const unpacked = unpackBundle(packed);
  if (unpacked === null) {
    failures.push("unpackBundle doit relire un bundle valide");
  } else {
    if (unpacked.length !== 1) {
      failures.push("unpackBundle doit restituer le bon nombre d'éléments");
    } else {
      const first = unpacked[0];
      if (first === undefined) {
        failures.push("unpackBundle doit restituer un élément lisible");
      } else {
        if (first.meta.id !== "x") {
          failures.push("unpackBundle doit restituer l'identifiant du son");
        }
        if (first.wav.byteLength !== itemWav.byteLength) {
          failures.push("unpackBundle doit restituer la taille du WAV");
        }
      }
    }
  }
  const invalid = unpackBundle("ceci n'est pas un bundle");
  if (invalid !== null) {
    failures.push("unpackBundle doit renvoyer null pour un texte invalide");
  }

  failures.push(...cellPadFails());
failures.push(...autoKeepFails());
  return failures;
}
