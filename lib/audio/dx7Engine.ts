import { dx7Patch, type Dx7Patch } from "./dx7Patches";

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();
const ready = (ctx: BaseAudioContext) => {
  let p = loaded.get(ctx);
  if (!p) { p = ctx.audioWorklet.addModule("/dx7-worklet.js"); loaded.set(ctx, p); }
  return p;
};

// The 6-operator FM voice bank (public/dx7-worklet.js) on the audio thread. Notes carry the context time they start at
// and the time the key goes up, so they land on the beat to the sample. Until the worklet is loaded, messages wait in a short queue.
export class Dx7Synth {
  private node: AudioWorkletNode | null = null;
  private queue: object[] = [];
  private nextId = 1;
  patch: Dx7Patch = dx7Patch("epiano1");
  private bright = 1;

  constructor(private readonly ctx: AudioContext, dest: AudioNode) {
    ready(ctx).then(() => {
      this.node = new AudioWorkletNode(ctx, "dx7-processor", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      this.node.connect(dest);
      this.node.port.postMessage({ type: "patch", patch: this.patch });
      this.node.port.postMessage({ type: "bright", bright: this.bright });
      for (const m of this.queue) this.node.port.postMessage(m);
      this.queue = [];
    }).catch((e) => console.warn("[dx7] worklet indisponible :", (e as Error).message));
  }

  private send(m: object) {
    if (this.node) this.node.port.postMessage(m);
    else if (this.queue.length < 64) this.queue.push(m);
  }

  setPatch(p: Dx7Patch) { this.patch = p; this.send({ type: "patch", patch: p }); }
  setBright(b: number) { this.bright = b; this.send({ type: "bright", bright: b }); }

  play(notes: number[], at: number, dur: number, vel: number) {
    const start = Math.max(at, this.ctx.currentTime);
    for (const midi of notes) {
      const id = this.nextId++;
      this.send({ type: "on", midi, vel, id, at: start });
      this.send({ type: "off", id, at: start + Math.max(0.03, dur) });
    }
  }

  allOff() { this.send({ type: "alloff" }); }
}
