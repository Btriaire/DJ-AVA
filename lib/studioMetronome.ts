export class StudioMetronome {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastBeat = -1;

  constructor(private ctx: AudioContext, private out: AudioNode) {}

  start(position: () => number, beatSec: number, phaseSec: number): void {
    this.stop();
    if (beatSec <= 0.15) return;
    this.lastBeat = -1;
    this.timer = setInterval(() => {
      const idx = Math.floor((position() - phaseSec) / beatSec);
      if (idx !== this.lastBeat && idx >= 0) {
        this.lastBeat = idx;
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = idx % 4 === 0 ? 1250 : 820;
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.out);
        const now = this.ctx.currentTime;
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
        osc.start(now);
        osc.stop(now + 0.04);
      }
    }, 25);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export class StudioMicRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  get recording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  async start(atSec: number): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("Micro indisponible dans ce navigateur.");
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
    this.chunks = [];
    this.startedAt = atSec;
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };
    this.recorder.start();
  }

  async stop(ctx: AudioContext): Promise<{ buf: AudioBuffer; start: number } | null> {
    if (!this.recorder || this.recorder.state !== 'recording') {
      return null;
    }
    const recorder = this.recorder;
    this.recorder = null;
    const stream = this.stream;
    this.stream = null;
    const start = this.startedAt;
    this.startedAt = 0;

    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.stop();
    await stopped;

    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    if (this.chunks.length === 0) {
      return null;
    }

    const blob = new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' });
    this.chunks = [];
    const arrayBuffer = await blob.arrayBuffer();
    const buf = await ctx.decodeAudioData(arrayBuffer);
    return { buf, start };
  }

  abort(): void {
    if (this.recorder && this.recorder.state === 'recording') {
      this.recorder.stop();
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
    }
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    this.startedAt = 0;
  }
}
