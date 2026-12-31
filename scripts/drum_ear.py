"""Detect drum hits in a separated drum stem with a small trained network.

The network has two hidden ReLU layers and 8 sigmoid outputs, one per PARTS
entry. Weights live in drum_ear.npz next to this file: w0..w2 (int8, scaled
by s0..s2 per output column), b0..b2 (float32 biases) and th (8 thresholds).
"""

from functools import lru_cache
import os

import librosa
import numpy as np

SR, HOP, BANDS = 22050, 256, 48
PARTS = ("kick", "snare", "clap", "rim", "hat", "open", "tom", "cymbal")
GR = [(k, k + 1) for k in range(-4, 7)] + [(7, 10), (10, 14), (14, 20), (20, 28)]
FAMILY = (0, 1, 1, 1, 2, 2, 1, 2)
BAND = (slice(0, 7), slice(8, 36), slice(8, 36), slice(8, 36),
        slice(32, 48), slice(32, 48), slice(3, 18), slice(32, 48))
BLOCK = 4096
NPZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "drum_ear.npz")


def frames(y):
    """Log-mel frames, normalized and clipped, shape (BANDS, frames)."""
    FB = librosa.filters.mel(sr=SR, n_fft=1024, n_mels=BANDS, fmin=30, fmax=11000)
    M = FB @ (np.abs(librosa.stft(y, n_fft=1024, hop_length=HOP)) ** 2)
    L = 10 * np.log10(M + 1e-10)
    top = np.percentile(L.max(0), 98)
    return np.clip((L - top) / 30 + 1.3, -1, 1.5).astype(np.float32)


def _cum(L):
    Q = np.pad(L, ((0, 0), (4, 28)), mode="edge")
    return np.concatenate([np.zeros((BANDS, 1)), np.cumsum(Q, 1, dtype=np.float64)], 1)


def _patches(C, a, b):
    i = np.arange(a, b) + 4
    X = np.stack([(C[:, i + q] - C[:, i + p]) / (q - p) for p, q in GR], 1)
    return X.transpose(2, 0, 1).reshape(len(i), -1).astype(np.float32)


def patches(L, a, b):
    """Input rows for frames a..b-1, shape (b-a, BANDS * len(GR))."""
    return _patches(_cum(L), a, b)


def probs(L, net):
    """Run the network on all frames, returns float32 (frames, 8)."""
    weights, biases, _ = net
    C = _cum(L)
    n = L.shape[1]
    out = np.empty((n, 8), dtype=np.float32)
    last = len(weights) - 1
    for a in range(0, n, BLOCK):
        b = min(a + BLOCK, n)
        x = _patches(C, a, b)
        for k, (W, bb) in enumerate(zip(weights, biases)):
            z = x @ W + bb
            if k < last:
                x = np.maximum(z, 0)
            else:
                x = 1 / (1 + np.exp(-np.clip(z, -30, 30)))
        out[a:b] = x
    return out


@lru_cache(maxsize=1)
def load():
    """Load the trained weights from drum_ear.npz beside this file."""
    with np.load(NPZ) as z:
        w = [z["w%d" % k].astype(np.float32) for k in range(3)]
        s = [z["s%d" % k].astype(np.float32).reshape(1, -1) for k in range(3)]
        b = [z["b%d" % k].astype(np.float32) for k in range(3)]
        th = z["th"].astype(np.float32)
    return [w[k] * s[k] for k in range(3)], b, th


def pick(p, th):
    """Peak picking on a smoothed curve, min 4 frames between hits."""
    s = p.copy()
    s[1:] = (p[1:] + p[:-1]) / 2
    out = []
    last = -10 ** 9
    for i in range(1, len(s) - 1):
        if s[i] < th:
            continue
        if s[i] < s[max(0, i - 3):i + 4].max():
            continue
        if i - last < 4:
            continue
        out.append((i, float(s[i])))
        last = i
    return out


def hits(y, sense=0):
    """Return sorted [time, strength, family, part] hits for a mono signal."""
    y = np.asarray(y, dtype=np.float32)
    if y.size < 2048 or float(np.max(np.abs(y))) < 1e-3:
        return []
    L = frames(y)
    net = load()
    P = probs(L, net)
    ths = net[2]
    res = []
    for c in range(8):
        th = float(np.clip(ths[c] * (1 - 0.2 * sense), 0.05, 0.95))
        pk = pick(P[:, c], th)
        if not pk:
            continue
        sl = BAND[c]
        es = [float(np.mean(10 ** ((L[sl, i:i + 4].max(1) - 1.3) * 30 / 20))) for i, _ in pk]
        ref = max(float(np.percentile(es, 90)), 1e-12)
        fam = FAMILY[c]
        for (i, _), e in zip(pk, es):
            t = round(max(0.0, (i - 0.5) * HOP / SR), 3)
            v = round(float(np.clip(e / ref, 0.05, 1) ** 0.6), 2)
            res.append([t, v, fam, c])
    res.sort(key=lambda r: r[0])
    return res


def _synth(rng):
    """4 s pattern: kick every 0.5 s, hat every 0.25 s with 0.125 s offset."""
    n = 4 * SR
    y = np.zeros(n, np.float32)
    kt = np.arange(int(0.2 * SR)) / SR
    f = 55.0 + 105.0 * np.exp(-kt / 0.02)
    kick = 0.9 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-kt / 0.05)
    kick = kick.astype(np.float32)
    for k in range(8):
        i0 = int(round(k * 0.5 * SR))
        m = min(len(kick), n - i0)
        y[i0:i0 + m] += kick[:m]
    hl = int(0.03 * SR)
    for k in range(16):
        i0 = int(round((0.125 + 0.25 * k) * SR))
        if i0 >= n:
            continue
        h = np.diff(np.diff(rng.standard_normal(hl))).astype(np.float32)
        h *= 0.3 / (float(np.abs(h).max()) + 1e-9)
        m = min(len(h), n - i0)
        y[i0:i0 + m] += h[:m]
    return y


def self_test():
    """Sanity checks on probs, pick, patches, silence guard and real weights."""
    rng = np.random.default_rng(0)
    # Zero network must output 0.5 everywhere
    net = ([np.zeros((BANDS * len(GR), 16), np.float32),
            np.zeros((16, 16), np.float32),
            np.zeros((16, 8), np.float32)],
           [np.zeros(16, np.float32), np.zeros(16, np.float32), np.zeros(8, np.float32)],
           np.zeros(8, np.float32))
    L = np.linspace(-1, 1, BANDS * 120, dtype=np.float32).reshape(BANDS, 120)
    P = probs(L, net)
    assert P.shape == (120, 8) and float(np.abs(P - 0.5).max()) < 1e-6

    # Pick: two bumps, weak third one ignored, double within 4 frames merged
    p = np.zeros(100, np.float32)
    p[10:12] = 0.9
    p[50:52] = 0.9
    p[53:55] = 0.9
    p[70:72] = 0.3
    got = [i for i, _ in pick(p, 0.5)]
    assert got == [11, 51], got

    # Patches on a ramp: pair (0,1) gives frame index, pair (7,10) gives frame+8
    T = 300
    R = np.tile(np.arange(T, dtype=np.float32), (BANDS, 1))
    X = patches(R, 10, 100)
    c01 = GR.index((0, 1))
    c710 = GR.index((7, 10))
    idx = np.arange(10, 100, dtype=np.float32)
    assert np.allclose(X[:, c01], idx)
    assert np.allclose(X[:, c710], idx + 8)

    # Silence guard
    assert hits(np.zeros(SR)) == []

    # Full synthetic pattern if the weights are present
    if os.path.exists(NPZ):
        H = hits(_synth(rng))
        kicks = [h[0] for h in H if h[3] == 0]
        found = sum(1 for k in range(8)
                    if any(abs(t - 0.5 * k) <= 0.035 for t in kicks))
        assert found >= 6, "kicks %d/8" % found
        fams = {h[2] for h in H}
        assert 0 in fams and 2 in fams, "families %s" % sorted(fams)

    print("drum_ear ok")


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["test"]:
        self_test()
    else:
        print(hits(librosa.load(sys.argv[1], sr=SR, mono=True)[0]))
