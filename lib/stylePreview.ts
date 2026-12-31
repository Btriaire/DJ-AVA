// Pure WebAudio groove & chord preview synthesizer + style compatibility comparator for Radio-AVA.
import { findStyleGuide, STYLE_GUIDES, type StyleGuide } from "./radioCopilot";

export interface StyleComparison {
  bpmDelta: number;
  energyDelta: number;
  verdict: "ideal" | "bridge" | "contrast";
  label: string;
  tip: string;
}

export function compareStyles(a: StyleGuide, b: StyleGuide): StyleComparison {
  const bpmDelta = Math.abs(a.bpmMid - b.bpmMid);
  const energyDelta = Math.abs(a.energy - b.energy);
  const effDelta = Math.min(
    bpmDelta,
    Math.abs(a.bpmMid * 2 - b.bpmMid),
    Math.abs(a.bpmMid - b.bpmMid * 2),
  );

  const mixA = a.mixWith.includes(b.key);
  const mixB = b.mixWith.includes(a.key);
  const closeEnough = effDelta <= 10 && energyDelta <= 2;

  if (mixA || mixB || closeEnough) {
    return {
      bpmDelta,
      energyDelta,
      verdict: "ideal",
      label: "Très compatibles",
      tip: "Tempos et énergie proches : un fondu harmonique progressif (12–16 s) relie les deux styles sans couture.",
    };
  }

  if (effDelta <= 20 && energyDelta <= 2) {
    return {
      bpmDelta,
      energyDelta,
      verdict: "bridge",
      label: "Compatibles par palier",
      tip: "Écart de tempo modéré : monte ou descends progressivement le BPM sur 2 titres ou passe par un break court.",
    };
  }

  return {
    bpmDelta,
    energyDelta,
    verdict: "contrast",
    label: "Fort contraste",
    tip: "Deux univers très éloignés : privilégie une coupe nette sur un temps fort ou un break avec réverbération.",
  };
}

export interface StylePattern {
  bpm: number;
  swing: number;
  kick: number[];
  snare: number[];
  hat: number[];
  bassMidi: number[];
  chordMidi: number[];
  leadWave: OscillatorType;
  padOnly?: boolean;
}

export function patternForStyle(key: string): StylePattern {
  switch (key) {
    case "house":
      return { bpm: 124, swing: 0, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bassMidi: [45, 45, 48, 43], chordMidi: [57, 60, 64, 67], leadWave: "triangle" };
    case "techno":
      return { bpm: 134, swing: 0, kick: [0, 4, 8, 12], snare: [], hat: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15], bassMidi: [33, 33, 36, 33], chordMidi: [45, 48, 52], leadWave: "sawtooth" };
    case "deep":
      return { bpm: 118, swing: 0.04, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bassMidi: [41, 41, 44, 41], chordMidi: [53, 57, 60, 64], leadWave: "sine" };
    case "disco-funk":
      return { bpm: 116, swing: 0.05, kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassMidi: [40, 52, 43, 45], chordMidi: [52, 55, 59, 62], leadWave: "triangle" };
    case "80s":
      return { bpm: 118, swing: 0, kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassMidi: [38, 38, 41, 43], chordMidi: [50, 53, 57, 62], leadWave: "sawtooth" };
    case "hiphop":
      return { bpm: 94, swing: 0.14, kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassMidi: [36, 36, 39, 34], chordMidi: [48, 51, 55, 58], leadWave: "triangle" };
    case "rap-fr":
      return { bpm: 108, swing: 0, kick: [0, 6, 10], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15], bassMidi: [38, 38, 36, 33], chordMidi: [50, 53, 57], leadWave: "sine" };
    case "pop-fr":
      return { bpm: 114, swing: 0, kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassMidi: [48, 45, 41, 43], chordMidi: [60, 64, 67], leadWave: "triangle" };
    case "rock":
      return { bpm: 122, swing: 0, kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassMidi: [40, 40, 45, 43], chordMidi: [52, 59, 64], leadWave: "sawtooth" };
    case "jazz":
      return { bpm: 96, swing: 0.22, kick: [0, 10], snare: [6, 14], hat: [0, 4, 6, 8, 12, 14], bassMidi: [43, 45, 47, 48], chordMidi: [55, 59, 62, 66], leadWave: "sine" };
    case "afro":
      return { bpm: 106, swing: 0.06, kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], hat: [2, 6, 10, 14], bassMidi: [43, 43, 46, 41], chordMidi: [55, 58, 62, 65], leadWave: "triangle" };
    case "zen":
      return { bpm: 74, swing: 0, kick: [], snare: [], hat: [], bassMidi: [36, 43], chordMidi: [48, 55, 62, 67], leadWave: "sine", padOnly: true };
    case "calm":
      return { bpm: 80, swing: 0, kick: [], snare: [], hat: [], bassMidi: [45, 41], chordMidi: [57, 60, 64, 69], leadWave: "triangle", padOnly: true };
    default:
      return { bpm: 124, swing: 0, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bassMidi: [45, 45, 48, 43], chordMidi: [57, 60, 64, 67], leadWave: "triangle" };
  }
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class StylePreviewPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private playingKey: string | null = null;
  private onEndCb: (() => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  private rest(): void { if (!this.playingKey) void this.ctx?.suspend(); } // nothing plays: the sound card is given back

  current(): string | null {
    return this.playingKey;
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.master && this.ctx) {
      const g = this.master;
      const now = this.ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        /* ignore */
      }
      setTimeout(() => {
        try { g.disconnect(); } catch { /* ignore */ }
        this.rest();
      }, 60);
      this.master = null;
    }
    this.playingKey = null;
    const cb = this.onEndCb;
    this.onEndCb = null;
    cb?.();
  }

  play(key: string, durationSec = 6, onEnd?: () => void): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) {
      onEnd?.();
      return;
    }
    const pat = patternForStyle(key);
    const master = ctx.createGain();
    const now = ctx.currentTime + 0.03;
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.24, now + 0.12);
    master.gain.setValueAtTime(0.24, now + Math.max(0.2, durationSec - 0.35));
    master.gain.linearRampToValueAtTime(0.0001, now + durationSec);
    master.connect(ctx.destination);
    this.master = master;
    this.playingKey = key;
    this.onEndCb = onEnd ?? null;

    const stepSec = 60 / pat.bpm / 4;
    const totalSteps = Math.floor(durationSec / stepSec);

    if (pat.padOnly) {
      const notes = pat.chordMidi;
      const isCalm = key === "calm";
      notes.forEach((m, idx) => {
        const t0 = now + (isCalm ? idx * 0.45 : idx * 0.15);
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = pat.leadWave;
        osc.frequency.setValueAtTime(midiHz(m), t0);
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(isCalm ? 1600 : 950, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.16, t0 + (isCalm ? 0.06 : 1.1));
        g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        osc.connect(flt).connect(g).connect(master);
        osc.start(t0);
        osc.stop(now + durationSec + 0.05);
      });
      if (isCalm) {
        // Gentle second arpeggio pass halfway through
        notes.forEach((m, idx) => {
          const t0 = now + durationSec * 0.45 + idx * 0.42;
          if (t0 >= now + durationSec - 0.3) return;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(midiHz(m + (idx === notes.length - 1 ? 2 : 0)), t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.14, t0 + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, Math.min(now + durationSec, t0 + 1.8));
          osc.connect(g).connect(master);
          osc.start(t0);
          osc.stop(Math.min(now + durationSec + 0.05, t0 + 1.9));
        });
      }
    } else {
      for (let s = 0; s < totalSteps; s++) {
        const st = s % 16;
        const swingOff = st % 2 === 1 ? pat.swing * stepSec : 0;
        const t = now + s * stepSec + swingOff;
        if (t >= now + durationSec - 0.05) break;

        // Kick
        if (pat.kick.includes(st)) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(key === "techno" ? 160 : 130, t);
          osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
          g.gain.setValueAtTime(0.75, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          osc.connect(g).connect(master);
          osc.start(t);
          osc.stop(t + 0.24);
        }

        // Snare / Clap
        if (pat.snare.includes(st) && this.noiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(key === "80s" ? 1400 : 2000, t);
          bp.Q.setValueAtTime(1.1, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.32, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + (key === "80s" ? 0.2 : 0.12));
          src.connect(bp).connect(g).connect(master);
          src.start(t);
          src.stop(t + 0.22);
        }

        // Hi-hat
        if (pat.hat.includes(st) && this.noiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          const hp = ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.setValueAtTime(7200, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(st % 4 === 2 ? 0.14 : 0.08, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
          src.connect(hp).connect(g).connect(master);
          src.start(t);
          src.stop(t + 0.07);
        }

        // Bass note every half-bar (or 8th pulse on 80s/techno)
        if (st % 4 === 0 || (key === "80s" && st % 2 === 0)) {
          const bMidi = pat.bassMidi[Math.floor(s / 4) % pat.bassMidi.length];
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = key === "techno" || key === "80s" ? "sawtooth" : "triangle";
          osc.frequency.setValueAtTime(midiHz(bMidi), t);
          lp.type = "lowpass";
          lp.frequency.setValueAtTime(key === "techno" ? 520 : 700, t);
          g.gain.setValueAtTime(0.28, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 3.4);
          osc.connect(lp).connect(g).connect(master);
          osc.start(t);
          osc.stop(t + stepSec * 3.6);
        }

        // Chord stab on beat 1 and syncopation
        if (st === 0 || (st === 10 && key !== "techno")) {
          const dur = st === 0 ? stepSec * 6 : stepSec * 3.5;
          for (const m of pat.chordMidi) {
            const osc = ctx.createOscillator();
            const lp = ctx.createBiquadFilter();
            const g = ctx.createGain();
            osc.type = pat.leadWave;
            osc.frequency.setValueAtTime(midiHz(m), t);
            lp.type = "lowpass";
            lp.frequency.setValueAtTime(key === "techno" ? 950 : 1800, t);
            g.gain.setValueAtTime(0.09, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(lp).connect(g).connect(master);
            osc.start(t);
            osc.stop(t + dur + 0.02);
          }
        }
      }
    }

    this.timer = setTimeout(() => {
      this.timer = null;
      this.playingKey = null;
      this.rest();
      const cb = this.onEndCb;
      this.onEndCb = null;
      cb?.();
    }, durationSec * 1000 + 80);
  }
}

export function selfTest(): void {
  const assert = (ok: boolean, m: string) => {
    if (!ok) throw new Error(`stylePreview: ${m}`);
  };
  for (const g of STYLE_GUIDES) {
    const p = patternForStyle(g.key);
    assert(p.bpm >= 60 && p.bpm <= 160 && p.chordMidi.length >= 3, `pattern ${g.key}`);
  }
  const cIdeal = compareStyles(findStyleGuide("house"), findStyleGuide("deep"));
  assert(cIdeal.verdict === "ideal", `house-deep got ${cIdeal.verdict}`);
  const cContrast = compareStyles(findStyleGuide("techno"), findStyleGuide("zen"));
  assert(cContrast.verdict === "contrast", `techno-zen got ${cContrast.verdict}`);
}
