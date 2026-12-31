"""Stems without starving the song that is playing: the song is separated piece by piece, so the memory no longer grows with
its length, and the work breathes between two pieces when someone listens.
separate_gently.py in.wav outdir model [--shifts N] [--overlap X] [--attention fp16] [--no-compile] -> outdir/<name>/<stem>.wav
PACE_FILE holds a number read before each piece: 1 full speed, 0.35 a third of the time, 0 wait. Missing or older than 20 s: 1."""
import argparse, os, sys, tempfile, time, wave
import numpy as np

RATE = 44100
EDGE, FADE = 2 * RATE, RATE // 2  # heard on each side of a piece, and the fade from one piece to the next

def pieces(n, size, edge=EDGE):
    """[from, to) kept, [a, b) heard: the whole song covered once, no tiny last piece"""
    count = max(1, round(n / size))
    cuts = [round(i * n / count) for i in range(count + 1)]
    return [(s, e, max(0, s - edge), min(n, e + edge)) for s, e in zip(cuts, cuts[1:])]

def pace(path, now=None):
    try:
        if (now or time.time()) - os.path.getmtime(path) > 20: return 1.0
        with open(path) as f: return min(1.0, max(0.0, float(f.read().strip() or 1)))
    except (OSError, ValueError, TypeError): return 1.0

def read(path, a, b):
    """from frame a to b of a 16-bit wave (what ffmpeg made): (2, time), -1..1"""
    with wave.open(path) as w:
        w.setpos(a)
        y = np.frombuffer(w.readframes(b - a), "<i2").reshape(-1, w.getnchannels()).T.astype("f4") / 32768
    return y if len(y) == 2 else np.repeat(y[:1], 2, 0)

def lay(out, piece, s, e, a, fade=FADE):
    """puts a piece in its place, faded into the end of the one before (which was written a little too long)"""
    n, half = out.shape[1], fade // 2
    lo, hi = max(0, s - half), min(n, e + half)
    x = piece[:, lo - a:hi - a]
    if s > 0:
        r = np.linspace(0, 1, 2 * half, dtype="f4")
        x = x.copy()
        x[:, :2 * half] = out[:, lo:lo + 2 * half] * (1 - r) + x[:, :2 * half] * r
    out[:, lo:hi] = x

def main():
    p = argparse.ArgumentParser()
    p.add_argument("src"); p.add_argument("out"); p.add_argument("model")
    p.add_argument("--shifts", type=int, default=0); p.add_argument("--overlap", type=float, default=0.1)
    p.add_argument("--attention", default="fp16"); p.add_argument("--no-compile", action="store_true")
    p.add_argument("--piece", type=float, default=float(os.environ.get("STEMS_PIECE", "24")))
    o, slow = p.parse_args(), os.environ.get("PACE_FILE")
    import mlx.core as mx
    mx.set_cache_limit(int(os.environ.get("STEMS_CACHE_MB", "64")) << 20)
    mx.set_memory_limit(int(os.environ.get("STEMS_LIMIT_MB", "1200")) << 20)  # 1.2 GB instead of 5.4, at the same speed
    from demucs_mlx.api import Separator
    with wave.open(o.src) as w: n = w.getnframes()
    where = os.path.join(o.out, os.path.splitext(os.path.basename(o.src))[0])
    os.makedirs(where, exist_ok=True)
    todo, engine, held, raw = pieces(n, int(o.piece * RATE)), None, {}, tempfile.mkdtemp(dir=o.out)
    try:
        for i, (s, e, a, b) in enumerate(todo):
            since = time.time()
            while slow and pace(slow) <= 0 and time.time() - since < 90:  # never stuck: after that it goes on, slowly
                engine = None; mx.clear_cache()  # a long wait holds nothing
                time.sleep(0.5)
            if engine is None: engine = Separator(o.model, shifts=o.shifts, overlap=o.overlap, batch_size=1, compile=not o.no_compile, attention_precision=o.attention, seed=0)
            t = time.time()
            y = read(o.src, a, b)
            got = engine.separate_tensor(y)[1]
            for k, x in got.items():
                if k not in held: held[k] = np.memmap(os.path.join(raw, k), dtype="f4", mode="w+", shape=(2, n))
                lay(held[k], x, s, e, a)
                held[k].flush()
            del got, y
            mx.clear_cache()
            print(f"source.wav: {min(99, round(100 * (i + 1) / len(todo)))}%|", file=sys.stderr, flush=True)
            f = pace(slow) if slow else 1.0
            if f < 1 and i + 1 < len(todo): time.sleep((time.time() - t) * (1 / max(f, 0.25) - 1))
        for k, x in held.items():
            top = max(float(np.abs(x[:, i:i + 10 * RATE]).max()) for i in range(0, n, 10 * RATE))
            scale = 1 / max(1.01 * top, 1)  # as Demucs does: turned down rather than clipped
            with wave.open(os.path.join(where, k + ".wav"), "wb") as w:
                w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
                for i in range(0, n, 10 * RATE): w.writeframesraw((np.clip(np.asarray(x[:, i:i + 10 * RATE]).T * scale, -1, 1) * 32767).astype("<i2").tobytes())
    finally:
        held.clear()
        for k in os.listdir(raw): os.remove(os.path.join(raw, k))
        os.rmdir(raw)

def self_test():
    for n in (1000, RATE * 5, RATE * 100 + 7):
        l = pieces(n, 24 * RATE)
        assert l[0][0] == 0 and l[-1][1] == n and all(x[1] == y[0] for x, y in zip(l, l[1:])) and all(a <= s < e <= b for s, e, a, b in l)
    y = np.random.default_rng(0).normal(size=(2, RATE * 60)).astype("f4")
    out = np.zeros_like(y)
    for s, e, a, b in pieces(y.shape[1], 10 * RATE): lay(out, y[:, a:b], s, e, a)
    assert np.abs(out - y).max() < 1e-5
    with tempfile.NamedTemporaryFile("w", delete=False) as f: f.write("0.35")
    assert pace(f.name) == 0.35 and pace(f.name, time.time() + 60) == 1 and pace("/nulle/part") == 1
    os.remove(f.name)
    print("separate_gently: ok")

if __name__ == "__main__": self_test() if sys.argv[1:] == ["test"] else main()
