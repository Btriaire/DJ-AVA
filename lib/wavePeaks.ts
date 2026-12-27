export function peaksOf(data: Float32Array, from: number, to: number, n: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(n * 2 * 4));
  const len = data.length;
  const f = Math.max(0, Math.min(len, from));
  const t = Math.max(0, Math.min(len, to));
  if (t <= f) {
    return out;
  }
  for (let i = 0; i < n; i++) {
    const a = f + Math.floor(i * (t - f) / n);
    let b = Math.max(a + 1, f + Math.floor((i + 1) * (t - f) / n));
    if (b > t) b = t;
    const span = b - a;
    const stride = Math.max(1, Math.floor(span / 400));
    let mn = Infinity;
    let mx = -Infinity;
    for (let j = a; j < b; j += stride) {
      const v = data[j];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    out[i * 2] = mn;
    out[i * 2 + 1] = mx;
  }
  return out;
}

export function playProgress(now: number, at: number, rate: number, length: number, loop: boolean): number | null {
  if (now < at || !(length > 0) || !(rate > 0)) {
    return null;
  }
  const elapsed = (now - at) * rate;
  if (loop) {
    return (elapsed % length) / length;
  }
  if (elapsed > length) {
    return null;
  }
  return elapsed / length;
}
