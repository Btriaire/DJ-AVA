import { jamChanged, jamModules } from "./jamModules";
import { patternFor, type Jam, type SceneId } from "../jamPresets";

type Mods = ReturnType<typeof jamModules>;
export const SCENE_IDS: SceneId[] = ["A", "B", "C", "D"];

export function configureScene(m: Mods, jam: Jam, id: SceneId): void {
  const sc = jam.scenes[id];
  m.beat.setKitSound(jam.beat.kit);
  m.beat.set("swing", jam.beat.swing);
  m.beat.set("seq", true);
  m.beat.pattern = patternFor(jam, id);
  m.bass.characterName = jam.bass.character;
  m.bass.set("line", sc.bass);
  m.bass.setLineLevel(jam.bass.level);
  m.bass.set("pump", jam.bass.pump);
  m.synth.set("mode", sc.synth);
  m.synth.set("shape", jam.synth.shape);
  m.synth.set("rate", jam.synth.rate);
  m.synth.setVoice(jam.synth.voice);
  m.vox.set("harmonyMode", jam.vox.harmonyMode);
  m.vox.set("harmony", sc.harmony);
  jamChanged();
}

export function applyJam(m: Mods, jam: Jam, live: SceneId = "B"): void {
  SCENE_IDS.forEach((id, i) => {
    configureScene(m, jam, id);
    m.bass.saveSlot(i);
    m.vox.saveSlot(i);
    m.synth.saveSlot(i);
    m.beat.saveSlot(i);
  });
  configureScene(m, jam, live);
  jamChanged();
}

export function recallScene(m: Mods, i: number): void {
  m.bass.loadSlot(i);
  m.vox.loadSlot(i);
  m.synth.loadSlot(i);
  m.beat.loadSlot(i);
}
