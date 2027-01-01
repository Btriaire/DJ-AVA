"""Stem Fission v1-Small (Meta, MIT) on a Mac with 8 GB: the released network rewritten for MLX (scripts/fission_net.py).
The reference code asks for 10 GB here; this one reads the song with the encoder first, lets it go, then separates: about 1 GB.
separate_fission.py in.wav outdir [--fine] -> outdir/<name>/<stem>.wav ; same pace file as separate_gently.py
Weights: ~/.djsynth-stems/fission/{encoder,separator}.safetensors (made by scripts/install_fission.py)"""
import os, sys, tempfile, time, wave
import numpy as np
from separate_gently import RATE, lay, pace, read

HOME = os.environ.get("FISSION_HOME") or os.path.expanduser("~/.djsynth-stems/fission")
STEMS = ("drums", "bass", "other", "vocals")
CHUNK, HOP, FFT, BATCH = 8 * RATE, 441, 2048, 24  # BATCH: chunks read before the encoder gives its place to the separator
WIN = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(FFT) / FFT)).astype("f4")

def chunks(n, keep):
    """[from, to) kept, and where its 8 s begin (before the song and after it, the sound is mirrored)"""
    edge = (CHUNK - keep) // 2
    return [(s, min(n, s + keep), s - edge) for s in range(0, n, keep)]

def hear(path, n, a):
    lo, hi = max(0, a), min(n, a + CHUNK)
    y = read(path, lo, hi)
    want = (lo - a, a + CHUNK - hi)
    return np.pad(y, ((0, 0), want), mode="reflect" if max(want) < y.shape[1] else "constant")

def stft(y):  # (2, time) -> (2, frames, 1025), as torch.stft centred
    y = np.pad(y, ((0, 0), (FFT // 2, FFT // 2)), mode="reflect")
    f = np.lib.stride_tricks.sliding_window_view(y, FFT, axis=1)[:, ::HOP] * WIN
    return np.fft.rfft(f, axis=-1).astype("c8")

def istft(z, n):
    f = np.fft.irfft(z, FFT, axis=-1).astype("f4") * WIN
    out, sq = np.zeros((len(z), FFT + HOP * (z.shape[1] - 1)), "f4"), np.zeros(FFT + HOP * (z.shape[1] - 1), "f4")
    for i in range(z.shape[1]):
        out[:, i * HOP:i * HOP + FFT] += f[:, i]
        sq[i * HOP:i * HOP + FFT] += WIN ** 2
    a = FFT // 2
    return out[:, a:a + n] / np.maximum(sq[a:a + n], 1e-8)

def log_mel(y, sinc, width, mel):  # stereo at 44.1 kHz -> (1, 800, 128) at 24 kHz, as the reference (torchaudio resample, slaney mel)
    x = np.pad(y.mean(0), (width, width + 147))
    x = (np.lib.stride_tricks.sliding_window_view(x, sinc.shape[1])[::147] @ sinc.T).reshape(-1)[:int(np.ceil(80 * y.shape[1] / 147))]
    x = np.pad(x, (392, 392), mode="reflect")
    w = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(1024) / 1024)).astype("f4")
    m = np.sqrt(np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, 1024)[::240] * w)) ** 2 + 1e-9) @ mel
    return ((np.log(np.maximum(m, 1e-5)) + 4.089994845986366) / 2.0242277159094813)[None].astype("f4")

def at_frames(f, frames):  # encoder steps -> one line per separator frame, each normalised
    p = np.clip((np.arange(frames) * (HOP / RATE) * 24000 - 959 / 2) / 960, 0, len(f) - 1)
    l = p.astype(int); k = (p - l).astype("f4")[:, None, None]
    x = f[l] * (1 - k) + f[np.minimum(l + 1, len(f) - 1)] * k
    return (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True) + 1e-5)

class Fission:
    """the two networks, one at a time in memory"""
    def __init__(self):
        import mlx.core as mx, fission_net
        mx.set_cache_limit(int(os.environ.get("STEMS_CACHE_MB", "64")) << 20)
        mx.set_memory_limit(int(os.environ.get("STEMS_LIMIT_MB", "1400")) << 20)
        self.mx, self.net, self.name, self.w = mx, fission_net, "", {}
    def load(self, name):
        if self.name == name: return
        self.free(); self.w, self.name = self.mx.load(f"{HOME}/{name}.safetensors"), name
        if name == "encoder": self.fixed = np.array(self.w.pop("sinc")), int(np.array(self.w.pop("sinc_width"))[0]), np.array(self.w.pop("mel"))
    def free(self):
        self.w, self.name = {}, ""; self.mx.clear_cache()
    def features(self, y):
        self.load("encoder")
        out = np.array(self.net.encode(self.w, self.mx.array(log_mel(y, *self.fixed)).astype(self.mx.float16)).astype(self.mx.float16))
        self.mx.clear_cache()
        return out
    def stems(self, y, feats):  # (2, 8 s) -> (4, 2, 8 s)
        self.load("separator")
        mx, z = self.mx, stft(y)
        x = np.stack([z[0].real, z[0].imag, z[1].real, z[1].imag], -1)
        f = at_frames(feats.astype("f4"), y.shape[1] // HOP)
        m = np.array(self.net.masks(self.w, mx.array(x).astype(mx.float16), mx.array(f).astype(mx.float16)).astype(mx.float32))
        mx.clear_cache()
        m = (m[..., :8] + 1j * m[..., 8:]).reshape(*m.shape[:2], 4, 2).transpose(2, 3, 0, 1)
        return np.stack([istft(k * z, y.shape[1]) for k in m])

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    src, out, slow = args[0], args[1], os.environ.get("PACE_FILE")
    with wave.open(src) as w: n = w.getnframes()
    todo, engine = chunks(n, (4 if "--fine" in sys.argv else 6) * RATE), Fission()
    where = os.path.join(out, os.path.splitext(os.path.basename(src))[0]); os.makedirs(where, exist_ok=True)
    raw = tempfile.mkdtemp(dir=out)
    held = {k: np.memmap(os.path.join(raw, k), dtype="f4", mode="w+", shape=(2, n)) for k in STEMS}
    done = 0.0
    def breathe(t, share):  # says where it is, and leaves the machine to the song that plays
        nonlocal done
        done += share / len(todo)
        print(f"source.wav: {min(99, round(100 * done))}%|", file=sys.stderr, flush=True)
        f = pace(slow) if slow else 1.0
        if 0 < f < 1: time.sleep((time.time() - t) * (1 / max(f, 0.25) - 1))
        since = time.time()
        while slow and pace(slow) <= 0 and time.time() - since < 90: engine.free(); time.sleep(0.5)
    try:
        for b in range(0, len(todo), BATCH):
            part, feats = todo[b:b + BATCH], []
            for s, e, a in part:
                t = time.time(); feats.append(engine.features(hear(src, n, a))); breathe(t, 0.2)
            for (s, e, a), f in zip(part, feats):
                t = time.time(); y = engine.stems(hear(src, n, a), f)
                for k, x in zip(STEMS, y):
                    lo = max(0, -a); lay(held[k], x[:, lo:], s, e, a + lo); held[k].flush()
                breathe(t, 0.8)
        for k, x in held.items():
            top = max(float(np.abs(x[:, i:i + 10 * RATE]).max()) for i in range(0, n, 10 * RATE))
            scale = 1 / max(1.01 * top, 1)
            with wave.open(os.path.join(where, k + ".wav"), "wb") as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
                for i in range(0, n, 10 * RATE): w.writeframesraw((np.clip(np.asarray(x[:, i:i + 10 * RATE]).T * scale, -1, 1) * 32767).astype("<i2").tobytes())
    finally:
        held.clear()
        for k in os.listdir(raw): os.remove(os.path.join(raw, k))
        os.rmdir(raw)

def self_test():
    for n in (1000, RATE * 5, RATE * 100 + 7):
        l = chunks(n, 6 * RATE)
        assert l[0][0] == 0 and l[-1][1] == n and all(x[1] == y[0] for x, y in zip(l, l[1:])) and all(a <= s and e <= a + CHUNK for s, e, a in l)
    y = np.random.default_rng(0).normal(size=(2, CHUNK)).astype("f4")
    assert np.abs(istft(stft(y), CHUNK) - y).max() < 1e-4
    assert at_frames(np.random.default_rng(1).normal(size=(200, 2, 8)).astype("f4"), 800).shape == (800, 2, 8)
    print("separate_fission: ok")

if __name__ == "__main__": self_test() if sys.argv[1:] == ["test"] else main()
