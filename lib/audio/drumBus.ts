import { compSettings, crushCurve, decayLength, driveCurve, filterCut, tuneRate, type BusSet, type ChannelSet } from "../drumDeck";

export function sliceOf(ctx: BaseAudioContext, src: AudioBuffer, start: number, end: number): AudioBuffer {
  const sr = src.sampleRate;
  const total = src.length;
  let startSample = Math.max(0, Math.floor((start - 0.002) * sr));
  let endSample = Math.min(total, Math.ceil(end * sr));
  if (startSample >= total) startSample = Math.max(0, total - 1);
  if (endSample <= startSample) endSample = Math.min(total, startSample + 1);
  const length = Math.max(1, endSample - startSample);
  const out = ctx.createBuffer(src.numberOfChannels, length, sr);
  const fadeInSamples = Math.min(length, Math.max(0, Math.round(0.002 * sr)));
  const fadeOutSamples = Math.min(length, Math.max(0, Math.round(0.005 * sr)));

  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const from = src.getChannelData(ch);
    const to = out.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      let gain = 1;
      if (fadeInSamples > 0 && i < fadeInSamples) {
        gain *= i / Math.max(1, fadeInSamples - 1);
      }
      if (fadeOutSamples > 0 && i >= length - fadeOutSamples) {
        gain *= (length - 1 - i) / Math.max(1, fadeOutSamples - 1);
      }
      const sample = startSample + i < total ? from[startSample + i] : 0;
      to[i] = sample * gain;
    }
  }

  return out;
}

export class DrumBus {
  readonly input: GainNode;
  private readonly ctx: AudioContext;
  private readonly drive: WaveShaperNode;
  private readonly crush: WaveShaperNode;
  private readonly lowpass: BiquadFilterNode;
  private readonly highpass: BiquadFilterNode;
  private readonly comp: DynamicsCompressorNode;
  private readonly makeup: GainNode;
  private readonly roomSend: GainNode;
  private readonly convolver: ConvolverNode;
  private lastDrive: number;
  private lastCrush: number;

  constructor(ctx: AudioContext, dest: AudioNode) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.drive = ctx.createWaveShaper();
    this.crush = ctx.createWaveShaper();
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = "lowpass";
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = "highpass";
    this.comp = ctx.createDynamicsCompressor();
    this.makeup = ctx.createGain();
    this.roomSend = ctx.createGain();
    this.roomSend.gain.value = 0;
    this.convolver = ctx.createConvolver();

    const length = Math.max(1, Math.floor(0.45 * ctx.sampleRate));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-7 * i / length);
      }
    }
    this.convolver.buffer = impulse;

    this.input.connect(this.drive);
    this.drive.connect(this.crush);
    this.crush.connect(this.lowpass);
    this.lowpass.connect(this.highpass);
    this.highpass.connect(this.comp);
    this.comp.connect(this.makeup);
    this.makeup.connect(dest);
    this.makeup.connect(this.roomSend);
    this.roomSend.connect(this.convolver);
    this.convolver.connect(dest);

    this.lastDrive = -1;
    this.lastCrush = -1;
    this.apply({ punch: 0, comp: 0, drive: 0, filter: 0, crush: 0, room: 0, sub: 0, swing: 0, human: 0 });
  }

  apply(set: BusSet): void {
    const now = this.ctx.currentTime;

    if (set.drive !== this.lastDrive) {
      this.drive.curve = set.drive > 0 ? driveCurve(set.drive) : null;
      this.lastDrive = set.drive;
    }
    if (set.crush !== this.lastCrush) {
      this.crush.curve = set.crush > 0 ? crushCurve(set.crush) : null;
      this.lastCrush = set.crush;
    }

    const cut = filterCut(set.filter);
    this.lowpass.frequency.setTargetAtTime(cut.lp, now, 0.02);
    this.highpass.frequency.setTargetAtTime(cut.hp, now, 0.02);

    const comp = compSettings(set.comp);
    this.comp.threshold.setTargetAtTime(comp.threshold, now, 0.02);
    this.comp.ratio.setTargetAtTime(comp.ratio, now, 0.02);
    this.comp.knee.setTargetAtTime(6, now, 0.02);
    this.comp.attack.setTargetAtTime(0.004, now, 0.02);
    this.comp.release.setTargetAtTime(0.12, now, 0.02);
    this.makeup.gain.setTargetAtTime(comp.makeup, now, 0.02);
    this.roomSend.gain.setTargetAtTime(set.room * 0.7, now, 0.02);
  }

  fire(buf: AudioBuffer, at: number, vel: number, ch: ChannelSet, punch: number): void {
    if (ch.mute) return;
    const g = vel * ch.level;
    if (g <= 0) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const rate = tuneRate(ch.tune);
    src.playbackRate.value = rate;

    const gain = this.ctx.createGain();
    if (punch > 0) {
      gain.gain.setValueAtTime(g * (1 + punch * 0.9), at);
      gain.gain.linearRampToValueAtTime(g, at + 0.03);
    } else {
      gain.gain.setValueAtTime(g, at);
    }

    let stopAt: number | null = null;
    if (ch.decay < 1) {
      const len = decayLength(buf.duration / rate, ch.decay);
      const fadeStart = at + Math.max(0.031, len - 0.008);
      gain.gain.setValueAtTime(g, fadeStart);
      gain.gain.linearRampToValueAtTime(0, fadeStart + 0.008);
      stopAt = fadeStart + 0.012;
    }

    src.connect(gain);
    gain.connect(this.input);
    src.onended = () => {
      gain.disconnect();
    };
    src.start(at);
    if (stopAt !== null) src.stop(stopAt);
  }

  sub(at: number, level: number): void {
    if (level <= 0) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(110, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level * 0.8, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    osc.connect(gain);
    gain.connect(this.input);
    osc.start(at);
    osc.stop(at + 0.34);
  }
}
