export const SPECTRUM_BANDS = 20;

export interface PadSpectrumData {
    bands: number[];
    peakHz: number;
    centroidHz: number;
}

export function bandEdges(bands = SPECTRUM_BANDS, lo = 40, hi = 16000): number[] {
    const edges: number[] = [];
    for (let i = 0; i <= bands; i++) {
        edges.push(lo * (hi / lo) ** (i / bands));
    }
    return edges;
}

export function fft(re: Float64Array, im: Float64Array): void {
    const N = re.length;
    if (N !== im.length || (N & (N - 1)) !== 0) {
        throw new Error("FFT length must be a power of 2 and re and im must have the same length");
    }

    // Bit-reverse permutation
    for (let i = 1, j = 0; i < N; i++) {
        let bit = N >> 1;
        for (; j & bit; bit >>= 1) {
            j ^= bit;
        }
        j ^= bit;

        if (i < j) {
            [re[i], re[j]] = [re[j], re[i]];
            [im[i], im[j]] = [im[j], im[i]];
        }
    }

    // Butterfly operations
    for (let len = 2; len <= N; len <<= 1) {
        const halfLen = len >> 1;
        const angle = -2 * Math.PI / len;
        for (let i = 0; i < N; i += len) {
            for (let k = 0; k < halfLen; k++) {
                const reTwiddle = Math.cos(angle * k);
                const imTwiddle = Math.sin(angle * k);
                const reEven = re[i + k];
                const imEven = im[i + k];
                const reOdd = re[i + k + halfLen] * reTwiddle - im[i + k + halfLen] * imTwiddle;
                const imOdd = re[i + k + halfLen] * imTwiddle + im[i + k + halfLen] * reTwiddle;
                re[i + k] = reEven + reOdd;
                im[i + k] = imEven + imOdd;
                re[i + k + halfLen] = reEven - reOdd;
                im[i + k + halfLen] = imEven - imOdd;
            }
        }
    }
}

export function padSpectrum(x: Float32Array, sampleRate: number, start: number, len: number, bands = SPECTRUM_BANDS): PadSpectrumData {
    const N = 4096;
    const from = Math.max(0, Math.round(start));
    const end = Math.min(x.length, Math.round(start) + Math.round(len));

    if (end - from < 8) {
        return { bands: new Array(bands).fill(0), peakHz: 0, centroidHz: 0 };
    }

    const n = end - from;
    const F = n <= N ? 1 : 6;
    const power = new Float64Array(N / 2 + 1).fill(0);

    for (let j = 0; j < F; j++) {
        const startImage = F === 1 ? from : from + Math.round(j * (n - N) / (F - 1));
        const m = Math.min(N, end - startImage);
        const re = new Float64Array(N).fill(0);
        const im = new Float64Array(N).fill(0);

        for (let i = 0; i < m; i++) {
            const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.max(1, m - 1));
            re[i] = x[startImage + i] * w;
        }

        fft(re, im);

        for (let k = 0; k <= N / 2; k++) {
            power[k] += re[k] ** 2 + im[k] ** 2;
        }
    }

    const edges = bandEdges(bands);
    const bandValues = new Array(bands).fill(0);

    for (let b = 0; b < bands; b++) {
        const lowEdge = edges[b];
        const highEdge = edges[b + 1];
        let sum = 0;
        let count = 0;

        for (let k = 1; k <= N / 2; k++) {
            const freq = k * sampleRate / N;
            if (freq >= lowEdge && freq < highEdge) {
                sum += power[k];
                count++;
            }
        }

        if (count > 0) {
            bandValues[b] = sum / count;
        } else {
            const centerFreq = Math.sqrt(lowEdge * highEdge);
            const k = Math.max(1, Math.min(Math.round(centerFreq * N / sampleRate), N / 2));
            bandValues[b] = power[k];
        }
    }

    const db = bandValues.map(val => 10 * Math.log10(val + 1e-20));
    const maxDb = Math.max(...db);

    if (maxDb < -90) {
        return { bands: new Array(bands).fill(0), peakHz: 0, centroidHz: 0 };
    }

    const normalizedBands = db.map(val => Math.min(1, Math.max(0, (val - (maxDb - 48)) / 48)));

    let peakHz = 0;
    let maxPower = 0;

    for (let k = 2; k <= N / 2; k++) {
        const freq = k * sampleRate / N;
        if (freq >= 40 && freq <= 16000 && power[k] > maxPower) {
            maxPower = power[k];
            peakHz = freq;
        }
    }

    let centroidHz = 0;
    let sumPower = 0;
    let weightedSum = 0;

    for (let k = 1; k <= N / 2; k++) {
        const freq = k * sampleRate / N;
        if (freq >= 40 && freq <= 16000) {
            sumPower += power[k];
            weightedSum += freq * power[k];
        }
    }

    if (sumPower > 0) {
        centroidHz = weightedSum / sumPower;
    }

    return { bands: normalizedBands, peakHz, centroidHz };
}

export function hzLabel(hz: number): string {
    if (!Number.isFinite(hz) || hz <= 0) {
        return "";
    }
    if (hz < 1000) {
        return `${Math.round(hz)} Hz`;
    }
    return `${(hz / 1000).toFixed(1).replace(".", ",")} kHz`;
}

const cache = new WeakMap<AudioBuffer, Map<string, PadSpectrumData>>();

export function spectrumOfBuffer(buf: AudioBuffer, startSec: number, durSec: number): PadSpectrumData {
    let m = cache.get(buf);
    if (!m) {
        m = new Map<string, PadSpectrumData>();
        cache.set(buf, m);
    }

    const key = `${Math.round(startSec * 1000)}|${Math.round(durSec * 1000)}`;
    if (m.has(key)) {
        return m.get(key)!;
    }

    const sr = buf.sampleRate;
    const data = padSpectrum(buf.getChannelData(0), sr, Math.round((startSec - 0.003) * sr), Math.round(durSec * sr));
    m.set(key, data);
    return data;
}
