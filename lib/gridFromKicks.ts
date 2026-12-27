
export interface GridFix { offset: number; shiftSteps: number; confidence: number }

export function kickGridOffset(kicks: number[], bpm: number, offset: number): GridFix | null {
  if (bpm <= 0 || kicks.length < 8) return null;
  const beat = 60 / bpm;
  let sumCos = 0;
  let sumSin = 0;
  for (const t of kicks) {
    const phase = ((t - offset) / beat) % 1;
    const a = 2 * Math.PI * phase;
    sumCos += Math.cos(a);
    sumSin += Math.sin(a);
  }
  const n = kicks.length;
  const meanCos = sumCos / n;
  const meanSin = sumSin / n;
  const R = Math.sqrt(meanCos * meanCos + meanSin * meanSin);
  const mu = Math.atan2(meanSin, meanCos);
  let delta = (mu / (2 * Math.PI)) * beat;
  if (delta > beat / 2) delta -= beat;
  if (delta < -beat / 2) delta += beat;
  let newOffset = (offset + delta) % beat;
  if (newOffset < 0) newOffset += beat;
  const shiftSteps = Math.round(delta / (beat / 4));
  return { offset: newOffset, shiftSteps, confidence: R };
}

export function needsGridFix(fix: GridFix | null): boolean {
  return fix !== null && fix.confidence >= 0.5 && Math.abs(fix.shiftSteps) >= 1;
}

export function gridFromKicksTest(): string[] {
  const failures: string[] = [];
  const bpm = 120;
  const beat = 60 / bpm;

  const kicks1: number[] = [];
  for (let i = 0; i < 16; i++) kicks1.push(0.125 + i * 0.5);
  const fix1 = kickGridOffset(kicks1, bpm, 0);
  if (fix1 === null) {
    failures.push("test1: expected non-null fix");
  } else {
    if (Math.abs(fix1.offset - 0.125) > 0.005) failures.push(`test1: offset ${fix1.offset} not within 0.005 of 0.125`);
    if (fix1.shiftSteps !== 1) failures.push(`test1: shiftSteps ${fix1.shiftSteps} not 1`);
    if (fix1.confidence <= 0.95) failures.push(`test1: confidence ${fix1.confidence} not > 0.95`);
    if (!needsGridFix(fix1)) failures.push("test1: needsGridFix should be true");
  }

  const kicks2: number[] = [];
  for (let i = 0; i < 16; i++) kicks2.push(i * 0.5);
  const fix2 = kickGridOffset(kicks2, bpm, 0);
  if (fix2 === null) {
    failures.push("test2: expected non-null fix");
  } else {
    const dist0 = Math.abs(fix2.offset);
    const distBeat = Math.abs(fix2.offset - beat);
    if (dist0 > 0.005 && distBeat > 0.005) failures.push(`test2: offset ${fix2.offset} not within 0.005 of 0 or 0.5`);
    if (fix2.shiftSteps !== 0) failures.push(`test2: shiftSteps ${fix2.shiftSteps} not 0`);
    if (needsGridFix(fix2)) failures.push("test2: needsGridFix should be false");
  }

  const kicks3: number[] = [];
  for (let i = 0; i < 16; i++) kicks3.push(i * 0.5 + ((i * 7919) % 100) / 200);
  const fix3 = kickGridOffset(kicks3, bpm, 0);
  if (fix3 === null) {
    failures.push("test3: expected non-null fix");
  } else {
    if (fix3.confidence >= 0.5) failures.push(`test3: confidence ${fix3.confidence} not < 0.5`);
    if (needsGridFix(fix3)) failures.push("test3: needsGridFix should be false");
  }

  const kicks4: number[] = [];
  for (let i = 0; i < 5; i++) kicks4.push(i * 0.5);
  const fix4 = kickGridOffset(kicks4, bpm, 0);
  if (fix4 !== null) failures.push("test4: expected null for 5 kicks");

  return failures;
}
