"""The beat grid of a song, by PhaseIt (Apache-2.0, github.com/Alluja-LLC/PhaseIt): tempo, first beat, first beat of a bar.
Their decoder is in scripts/phaseit (unchanged); the input of the network is rebuilt here, its source is not in their repository.
Weights: ~/.djsynth-stems/phaseit/phaseit.onnx (82 MB, huggingface.co/alluja/PhaseIt). Without them available() says no and nothing changes.
phaseit_grid.py --test"""
import os, sys
import numpy as np

MODEL = os.environ.get("PHASEIT_MODEL") or os.path.expanduser("~/.djsynth-stems/phaseit/phaseit.onnx")
SR, HOP = 22050, 441
_net = None

def available():
    return os.path.exists(MODEL)

def net():
    global _net
    if _net is None:
        import onnxruntime as ort
        so = ort.SessionOptions(); so.intra_op_num_threads = 2; so.enable_cpu_mem_arena = False  # a song plays meanwhile
        _net = ort.InferenceSession(MODEL, so, providers=["CPUExecutionProvider"])
    return _net

def picture(y):
    """(2, 128, frames): a long window for the tones, a short one for the hits; the parts that play are brought to -14 dB"""
    import librosa, warnings
    warnings.filterwarnings("ignore", message="Empty filters")  # expected with the short window
    r = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0] ** 2
    y = y * (10 ** (-14 / 20) / np.sqrt(r[r > r.max() * 0.1].mean() + 1e-12))
    return np.stack([np.log1p(1000 * librosa.feature.melspectrogram(y=y, sr=SR, n_fft=n, hop_length=HOP, n_mels=128, fmin=30, fmax=11000)) for n in (2048, 256)]).astype("f4")

def hear(y):
    """what the network says of the song, 60 s at a time (the whole song at once takes 1 GB)"""
    x, size, side = picture(y), 3000, 250
    n, parts = x.shape[2], []
    for a in range(0, n, size):
        lo, hi = max(0, a - side), min(n, a + size + side)
        if n - a < 250 and parts: break  # a last crumb says nothing
        parts.append([o[0][..., a - lo:min(n, a + size) - lo] for o in net().run(None, {"mel": x[None, :, :, lo:hi]})])
    return [np.concatenate(o, -1) for o in zip(*parts)]

def grid(y, other=None):
    """y: mono at 22050 Hz -> {bpm, beat, bar, steady, sure} ; bar: a place where a bar starts, in its first one (seconds).
    other: (bpm, beat) of another method, kept when it falls clearly better on the hits"""
    from phaseit.decode.pll_grid import decode_phaseit_grid, fit_dj_grid_from_beats
    on = lambda x: 1 / (1 + np.exp(-x))
    beat, bar, phrase, tempo, anchor, stretch, _, hit, down, meter = hear(y)
    m = np.exp(meter - meter.max(0))
    g = decode_phaseit_grid(beat, bar, phrase, tempo, on(anchor), on(stretch), beat_prob=on(hit), downbeat_prob=on(down), meter_prob=m / m.sum(0))
    if len(g.beats) < 8: return None
    beats, downs = [b.time_sec for b in g.beats], [b.time_sec for b in g.beats if b.beat_number == 1]
    f = fit_dj_grid_from_beats(beats, downs, len(y) / SR)
    steady, fps, env = f.regime == "constant", SR / 220, hits(y)
    lines = [(f.median_bpm, f.beats[0].time_sec)] if steady else through(beats, f.median_bpm)
    score, (bpm, at) = max((on_hits(env, fps, *l), l) for l in lines)
    if other and not steady:  # as good with another count (127 or 190): the usual one
        bar_to_pass = 0.95 if abs(other[0] / bpm - 1) > 0.05 else 1.1
        if on_hits(env, fps, *other) > bar_to_pass * score: bpm, at = other
    return straight(bpm, at, downs, steady)

def hits(y):
    import librosa
    m = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=SR, n_fft=512, hop_length=220, n_mels=40))
    return np.maximum(0, np.diff(m, axis=1)).mean(0)

def on_hits(env, fps, bpm, at):
    """how much louder than usual the song hits on this grid (1: no more than anywhere)"""
    i = np.round(np.arange(at % (60 / bpm), len(env) / fps - 0.1, 60 / bpm) * fps).astype(int) - 1
    i = np.clip(i, 2, len(env) - 3)
    return float(np.max([env[i + k] for k in range(-2, 3)], 0).mean() / (env.mean() + 1e-9))

def through(beats, bpm):
    """one tempo for a song whose beats move or jump after a break: the best turn of a wheel over the whole song, over its longest
    regular stretch, and the two nearest round tempos"""
    b, out = np.asarray(beats), []
    gaps = np.diff(b); usual = np.abs(gaps * bpm / 60 - 1) < 0.06
    runs = np.split(np.arange(len(b)), np.flatnonzero(~usual) + 1)
    for part in (b, b[max(runs, key=len)]):
        if len(part) < 8: continue
        mid = 60 / np.median(np.diff(part)); tries = np.arange(mid * 0.97, mid * 1.03, 0.6 / max(20.0, part[-1] - part[0]))
        for t in (tries, [round(mid), round(mid * 2) / 2]):
            r = np.array([np.exp(-2j * np.pi * part * x / 60).mean() for x in t]); k = int(np.abs(r).argmax())
            x = float(t[k]); out.append((x, float(-np.angle(r[k]) / (2 * np.pi) * 60 / x % (60 / x))))
    return out or [(bpm, float(b[0]))]

def straight(bpm, at, downs, steady):
    """the bar: the beat of four where most of the first beats fall"""
    spb = 60 / bpm; at = at % spb
    votes = np.bincount(np.round((np.asarray(downs) - at) / spb).astype(int) % 4, minlength=4) if len(downs) else np.array([1, 0, 0, 0])
    return {"bpm": round(float(bpm), 3), "beat": round(float(at), 4), "bar": round(float(at + votes.argmax() * spb), 4), "steady": bool(steady), "sure": round(float(votes.max() / votes.sum()), 3)}

def test():
    t = 0.31 + np.arange(400) * 60 / 123.4
    bpm, at = through(t, 123)[0]; r = straight(bpm, at, t[2::4], True)
    assert abs(r["bpm"] - 123.4) < 0.05 and abs(r["bar"] - t[2]) < 0.03 and r["sure"] == 1, r
    t = np.r_[t[:80], t[80:] + 0.2]  # a break of a strange length: the long stretch wins on the hits
    env = np.ones(int(t[-1] * 100) + 50) * 0.1; env[np.round(t * 100).astype(int) - 1] = 5
    best = max((on_hits(env, 100, *l), l) for l in through(t, 123))
    assert best[0] > 3 and abs(best[1][0] - 123.4) < 0.05, best
    print("phaseit_grid ok")

if __name__ == "__main__":
    if "--test" in sys.argv: test()
