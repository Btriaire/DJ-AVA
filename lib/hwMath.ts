export const KNOB_SWEEP = 270;

export function knobArc(norm: number, bipolar: boolean): [number, number] {
  const a = angleOfNorm(norm);
  if (bipolar) return a >= 0 ? [0, a] : [a, 0];
  return [-135, a];
}

export function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const span = to - from;
  if (span < 0.5) return "";
  const large = span > 180 ? 1 : 0;
  const rad = (d: number) => (d * Math.PI) / 180;
  const rnd = (v: number) => Math.round(v * 100) / 100;
  const x1 = cx + r * Math.sin(rad(from));
  const y1 = cy - r * Math.cos(rad(from));
  const x2 = cx + r * Math.sin(rad(to));
  const y2 = cy - r * Math.cos(rad(to));
  return `M${rnd(x1)} ${rnd(y1)} A${rnd(r)} ${rnd(r)} 0 ${large} 1 ${rnd(x2)} ${rnd(y2)}`;
}
export const VU_REF = 0.25;

export function angleOfNorm(norm: number): number {
    if (!isFinite(norm)) {
        norm = 0;
    }
    return -135 + Math.max(0, Math.min(1, norm)) * 270;
}

export function normOf(value: number, min: number, max: number): number {
    if (!isFinite(value) || !isFinite(min) || !isFinite(max) || max <= min) {
        return 0;
    }
    return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

export function valueOfNorm(norm: number, min: number, max: number): number {
    return min + Math.max(0, Math.min(1, norm)) * (max - min);
}

export function knobTicks(count: number, min: number, max: number): { angle: number; value: number }[] {
    count = Math.trunc(count);
    if (count < 1) {
        return [];
    }
    const ticks = [];
    for (let i = 0; i < count; i++) {
        const norm = i / (count - 1);
        ticks.push({
            angle: angleOfNorm(norm),
            value: valueOfNorm(norm, min, max)
        });
    }
    return ticks;
}

export function nudge(value: number, min: number, max: number, steps: number, fine: boolean): number {
    if (max <= min) {
        return min;
    }
    const stepSize = (max - min) / 100 / (fine ? 10 : 1);
    const newValue = value + steps * stepSize;
    return Math.max(min, Math.min(max, newValue));
}

export function ampToVu(amp: number): number {
    if (!isFinite(amp) || amp <= 0) {
        return -120;
    }
    return 20 * Math.log10(amp / VU_REF);
}

export function vuLabel(vu: number): string {
    if (!isFinite(vu) || vu <= -120) {
        return "-∞ VU";
    }
    const roundedVu = Math.round(vu);
    if (roundedVu === 0) {
        return "0 VU";
    }
    return `${roundedVu > 0 ? "+" : ""}${roundedVu} VU`;
}

export function vuAngle(vu: number): number {
    if (!isFinite(vu) || vu <= -20) {
        return -50;
    }
    if (vu >= 3) {
        return 50;
    }
    const anchors = [
        { vu: -20, angle: -50 },
        { vu: -10, angle: -30 },
        { vu: -7, angle: -17 },
        { vu: -5, angle: -7 },
        { vu: -3, angle: 3 },
        { vu: -2, angle: 9 },
        { vu: -1, angle: 16 },
        { vu: 0, angle: 24 },
        { vu: 1, angle: 32 },
        { vu: 2, angle: 41 },
        { vu: 3, angle: 50 }
    ];
    for (let i = 0; i < anchors.length - 1; i++) {
        if (vu >= anchors[i].vu && vu <= anchors[i + 1].vu) {
            const ratio = (vu - anchors[i].vu) / (anchors[i + 1].vu - anchors[i].vu);
            return anchors[i].angle + ratio * (anchors[i + 1].angle - anchors[i].angle);
        }
    }
    return anchors[anchors.length - 1].angle;
}

export function ballistic(prev: number, target: number, dt: number, tau: number): number {
    if (dt <= 0) {
        return prev;
    }
    if (tau <= 0) {
        return target;
    }
    return prev + (target - prev) * (1 - Math.exp(-dt / tau));
}

// A stepped knob: the value of the nearest of n evenly spaced positions from min to max (n < 2 leaves the value alone).
export function snapToDetent(value: number, min: number, max: number, n: number): number {
  if (!(n >= 2) || !(max > min) || !Number.isFinite(value)) return value;
  const k = Math.round(((Math.max(min, Math.min(max, value)) - min) / (max - min)) * (Math.trunc(n) - 1));
  return min + (k * (max - min)) / (Math.trunc(n) - 1);
}
