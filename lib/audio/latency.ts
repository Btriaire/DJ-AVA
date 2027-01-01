// The time between a key and its sound: which buffer the sound card is asked for, and what to say about it.
export type LatencyMode = "short" | "safe";

export const latencyMode = (): LatencyMode => {
  try {
    const v = localStorage.getItem("djsynth.latency");
    return v === "short" ? "short" : "safe";
  } catch {
    return "safe";
  }
};

export function setLatencyMode(m: LatencyMode): void {
  try {
    localStorage.setItem("djsynth.latency", m);
  } catch {
    // ignore
  }
};

export const latencyHint = (m: LatencyMode = latencyMode()): AudioContextLatencyCategory | number =>
  m === "safe" ? 0.02 : 0; // 0: the smallest buffer the card accepts, 2.7 ms: any engine at work on an 8 GB Mac made the songs crackle, so it is only for playing by hand, when asked

export const LOOKAHEAD = 0.006; // seconds a DynamicsCompressor always waits, even at rest: the limiter of the mix

export function latencyAdvice(ms: number): string {
  if (ms > 80) {
    return "Casque ou enceinte sans fil : c'est lui qui retarde le son. Avec un fil, ou sur les haut-parleurs du Mac, le retard tombe vers 30 ms.";
  }
  return "Temps entre la touche et le son. Clique pour changer : « sûr » (conseillé) évite les craquements, « court » répond plus vite pour jouer au clavier, sur un Mac au repos.";
}

export function selfTest(): void {
  const shortHint = latencyHint("short");
  const safeHint = latencyHint("safe");
  if (shortHint !== 0) throw new Error("latency: short hint should be 0");
  if (safeHint !== 0.02) throw new Error("latency: the safe buffer leaves 20 ms");

  const lowAdvice = latencyAdvice(30);
  const highAdvice = latencyAdvice(100);
  if (lowAdvice !== "Temps entre la touche et le son. Clique pour changer : « sûr » (conseillé) évite les craquements, « court » répond plus vite pour jouer au clavier, sur un Mac au repos.") {
    throw new Error("latency: low advice mismatch");
  }
  if (highAdvice !== "Casque ou enceinte sans fil : c'est lui qui retarde le son. Avec un fil, ou sur les haut-parleurs du Mac, le retard tombe vers 30 ms.") {
    throw new Error("latency: high advice mismatch");
  }

  try {
    localStorage.removeItem("djsynth.latency");
  } catch {
    // ignore
  }
  const currentMode = latencyMode();
  if (currentMode !== "safe") {
    throw new Error("latency: default mode should be safe");
  }
}
