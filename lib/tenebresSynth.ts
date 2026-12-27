import { THUNDERS, type ThunderKind } from "./tenebresBank";

export function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function brighten(samples: Float32Array, sampleRate: number, random: () => number): void {
  const count = samples.length;
  if (count === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return;
  }

  // Stage 1: smoothed absolute-value envelope.
  const alphaEnv = 1 - Math.exp(-2 * Math.PI * 6 / sampleRate);
  const env = new Float32Array(count);
  let lpEnv = 0;
  let envMax = 0;
  for (let i = 0; i < count; i += 1) {
    const absSample = Math.abs(samples[i]);
    lpEnv += alphaEnv * (absSample - lpEnv);
    if (!Number.isFinite(lpEnv)) {
      lpEnv = 0;
    }
    env[i] = lpEnv;
    if (lpEnv > envMax) {
      envMax = lpEnv;
    }
  }
  if (envMax === 0 || !Number.isFinite(envMax)) {
    return;
  }
  for (let i = 0; i < count; i += 1) {
    env[i] = env[i] / envMax;
    if (!Number.isFinite(env[i])) {
      env[i] = 0;
    }
  }

  // Stage 2: nonlinear excitation and high-passed harmonic material.
  let maxAbs = 0;
  for (let i = 0; i < count; i += 1) {
    const absSample = Math.abs(samples[i]);
    if (absSample > maxAbs) {
      maxAbs = absSample;
    }
  }
  if (!Number.isFinite(maxAbs)) {
    return;
  }

  const hp = new Float32Array(count);
  const alphaDrive = 1 - Math.exp(-2 * Math.PI * 180 / sampleRate);
  let lpDrive = 0;
  for (let i = 0; i < count; i += 1) {
    const sample = samples[i];
    const drive = maxAbs > 0 && Number.isFinite(sample)
      ? Math.tanh(6 * sample / maxAbs)
      : 0;
    lpDrive += alphaDrive * (drive - lpDrive);
    if (!Number.isFinite(lpDrive)) {
      lpDrive = 0;
    }
    hp[i] = drive - lpDrive;
    if (!Number.isFinite(hp[i])) {
      hp[i] = 0;
    }
  }

  // Stage 3: sparse crackle impulses filtered into a mid/high band.
  const pops = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const p = (60 * env[i]) / sampleRate;
    if (p > 0 && random() < p) {
      const impulse = (random() * 2 - 1) * env[i];
      pops[i] = Number.isFinite(impulse) ? impulse : 0;
    }
  }

  const alphaPopHigh = 1 - Math.exp(-2 * Math.PI * 500 / sampleRate);
  const highCut = Math.min(3500, sampleRate * 0.45);
  const alphaPopLow = 1 - Math.exp(-2 * Math.PI * highCut / sampleRate);
  let lpPopHigh = 0;
  let lpPopLow = 0;
  for (let i = 0; i < count; i += 1) {
    const pop = pops[i];
    lpPopHigh += alphaPopHigh * (pop - lpPopHigh);
    if (!Number.isFinite(lpPopHigh)) {
      lpPopHigh = 0;
    }
    const highPop = pop - lpPopHigh;
    lpPopLow += alphaPopLow * (highPop - lpPopLow);
    if (!Number.isFinite(lpPopLow)) {
      lpPopLow = 0;
    }
    pops[i] = lpPopLow;
  }

  // Stage 4: final mix.
  for (let i = 0; i < count; i += 1) {
    const mixed = (samples[i] ?? 0) * 0.1 + (hp[i] ?? 0) * 6.0 * (env[i] ?? 0) + (pops[i] ?? 0) * 12.0;
    samples[i] = Number.isFinite(mixed) ? mixed : 0;
  }
}

export function thunderSamples(kind: ThunderKind, variant: number, sampleRate: number): Float32Array {
  const kindIndex = THUNDERS.findIndex((entry) => entry.id === kind);
  if (kindIndex < 0) {
    return new Float32Array(0);
  }

  const bankEntry = THUNDERS[kindIndex];
  if (bankEntry === undefined || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return new Float32Array(0);
  }

  const seconds = bankEntry.seconds;
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return new Float32Array(0);
  }

  const length = Math.round(seconds * sampleRate);
  if (!Number.isFinite(length) || length <= 0) {
    return new Float32Array(0);
  }

  const samples = new Float32Array(length);
  const safeVariant = Number.isFinite(variant) ? Math.max(0, Math.floor(variant)) : 0;
  const random = seededRand(kindIndex * 1000 + safeVariant * 17 + 1);
  const duration = length / sampleRate;

  const nextWhite = (): number => random() * 2 - 1;

  const onePoleAlpha = (cutoff: number): number => {
    return Math.min(1, Math.max(0, 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate)));
  };

  const makeBrown = (gain: number): ((whiteValue: number) => number) => {
    let state = 0;
    return (whiteValue: number): number => {
      state = state * 0.998 + 0.02 * whiteValue;
      return state * gain;
    };
  };

  const makeLowpass = (cutoff: number): ((input: number) => number) => {
    let state = 0;
    const alpha = onePoleAlpha(cutoff);
    return (input: number): number => {
      state += alpha * (input - state);
      return state;
    };
  };

  if (kind === "crack") {
    const brown = makeBrown(3.5);
    const queueLength = 0.35 + 0.1 * safeVariant;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const whiteValue = nextWhite();
      const brownValue = brown(whiteValue);
      const crackEnvelope = Math.exp(-t / 0.04);
      const queueEnvelope = t <= queueLength ? Math.exp(-t / 0.5) : 0;
      samples[i] = whiteValue * crackEnvelope * 0.9 + brownValue * queueEnvelope * 0.8;
    }
  } else if (kind === "rumble") {
    const brown = makeBrown(3.5);
    const cutoff = Math.max(20, Math.min(sampleRate * 0.45, 140 + 30 * safeVariant));
    const lowpass = makeLowpass(cutoff);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const filtered = lowpass(brown(nextWhite()));
      const envelope = t < 0.15 ? t / 0.15 : Math.exp(-(t - 0.15) / 1.4);
      samples[i] = filtered * envelope;
    }
  } else if (kind === "roll") {
    const brown = makeBrown(3.5);
    const lowpass = makeLowpass(170);
    const bumpCount = 4 + Math.floor(random() * 3);
    const bumpStarts: number[] = [];
    const availableSpan = Math.max(0, duration - 0.05);
    for (let bump = 0; bump < bumpCount; bump++) {
      bumpStarts.push(random() * availableSpan);
    }
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const filtered = lowpass(brown(nextWhite()));
      let envelope = 0;
      for (let bump = 0; bump < bumpCount; bump++) {
        const start = bumpStarts[bump];
        if (start === undefined) {
          continue;
        }
        const local = t - start;
        if (local >= 0) {
          const level = local < 0.3 ? local / 0.3 : Math.exp(-(local - 0.3) / 1.2);
          envelope += level / (bump + 1);
        }
      }
      samples[i] = filtered * envelope;
    }
  } else if (kind === "distant") {
    const brown = makeBrown(3.5);
    const lowpass = makeLowpass(90);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const filtered = lowpass(brown(nextWhite()));
      const envelope = t < 0.6 ? t / 0.6 : Math.exp(-(t - 0.6) / 2.2);
      samples[i] = filtered * envelope * 0.5;
    }
  } else if (kind === "boom") {
    const brown = makeBrown(3.5);
    let phase = 0;
    const startFrequency = 70 + 8 * safeVariant;
    const endFrequency = 28;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const progress = length > 1 ? i / (length - 1) : 0;
      const ratio = endFrequency / startFrequency;
      const frequency = startFrequency * Math.pow(ratio, progress);
      phase += (2 * Math.PI * frequency) / sampleRate;
      const body = Math.sin(phase) * Math.exp(-t / 1.2);
      const noise = brown(nextWhite()) * Math.exp(-t / 0.4) * 0.3;
      samples[i] = body + noise;
    }
  } else {
    return new Float32Array(0);
  }

  brighten(samples, sampleRate, random);
  // Boost perceived power (RMS) before normalization.
  let m = 0;
  for (let i = 0; i < samples.length; i += 1) {
    m = Math.max(m, Math.abs(samples[i] ?? 0));
  }
  if (m > 0 && Number.isFinite(m)) {
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.tanh(4 * (samples[i] ?? 0) / m);
    }
  }
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const value = samples[i] ?? 0;
    const absolute = Math.abs(value);
    if (absolute > peak) {
      peak = absolute;
    }
  }

  if (peak > 0 && Number.isFinite(peak)) {
    const scale = 0.95 / peak;
    for (let i = 0; i < length; i++) {
      samples[i] = (samples[i] ?? 0) * scale;
    }
  }

  const fadeSamples = Math.min(length, Math.max(1, Math.round(0.05 * sampleRate)));
  const fadeStart = length - fadeSamples;
  const fadeSpan = Math.max(1, length - 1 - fadeStart);
  for (let i = fadeStart; i < length; i++) {
    samples[i] = (samples[i] ?? 0) * ((length - 1 - i) / fadeSpan);
  }

  for (let i = 0; i < length; i++) {
    const value = samples[i];
    if (value === undefined || !Number.isFinite(value)) {
      samples[i] = 0;
    }
  }

  return samples;
}
