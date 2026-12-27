

export class SessionTimer {
  private master: GainNode;
  private timeoutId: number | null = null;
  private startTime: number | null = null;
  private endTime: number | null = null;
  private originalGain: number | null = null;

  constructor(master: GainNode) {
    this.master = master;
  }

  start(minutes: number, fadeSec: number): void {
    this.cancel();

    minutes = Math.max(1, Math.min(240, minutes));
    fadeSec = Math.max(5, Math.min(300, Math.min(fadeSec, minutes * 60)));

    const now = this.master.context.currentTime;
    const duration = minutes * 60;
    this.startTime = now;
    this.endTime = now + duration;
    this.originalGain = this.master.gain.value;

    this.timeoutId = window.setTimeout(() => {
      const fadeStart = this.endTime! - fadeSec;
      const currentTime = this.master.context.currentTime;

      if (currentTime < fadeStart) {
        this.master.gain.setValueAtTime(this.originalGain!, currentTime);
        this.master.gain.linearRampToValueAtTime(0, this.endTime!);
      } else {
        this.master.gain.setValueAtTime(this.originalGain!, currentTime);
        this.master.gain.linearRampToValueAtTime(0, currentTime + fadeSec);
      }
    }, (duration - fadeSec) * 1000);
  }

  cancel(): void {
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }

    if (this.startTime !== null && this.endTime !== null) {
      const now = this.master.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(this.originalGain!, now + 0.5);
    }

    this.startTime = null;
    this.endTime = null;
    this.originalGain = null;
  }

  remaining(): number | null {
    if (this.startTime === null || this.endTime === null) {
      return null;
    }

    const now = this.master.context.currentTime;
    const remaining = this.endTime - now;

    return remaining > 0 ? remaining : 0;
  }

  get running(): boolean {
    return this.startTime !== null && this.endTime !== null && this.master.context.currentTime < this.endTime;
  }
}
