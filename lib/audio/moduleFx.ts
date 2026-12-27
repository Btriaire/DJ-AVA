// A reverb and an echo for one module's output, the same two knobs on every instrument that has them.
//   input -> dry ------------------------> out
//         -> reverb send -> convolver ---> out
//         -> echo send -> delay (feedback, low-passed) -> out
// The impulse is made, not loaded: a stereo noise tail that fades exponentially.

export function impulseResponse(sampleRate: number, seconds: number, decay: number, seed = 1): Float32Array[] {
  const n = Math.max(1, Math.round(sampleRate * Math.max(0.05, seconds)));
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 * 2 - 1; };
  return [0, 1].map(() => {
    const ch = new Float32Array(n);
    for (let i = 0; i < n; i++) ch[i] = rnd() * Math.pow(1 - i / n, Math.max(0.5, decay)) * (i < 64 ? i / 64 : 1);
    return ch;
  });
}

export class ModuleFx {
  readonly input: GainNode;
  readonly out: GainNode;
  private revSend: GainNode;
  private echoSend: GainNode;
  private delay: DelayNode;
  reverb = 0;
  echo = 0;
  echoTime = 0.375; // seconds

  constructor(private ctx: BaseAudioContext, dest: AudioNode) {
    this.input = new GainNode(ctx, { gain: 1 });
    this.out = new GainNode(ctx, { gain: 1 });
    this.out.connect(dest);
    this.input.connect(this.out);

    const ir = impulseResponse(ctx.sampleRate, 2.4, 3);
    const buf = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
    buf.copyToChannel(ir[0] as Float32Array<ArrayBuffer>, 0);
    buf.copyToChannel(ir[1] as Float32Array<ArrayBuffer>, 1);
    this.revSend = new GainNode(ctx, { gain: 0 });
    const conv = new ConvolverNode(ctx, { buffer: buf });
    const wet = new GainNode(ctx, { gain: 0.7 });
    this.input.connect(this.revSend).connect(conv).connect(wet).connect(this.out);

    this.echoSend = new GainNode(ctx, { gain: 0 });
    this.delay = new DelayNode(ctx, { maxDelayTime: 2, delayTime: this.echoTime });
    const tone = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 3200 });
    const fb = new GainNode(ctx, { gain: 0.38 });
    this.input.connect(this.echoSend).connect(this.delay).connect(tone).connect(this.out);
    tone.connect(fb).connect(this.delay);
  }

  setReverb(v: number) {
    this.reverb = Math.max(0, Math.min(1, v));
    this.revSend.gain.setTargetAtTime(0.8 * this.reverb, this.ctx.currentTime, 0.05);
  }

  setEcho(v: number) {
    this.echo = Math.max(0, Math.min(1, v));
    this.echoSend.gain.setTargetAtTime(0.7 * this.echo, this.ctx.currentTime, 0.05);
  }

  setEchoTime(sec: number) {
    this.echoTime = Math.max(0.05, Math.min(1.5, sec));
    this.delay.delayTime.setTargetAtTime(this.echoTime, this.ctx.currentTime, 0.05);
  }
}
