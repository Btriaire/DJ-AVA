"""Is this note really there? A small judge (trees, midi_judge.npz) weighs what two neural ears hear, what the usual reading
found and the sound itself. Trained on generated songs whose notes are known, mixed with drums, bass and reverb, then separated
like any song. On two songs it never saw: 38 and 48 out of 100 before, 67 and 73 now. midi_judge.py test"""
import os, subprocess, tempfile
import numpy as np, librosa
from scipy.ndimage import maximum_filter1d as top, uniform_filter1d as mean_of

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get("MIDI_EARS_DIR", "/Volumes/AI_STUDIO/heavy_caches/dj_app_midi_models")  # torch and the weights
SR, FPS, PIECE, EDGE = 22050, 100, 6000, 300  # judged a minute at a time, three seconds seen on each side
AROUND = (-24, -19, -12, -7, 7, 12, 19, 24)

def _python(): return os.path.join(HOME, "venv/bin/python")
def ready(): return all(os.path.exists(p) for p in (_python(), os.path.join(HOME, "w/guitar-gaps.pth"), os.path.join(HERE, "midi_judge.npz")))

def listen(y):
    """both ears on a sound: (2, time, 88) attacks and (2, time, 88) held notes, 100 pictures a second"""
    import contextlib, sys, soundfile
    from basic_pitch import ICASSP_2022_MODEL_PATH
    from basic_pitch.inference import run_inference
    from basic_pitch.note_creation import model_frames_to_time
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = os.path.join(tmp, "u.wav"), os.path.join(tmp, "e.npz")
        soundfile.write(src, y, SR)
        subprocess.run([_python(), "-W", "ignore", os.path.join(HERE, "midi_ears.py"), src, dst], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)
        with np.load(dst) as z: a_on, a_fr = z["on"], z["fr"]
        with contextlib.redirect_stdout(sys.stderr): r = run_inference(src, ICASSP_2022_MODEL_PATH)
    T, at = min(len(a_on), len(y) * FPS // SR), model_frames_to_time(len(r["note"]))
    i = np.clip(np.searchsorted(at, np.arange(T) / FPS), 0, len(at) - 1)
    return np.stack([a_on[:T], r["onset"][i].astype("f2")]), np.stack([a_fr[:T], r["note"][i].astype("f2")])

def clues(on, fr, y, now):
    """every possible note and what speaks for or against it. now: the usual reading [start, end, pitch, sure, force], from the start of y"""
    on, fr = on.astype("f4"), fr.astype("f4")
    T, m = fr.shape[1], np.stack([top(o, 5, axis=0) for o in on])
    s = mean_of(on.mean(0) + 0.25 * on.max(0), 3, axis=0)
    peak, had = (s == top(s, 9, axis=0)) & (m.max(0) > 0.1) & (s > 0.05), np.zeros((T, 88, 4), "f4")
    for n in now:
        i, p = int(round(n[0] * FPS)), int(n[2]) - 21
        if not (0 <= p < 88 and 0 <= i < T): continue
        a = max(0, i - 5)
        z = np.nonzero(peak[a:i + 6, p])[0]
        j = a + z[np.abs(z + a - i).argmin()] if len(z) else i
        peak[j, p] = True
        had[j, p] = np.maximum(had[j, p], [1, n[3], n[4] if len(n) > 4 else 0.5, n[1] - n[0]])
    t, p = np.nonzero(peak)
    if not len(t): return t, p, np.zeros((0, 66), "f4")
    held, mo, pad = fr.mean(0), m.mean(0), lambda a: np.pad(a, ((0, 0), (24, 28)))
    F, cs = [m[0, t, p], m[1, t, p]], np.concatenate([np.zeros((2, 1, 88), "f4"), np.cumsum(fr, 1)], 1)
    for a, b in ((1, 8), (8, 25), (25, 60), (-12, -3)):
        A, B = np.clip(t + a, 0, T), np.clip(t + b, 0, T)
        F += list((cs[:, B, p] - cs[:, A, p]) / np.maximum(1, B - A))
    around, cm, A, B = pad(mo), np.concatenate([np.zeros((1, 140), "f4"), np.cumsum(pad(held), 0)]), np.clip(t + 1, 0, T), np.clip(t + 14, 0, T)
    F += [(cm[B, p + 24 + q] - cm[A, p + 24 + q]) / np.maximum(1, B - A) for q in (-24, -19, -12, -7, -5, -4, -3, -1, 1, 3, 4, 5, 7, 12, 19, 24)]
    F += [around[t, p + 24 + q] for q in (-24, -19, -12, -1, 1, 12, 19, 24)]
    use = held.mean(0)
    pc = np.array([use[np.arange(88) % 12 == k].sum() for k in range(12)])  # the key of the passage
    F += [pc[p % 12] / (pc.max() + 1e-6), use[p] / (use.max() + 1e-6), held[np.clip(t + 4, 0, T - 1)].sum(1), mo[t].sum(1), p.astype("f4")]
    loud = np.stack([top(o.sum(1), 7) for o in on]).mean(0)
    F += [loud[t] / (loud.max() + 1e-6), mean_of((mo > 0.3).astype("f4"), 401, axis=0)[t, p]]
    X = np.abs(librosa.stft(y, n_fft=4096, hop_length=220, window="hann"))  # the sound itself
    X *= 1000; np.log1p(X, out=X)  # in place: 200 MB each for a song
    f, i0, last = 440 * 2 ** ((p + 21 - 69) / 12.0), np.clip((t * 0.01 * SR / 220).astype(int), 0, X.shape[1] - 1), X.shape[1] - 1
    def level(h, dt):
        b, i = np.clip(np.round(f * h * 4096 / SR).astype(int), 1, X.shape[0] - 2), np.clip(i0 + dt, 0, last)
        return np.maximum(np.maximum(X[b - 1, i], X[b, i]), X[b + 1, i])
    whole = top(X.max(0), 200)[i0] + 1e-6
    for h in (1, 2, 3, 4, 0.5, 1.5): F += [level(h, 6) / whole, (level(h, 6) - level(h, -8)) / whole]
    F.append((level(1, 20) - level(1, 6)) / whole)
    beside = pad(top(had[:, :, 0], 11, axis=0))
    return t, p, np.stack(F + list(had[t, p].T) + [beside[t, p + 24 + q] for q in AROUND], 1).astype("f4")

def tables(name):
    with np.load(os.path.join(HERE, "midi_judge.npz")) as z: return {k[len(name) + 1:]: z[k] for k in z.files if k.startswith(name + "_")}

def walk(X, trees):
    """the trees of scikit-learn, walked with numpy alone"""
    out = np.full(len(X), float(trees["base"]))
    rows = np.arange(len(X))
    for root in trees["roots"]:
        at = np.full(len(X), root)
        for _ in range(40):
            f = trees["feature"][at]
            if (f < 0).all(): break
            at = np.where(f < 0, at, root + np.where(X[rows, np.maximum(f, 0)] <= trees["cut"][at], trees["left"][at], trees["right"][at]))
        out += trees["value"][at]
    return out

def sure(X, trees=None):
    """how likely each note is to be real, 0..1"""
    return 1 / (1 + np.exp(-walk(X, trees or tables("note"))))

def hints(on, fr, y, t, p):
    """sixteen guesses of how long each note lasts, in seconds: the ears, the sound falling, the next notes"""
    on, fr = on.astype("f4"), fr.astype("f4")
    X, f, order = np.abs(librosa.stft(y, n_fft=2048, hop_length=220)), 440 * 2 ** ((p + 21 - 69) / 12.0), np.sort(t)
    again, seen, falls = np.full(len(t), 8.0), {}, []
    for i in np.lexsort((t, p)):
        if p[i] in seen: again[seen[p[i]]] = (t[i] - t[seen[p[i]]]) / FPS
        seen[p[i]] = i
    other = np.array([order[min(len(order) - 1, np.searchsorted(order, a + 6))] - a for a in t]) / FPS
    first = lambda low, least: (low.argmax() if low.any() else len(low)) / FPS + least
    F = [[first(fr[e, a + 3:a + 800, k] < th, 0.03) for a, k in zip(t, p)] for e in (0, 1) for th in (0.1, 0.25, 0.5)]
    for a, g in zip(t, f):
        b, i = np.clip(np.round(g * np.arange(1, 5) * 2048 / SR).astype(int), 1, 1023), min(X.shape[1] - 1, int(a * 0.01 * SR / 220))
        v = np.stack([X[b - 1, i:i + 800], X[b, i:i + 800], X[b + 1, i:i + 800]]).max(0).sum(0)
        high, after = v[:14].max() + 1e-9, np.maximum.accumulate(v[::-1])[::-1]
        falls.append([first(after < c * high, 0) for c in (0.7, 0.5, 0.25, 0.1)] + [first(v[6:] < c * high, 0.06) for c in (0.5, 0.25)])
    usual = np.array([np.median(other[np.abs(t - a) < 400]) for a in t])
    return np.log(np.maximum(0.02, np.concatenate([np.array(F).T, np.array(falls), np.stack([again, other, usual, p], 1)], 1))).astype("f4")

def pack(model):
    """a scikit-learn HistGradientBoosting model -> plain tables"""
    nodes, roots, n = [], [], 0
    for (tree,) in model._predictors: roots.append(n); nodes.append(tree.nodes); n += len(tree.nodes)
    a = np.concatenate(nodes)
    leaf = a["is_leaf"].astype(bool)
    return dict(base=float(np.ravel(model._baseline_prediction)[0]), roots=np.array(roots, "i4"), feature=np.where(leaf, -1, a["feature_idx"]).astype("i2"), cut=a["num_threshold"].astype("f8"), left=a["left"].astype("i2"), right=a["right"].astype("i2"), value=a["value"].astype("f4"))

def cut_at(q, low=0.2, high=0.4):
    """the bar that promises the best balance between false and missing notes, from what the judge itself believes"""
    if not len(q): return high
    s = np.sort(q)[::-1]
    f = 2 * np.cumsum(s) / (np.arange(1, len(s) + 1) + s.sum())
    return min(high, max(low, float(s[f.argmax()])))

def judged(y, now, ears=None, sense=0):
    """the notes of a sound -> [start, end, pitch, sure]. sense -2 .. 2: only the surest .. hardly anything thrown away"""
    y = np.asarray(y, "f4") / max(1e-6, float(np.abs(y).max(initial=0)))
    on, fr = ears or listen(y)
    T, found, now = on.shape[1], [], sorted(now)
    for a in range(0, T, PIECE):
        lo, hi = max(0, a - EDGE), min(T, a + PIECE + EDGE)
        t, p, X = clues(on[:, lo:hi], fr[:, lo:hi], y[lo * SR // FPS:hi * SR // FPS], [[n[0] - lo / FPS, n[1] - lo / FPS, *n[2:]] for n in now if lo <= n[0] * FPS < hi])
        found.append((t + lo, p, sure(X)))
        mine = (found[-1][0] >= a) & (found[-1][0] < a + PIECE)
        found[-1] = tuple(v[mine] for v in found[-1])
    if not found: return []
    t, p, q = (np.concatenate(v) for v in zip(*found))
    bar = cut_at(q) - 0.07 * sense
    keep, last = [], {}
    for i in np.lexsort((p, t)):
        if q[i] < bar: continue
        z = last.get(p[i])
        if z is not None and t[i] - t[z] < 5: q[z] = max(q[z], q[i]); continue
        last[p[i]] = i
        keep.append(i)
    if not keep: return []
    t, p, q, trees, long = t[keep], p[keep], q[keep], tables("long"), np.zeros(len(keep))
    for a in range(0, T, PIECE):
        mine, lo, hi = (t >= a) & (t < a + PIECE), max(0, a - EDGE), min(T, a + PIECE + 900)
        see = (t >= lo) & (t < hi)
        if mine.any(): long[mine] = np.exp(walk(hints(on[:, lo:hi], fr[:, lo:hi], y[lo * SR // FPS:hi * SR // FPS], t[see] - lo, p[see]), trees))[mine[see]]
    out, last = [], {}
    for a, k, v, d in zip(t, p, q, long):
        n, z = [a / FPS, a / FPS + max(0.06, float(d)), int(k) + 21, round(float(v), 2)], last.get(k)
        if z and z[1] > n[0] - 0.01: z[1] = n[0] - 0.01
        last[k] = n
        out.append(n)
    return [[round(n[0], 3), round(n[1], 3), n[2], n[3]] for n in out]

def shared(notes, sound):
    """each note goes to the stem where it is loudest: a separation spreads one instrument over several stems"""
    if len(sound) < 2: return {k: notes for k in sound}
    level = []
    t, f = np.array([n[0] for n in notes]), 440 * 2 ** ((np.array([n[2] for n in notes]) - 69) / 12.0)
    for y in sound.values():
        C, v = np.abs(librosa.stft(np.asarray(y, "f4"), n_fft=4096, hop_length=441)), np.zeros(len(notes))
        i = np.clip((t * 50).astype(int) + 3, 0, C.shape[1] - 1)
        for h in (1, 2, 3):
            b = np.round(f * h * 4096 / SR).astype(int)
            c = np.clip(b, 1, C.shape[0] - 2)
            v += (b < C.shape[0] - 1) * np.maximum(np.maximum(C[c - 1, i], C[c, i]), C[c + 1, i])
        level.append(v)
    who = np.argmax(level, 0) if notes else []
    return {k: [n for n, w in zip(notes, who) if w == j] for j, k in enumerate(sound)}

def self_test():
    assert cut_at(np.array([0.95, 0.9, 0.1, 0.05])) == 0.4 and cut_at(np.full(9, 0.3)) == 0.3 and cut_at(np.array([])) == 0.4
    trees = dict(base=0.0, roots=np.array([0]), feature=np.array([0, -1, -1]), cut=np.array([0.5, 0, 0]), left=np.array([1, 0, 0]), right=np.array([2, 0, 0]), value=np.array([0, -3.0, 3.0]))
    assert (sure(np.array([[0.2], [0.8]]), trees) > 0.5).tolist() == [False, True]
    x = np.arange(SR * 3) / SR
    a, b = np.sin(2 * np.pi * 440 * x), np.sin(2 * np.pi * 330 * x)
    got = shared([[1.0, 1.5, 69, 1], [1.0, 1.5, 64, 1]], {"guitar": a, "piano": b})
    assert [n[2] for n in got["guitar"]] == [69] and [n[2] for n in got["piano"]] == [64]
    on = np.zeros((2, 300, 88), "f2"); fr = on.copy()
    on[:, 99:102, 48] = np.array([0.5, 0.9, 0.5]); fr[:, 100:160, 48] = 0.9
    tone = np.where((x > 1) & (x < 1.6), a, 0)
    now = [[1.0, 1.6, 69, 0.8, 1.0]]
    t, p, X = clues(on, fr, tone, now)
    assert t.tolist() == [100] and p.tolist() == [48] and X.shape == (1, 66), (t, p, X.shape)
    if os.path.exists(os.path.join(HERE, "midi_judge.npz")):
        l = judged(tone, now, (on, fr))
        assert len(l) == 1 and l[0][2] == 69 and l[0][1] > l[0][0], l
        assert judged(tone, [], (on * 0, fr * 0)) == []
    print("midi_judge: ok")

if __name__ == "__main__": self_test()
