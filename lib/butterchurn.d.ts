declare module "butterchurn" {
  export interface Visualizer {
    connectAudio(n: AudioNode): void; disconnectAudio(n: AudioNode): void; loadPreset(p: object, blend: number): void;
    setRendererSize(w: number, h: number): void; launchSongTitleAnim(t: string): void; render(): void;
  }
  const b: { createVisualizer(c: AudioContext, canvas: HTMLCanvasElement, o: { width: number; height: number; pixelRatio?: number }): Visualizer };
  export default b;
}
declare module "butterchurn-presets" { const p: { getPresets(): Record<string, object> }; export default p; }
declare module "butterchurn-presets/lib/*" { const p: { getPresets(): Record<string, object> }; export default p; }
