import type { DJEngine } from "./engine";
import { JamModule, jamChanged, type PadDef } from "./jamModules";
import { nextGrid } from "./stemJam";
import { lyricChoir } from "./lyricChoir";
import { fadeSeconds, nextRefrainAfter, soloTargets } from "../stemSoloPlan";
import { perEngine, tickEvery } from "./perEngine";

export type SoloStem = "vocals" | "drums" | "bass" | "other";
export const SOLO_STEMS: { id: SoloStem; label: string }[] = [
  { id: "vocals", label: "Voix" }, { id: "drums", label: "Batterie" }, { id: "bass", label: "Basse" }, { id: "other", label: "Reste" },
];

export class StemSolo extends JamModule {
  solo: SoloStem | null = null;
  invert = false;
  bars = 4;
  wash = 0.6;
  autoBack = true;
  waiting = false;
  private before: number[] = [];
  private backTimer: ReturnType<typeof setTimeout> | null = null;
  private washTimer: ReturnType<typeof setInterval> | null = null;
  private refrainEnd = -1;
  private firedFor = -1;

  constructor(engine: DJEngine) { super(engine, "vocals"); this.gateModule("solos"); tickEvery(engine, 100, () => this.watch()); }
  pads(): PadDef[] { return []; }
  protected keep(): string[] { return ["bars", "wash", "autoBack"]; }
  protected resetFields(): void { this.release(); this.invert = false; this.bars = 4; this.wash = 0.6; this.autoBack = true; this.waiting = false; }
  protected closed(): void { this.release(); this.waiting = false; }
  running(): boolean { return this.solo !== null; }

  start(stem: SoloStem, invert: boolean): void {
    const d = this.deck();
    if (!d.stemsActive || !d.stemReady || d.stemNames.indexOf(stem) < 0) return;
    if (this.solo !== null) this.release();
    this.solo = stem;
    this.invert = invert;
    this.before = d.stemNames.map((_, i) => d.stemVol[i] ?? 1);
    const sec = fadeSeconds(this.bars, d.bpm, d.playbackRate);
    const targets = soloTargets(d.stemNames, stem, invert);
    d.stemNames.forEach((_, i) => d.rampStemVol(i, targets[i] * this.before[i], sec));
    if (!invert && this.wash > 0) {
      const r = d.stemFxRack(d.stemNames.indexOf(stem));
      if (r) {
        r.warm();
        this.stopWash();
        const t0 = performance.now();
        this.washTimer = setInterval(() => {
          const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
          r.setWet("wash", this.wash * k);
          if (k >= 1) this.stopWash();
        }, 100);
      }
    }
    this.clearBack();
    if (this.autoBack) this.backTimer = setTimeout(() => this.back(), 2 * sec * 1000);
    jamChanged();
  }

  back(): void {
    if (this.solo === null) return;
    const d = this.deck();
    const at = nextGrid(d, 4).at;
    const wait = Math.max(0, (at - this.engine.ctx.currentTime) * 1000);
    this.clearBack();
    this.backTimer = setTimeout(() => this.release(), wait);
    jamChanged();
  }

  private release(): void {
    this.clearBack();
    this.stopWash();
    const d = this.deck();
    if (this.solo !== null) {
      const i = d.stemNames.indexOf(this.solo);
      const r = i >= 0 ? d.stemFxRack(i) : null;
      if (r) r.setWet("wash", 0);
      d.stemNames.forEach((_, k) => d.rampStemVol(k, this.before[k] ?? 1, 0.05));
    }
    this.solo = null;
    this.refrainEnd = -1;
    jamChanged();
  }

  private clearBack(): void { if (this.backTimer) { clearTimeout(this.backTimer); this.backTimer = null; } }
  private stopWash(): void { if (this.washTimer) { clearInterval(this.washTimer); this.washTimer = null; } }

  arm(on: boolean): void { this.waiting = on; this.firedFor = -1; jamChanged(); }

  private watch(): void {
    if (!this.active || !this.waiting) return;
    const d = this.deck();
    if (!d.playing) return;
    const t = d.position();
    if (this.solo !== null && this.refrainEnd > 0 && t >= this.refrainEnd) {
      this.release();
      return;
    }
    if (this.solo === null) {
      const r = nextRefrainAfter(lyricChoir(this.engine).refrains(), t);
      if (!r) return;
      const lead = fadeSeconds(this.bars, d.bpm, d.playbackRate);
      if (r.start - t <= lead && r.start !== this.firedFor) {
        this.firedFor = r.start;
        const keep = this.autoBack;
        this.autoBack = false;
        this.start("vocals", true);
        this.autoBack = keep;
        this.refrainEnd = r.end;
      }
    }
  }

  info(): string {
    const d = this.deck();
    if (!d.stemReady) return "Prépare les stems du morceau pour isoler une piste.";
    if (!d.stemsActive) return "Active les stems de la platine.";
    if (this.solo) return (this.invert ? "Tout sauf " : "Seul : ") + (SOLO_STEMS.find((s) => s.id === this.solo)?.label ?? this.solo) + (this.refrainEnd > 0 ? " · jusqu'à la fin du refrain" : this.autoBack ? ` · retour dans ${this.bars} mesures` : " · retour au prochain temps fort avec Retour");
    if (this.waiting) {
      const n = lyricChoir(this.engine).refrains().length;
      return n > 0 ? `Armé : la voix s'efface avant le prochain refrain (${n} refrains repérés)` : "Armé : en attente des paroles minutées du morceau";
    }
    return "";
  }
}

export const stemSolo = perEngine((engine) => new StemSolo(engine), "djsynth.solos.v1");
