"""Notes MIDI des stems. Usage: midi_notes.py <dossier des stems> -> JSON sur stdout ; midi_notes.py test.
basic-pitch (synthés, guitare, piano) puis vérification de chaque note dans le son; basse: suivi de hauteur; batterie: petit réseau, huit éléments (drum_ear.py);
accordage du morceau (centièmes de demi-ton)."""
import contextlib, json, os, sys, warnings
warnings.filterwarnings("ignore")
import numpy as np, librosa
from scipy.ndimage import median_filter
import drum_ear, midi_judge

d = sys.argv[1]
def wav(name):
    p = os.path.join(d, name + ".wav")
    if os.path.exists(p):
        return p
    p = os.path.join(d, name + ".mp3")
    return p if os.path.exists(p) else None

SR, NF, STEP, SENSES = 22050, 16384, 8, (0, -1, -2, 1, 2)
UP = {12: 2, 19: 3, 24: 4, 28: 5, 31: 6, 36: 8}  # semitones above a note -> which of its harmonics sounds there

def spec(y, a, b):
    x = y[max(0, int(a * SR)):max(0, int(b * SR))]
    return None if len(x) < 400 else np.abs(np.fft.rfft(x * np.hanning(len(x)), NF)) / len(x)

def peak(X, f):
    i = f * NF / SR
    w = max(1.5, i * 0.025)
    a, b = int(i - w), int(i + w) + 2
    return float(X[a:b].max()) if b < len(X) else 0.0

def three(X, f): return sum(peak(X, f * h) for h in (1, 2, 3))

def checked(sound, k, found, tuning, known=None):
    """basic-pitch listens wide (hardly a note is missed, two out of three are false), then each note must be proven by the
    sound: not a leak from a louder stem, not a harmonic of a lower note, not the phantom octave below, and a real attack
    when the same key was already ringing. Set on two judges at once: scripts/midi-bench.ts (songs whose notes are known) and
    real stems (does the colour of the notes match the sound): a harder sieve wins on the first and empties the second."""
    hz, seen, known = lambda p: 440 * 2 ** ((p + tuning - 69) / 12), [], {} if known is None else known  # known: how loud the other stems are there, kept from one sense to the next
    def around(n):  # its body, its attack, just before it. Made again when needed: kept for every note, they held 2 GB
        s, e = n[:2]
        w, a, b = min(0.1, max(0.05, (e - s) * 0.8)), s + 0.015, max(s + 0.09, min(e, s + 0.3))
        return a, b, spec(sound[k], a, b), spec(sound[k], s + 0.012, s + 0.012 + w), spec(sound[k], s - 0.012 - w, s - 0.012)
    for n in sorted((list(n) for n in found), key=lambda n: (n[2], n[0])):
        f, p, (a, b, X, A, Z) = hz(n[2]), n[2], around(n)
        if X is None or A is None: continue
        key = (p, round(a, 3), round(b, 3))
        if key not in known: known[key] = max((three(Q, f) for j in sound if j != k for Q in [spec(sound[j], a, b)] if Q is not None), default=0)
        if known[key] > 4 * three(X, f): continue
        seen.append(n)
    out = []
    asked = [tuple(n) for n in seen]  # a note grows below when it rings on: its spectra are those of the note as it was found
    for n, first in zip(seen, asked):
        s, e, p, v = n
        f, (_, _, X, A, Z) = hz(p), around(first)
        above = [m[2] - p for m in seen if m[2] - p in (12, 19, 24) and m[0] <= s + 0.1 and m[1] > s + 0.03 and m[3] >= v * 0.8]
        if above:  # the phantom below: its own harmonics are not in the sound
            r = 2 if 12 in above or 24 in above else 3
            if max(peak(X, f * h) for h in range(1, 6) if h % r) < 0.12 * max(peak(X, f * h) for h in range(2, 7) if h % r == 0): continue
        last = next((q for q in reversed(out) if q[2] == p), None)
        if last and Z is not None and s - last[1] < 0.35 and three(A, f) < 1.5 * three(Z, f):  # the same note still ringing
            last[1] = max(last[1], e)
            continue
        false = False
        for q in out:
            h = UP.get(p - q[2])
            if not h or not q[0] - 0.05 <= s < q[1] + 0.04: continue
            g = hz(q[2])
            weak = peak(X, f) < 2 * (peak(X, g * (h - 1)) * peak(X, g * (h + 1))) ** 0.5  # no louder than its neighbours: a harmonic
            rise = lambda x: peak(A, x) / (peak(Z, x) + 1e-9)
            false = weak if s - q[0] <= 0.06 or Z is None else rise(f) < 1.8 or (rise(g) > 1.8 and weak)
            if false: break
        if not false: out.append(n)
    # an octave or a fifth above, or below, heard with it but clearly less sure than the note itself: its shadow. A real octave
    # is as sure as its other half. Measured: guitars 86 % -> 99 % and 78 % -> 91 %, real songs unchanged
    shadow = lambda n: any(abs(n[2] - m[2]) in (12, 19, 24, 28, 31, 36) and m[0] - 0.05 <= n[0] < m[1] - 0.02 and n[3] < 0.7 * m[3] for m in out)
    return sorted(n for n in out if not shadow(n))

def line(y, tuning=0.0, fmin=30, fmax=400):
    """one note at a time (bass): a pitch track cut at the attacks and at the lasting changes of pitch. Measured: right notes
    57 % -> 83 % and 63 % -> 97 %"""
    sr, hop = 11025, 128
    x = librosa.resample(y, orig_sr=SR, target_sr=sr)
    f0, _, _ = librosa.pyin(x, fmin=fmin, fmax=fmax, sr=sr, frame_length=1024, hop_length=hop, resolution=0.25, n_thresholds=50)
    rms = librosa.feature.rms(y=x, frame_length=512, hop_length=hop)[0][:len(f0)]
    ref = float(np.percentile(rms, 95))
    if ref < 1e-5: return []
    S = librosa.power_to_db(librosa.feature.melspectrogram(y=x, sr=sr, n_fft=512, hop_length=hop, n_mels=48, fmax=5000), ref=np.max)
    env = librosa.onset.onset_strength(S=S, sr=sr, hop_length=hop, lag=2, max_size=3, n_fft=512)
    cuts = {int(o) for o in librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=hop, backtrack=True, pre_max=4, post_max=4, pre_avg=14, post_avg=14, delta=0.06, wait=6)} if env.max() > 0 else set()
    r = np.where(np.isfinite(f0) & (rms > 0.08 * ref), np.round(librosa.hz_to_midi(np.nan_to_num(f0, nan=1.0)) - tuning), -1)
    q = median_filter(r, 7)
    for i in np.flatnonzero(np.diff(q)) + 1:
        if not any(abs(i - c) < 7 for c in cuts): cuts.add(int(i))
    c, out = sorted(cuts | {len(q)}), []
    for a, b in zip(c, c[1:]):
        ok = np.flatnonzero(r[a:b] >= 0)
        if len(ok) < 5: continue
        end = a + int(ok[-1]) + 1
        out.append([round(a * hop / sr, 3), round(end * hop / sr, 3), int(np.bincount(r[a:b][ok].astype(int)).argmax()), round(min(1.0, float(rms[a:end].max()) / ref), 2)])
    return out

def sung(l, short=0.12, gap=0.03):
    """the slides of a singer are not notes: a short piece stuck to a neighbour less than three semitones away joins the longer one"""
    l = [list(n) for n in l]
    near = lambda i, j: 0 <= j < len(l) and abs(l[i][2] - l[j][2]) <= 2 and max(l[i][0], l[j][0]) - min(l[i][1], l[j][1]) <= gap
    while True:
        todo = [(n[1] - n[0], i) for i, n in enumerate(l) if n[1] - n[0] < short and (near(i, i - 1) or near(i, i + 1))]
        if not todo: return l
        i = min(todo)[1]
        j = max((j for j in (i - 1, i + 1) if near(i, j)), key=lambda j: l[j][1] - l[j][0])
        l[j] = [min(l[i][0], l[j][0]), max(l[i][1], l[j][1]), l[j][2], max(l[i][3], l[j][3])]
        del l[i]

def heard(src):
    """basic-pitch listens once; how strict to be is chosen afterwards"""
    from basic_pitch import ICASSP_2022_MODEL_PATH  # long à charger : seulement s'il sert
    from basic_pitch.constants import AUDIO_SAMPLE_RATE, FFT_HOP
    from basic_pitch.inference import run_inference
    from basic_pitch.note_creation import model_output_to_notes
    with contextlib.redirect_stdout(sys.stderr):  # basic-pitch bavarde sur stdout
        out = run_inference(src, ICASSP_2022_MODEL_PATH)
    def at(sense):  # -2 only the surest notes .. 2 hardly anything thrown away
        _, ev = model_output_to_notes({q: v.copy() for q, v in out.items()}, onset_thresh=0.35 - 0.05 * sense, frame_thresh=0.25 - 0.03 * sense, min_note_len=round(0.06 * AUDIO_SAMPLE_RATE / FFT_HOP), min_freq=60, max_freq=2000)
        if not ev: return []
        # how sure it is depends on the song: half of what its clear notes get (0.4 on a clean synth, 0.25 in a dense mix)
        floor = min(0.4, max(0.25, 0.5 * float(np.percentile([n[3] for n in ev], 90)))) * (1 - 0.25 * sense)
        return [[float(s), float(e), int(p), float(a)] for s, e, p, a, *_ in ev if a >= floor]
    return at

def colour(y):
    return np.abs(librosa.cqt(librosa.resample(y, orig_sr=SR, target_sr=11025), sr=11025, hop_length=256, fmin=librosa.midi_to_hz(33), n_bins=66)) ** 0.5

def fit(X, l, a, loud):
    """do these notes tell this passage (X, from the second a)? their colour against the colour of the sound, plus the share of a real attack in each"""
    M, on, fr = np.zeros_like(X), [], 11025 / 256
    R = np.maximum(0, X - np.roll(X, 3, 1)); R[:, :3] = 0
    for s, e, p, *_ in l:
        i, q = max(0, round((s - a) * fr)), p - 33
        for h, g in ((0, 1), (12, 0.7), (19, 0.5), (24, 0.4), (28, 0.3)):
            if 0 <= q + h < len(X): M[q + h, i:max(i + 1, round((e - a) * fr))] = np.maximum(M[q + h, i:max(i + 1, round((e - a) * fr))], g)
        if 0 <= q < len(X) and i < X.shape[1]:
            w = slice(max(0, q - 1), q + 2)
            on.append(R[w, max(0, i - 2):i + 6].max() / (X[w, max(0, i - 2):i + 12].max() + 1e-9))
    ok = X.sum(0) > loud
    if not on or not ok.any(): return 0.0
    return float(((M * X).sum(0) / (np.linalg.norm(M, axis=0) * np.linalg.norm(X, axis=0) + 1e-9))[ok].mean()) + float(np.mean(on))

def notes(sound, k, tuning, src=None, sense=None):
    """sense: -2 .. 2 asked by hand; else the best one is chosen by the sound itself every eight seconds. Measured: 91 % -> 94 %
    on songs whose notes are known, and closer to the sound on eight real songs; one sense for all wins one and loses the other"""
    at = heard(src or wav(k))
    if sense is not None: got = checked(sound, k, at(sense), tuning)
    else:
        known = {}
        X, all, got = colour(sound[k]), {s: checked(sound, k, at(s), tuning, known) for s in SENSES}, []  # the usual one first: it wins a tie
        loud = 0.15 * float(np.percentile(X.sum(0), 95))
        for a in range(0, int(len(sound[k]) / SR) + 1, STEP):
            here = {s: [n for n in l if a <= n[0] < a + STEP] for s, l in all.items()}
            F = X[:, int(a * 11025 / 256):int((a + STEP) * 11025 / 256)]
            got += here[max(here, key=lambda s: fit(F, here[s], a, loud))] if F.shape[1] > 9 else here[0]
        last, out = {}, []
        for n in sorted(got):  # the same note on both sides of a cut
            if n[0] - last.get(n[2], -9) >= 0.05: out.append(n)
            last[n[2]] = n[0]
        got = out
    # basic-pitch places a note ~10 ms after the real attack (measured on the stems): moved back by 10 ms
    return [[round(max(0.0, s - 0.01), 3), round(max(0.0, e - 0.01), 3), p, round(a, 2)] for s, e, p, a in got]

HOP = 256
# Helpers shared by finish, holes and voice.
def _level(X, f, harmonics, a, b):
    """Harmonic level over frames a:b."""
    if b <= a:
        return np.zeros(0, dtype=float)
    nb = X.shape[0]
    acc = np.zeros(b - a, dtype=float)
    any_h = False
    for h in harmonics:
        k = int(round(f * h * 2048 / SR))
        if k + 2 >= nb:
            continue
        lo = max(0, k - 1)
        hi = min(nb, k + 2)
        if hi <= lo:
            continue
        v = np.max(X[lo:hi, a:b], axis=0)
        acc += v * v
        any_h = True
    if not any_h:
        return np.zeros(b - a, dtype=float)
    return np.sqrt(acc)


def _note_frames(s, e, n):
    """Frame span for a note, with at least one frame."""
    if n <= 0:
        return 0, 0
    a = int(s * SR / HOP)
    b = int(e * SR / HOP)
    a = max(0, min(n - 1, a))
    b = max(a + 1, b)
    b = min(n, b)
    if b <= a:
        b = min(n, a + 1)
    return a, b


def _covered(notes, n):
    """Boolean mask of frames covered by notes."""
    out = np.zeros(n, dtype=bool)
    if n <= 0:
        return out
    for note in notes:
        s = float(note[0])
        e = float(note[1])
        a = int(s * SR / HOP)
        b = int(e * SR / HOP)
        a = max(0, min(n, a))
        b = max(0, min(n, b))
        if b > a:
            out[a:b] = True
    return out


def _loud_frames(y):
    """Loud frames of y from its RMS."""
    y = np.asarray(y, dtype=float)
    if y.size == 0:
        return np.zeros(0, dtype=bool)
    r = librosa.feature.rms(y=y, frame_length=1024, hop_length=HOP)[0]
    if r.size == 0:
        return np.zeros(0, dtype=bool)
    return r > 0.15 * np.percentile(r, 95)


def _loud_covered_share(y, notes):
    """Share of loud frames covered by notes."""
    loud = _loud_frames(y)
    n = int(loud.size)
    if n == 0 or not bool(np.any(loud)):
        return 1.0
    cov = _covered(notes, n)
    return float(np.count_nonzero(cov & loud)) / float(np.count_nonzero(loud))


def finish(y, l, tuning=0.0, top=8):
    """The real end and the real strength of each note, read in the sound."""
    if not l:
        return []
    y = np.asarray(y, dtype=float)
    X = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP, window="hann"))
    frames = X.shape[1]
    ends = []
    raws = []
    for note in l:
        s = float(note[0])
        e = float(note[1])
        p = float(note[2])
        a = int(round(s * SR / HOP))
        b = min(frames, max(a + 3, int(round(e * SR / HOP))))
        f = 440.0 * 2.0 ** ((p + tuning - 69.0) / 12.0)

        L = _level(X, f, range(1, 5), a, b)
        if L.size < 3:
            new_e = e
        else:
            w = max(3, int(0.12 * SR / HOP))
            i = int(np.argmax(L[:w]))
            peak = float(L[i])
            m = np.maximum.accumulate(L[::-1])[::-1]
            z = int(L.size)
            for j in range(i, L.size):
                if m[j] < 0.2 * peak:
                    z = j
                    break
            start = i + int(0.04 * SR / HOP)
            drop = 10.0 ** (-6.0 / 20.0)
            for q in range(start, m.size):
                nxt = m[min(q + 5, m.size - 1)]
                if m[q] > 0.0 and nxt < drop * m[q]:
                    z = min(z, q + 2)
                    break
            new_e = max(min(s + 0.09, e), min(e, s + z * HOP / SR))
        ends.append(round(float(new_e), 3))

        bf = min(frames, a + 11)
        L8 = _level(X, f, range(1, top + 1), a, bf)
        raws.append(float(np.max(L8)) if L8.size else 0.0)

    pos = [v for v in raws if v > 0.0]
    ref = float(np.percentile(pos, 95)) if pos else 1.0
    out = []
    for note, new_e, raw in zip(l, ends, raws):
        ratio = raw / ref if ref > 0.0 else 0.0
        force = round(float(np.clip(ratio ** 0.6, 0.1, 1.0)), 2)
        out.append([note[0], new_e, note[2], note[3], force])
    return out


def holes(y, l, more):
    """Notes of more that fall where the voice is loud and l has nothing."""
    loud = _loud_frames(y)
    n = int(loud.size)
    had = _covered(l, n)
    kept = []
    order = sorted(
        more,
        key=lambda z: -float(z[3]) * np.sqrt(max(0.0, float(z[1] - z[0]))),
    )
    for note in order:
        if n <= 0:
            continue
        s = float(note[0])
        e = float(note[1])
        a, b = _note_frames(s, e, n)
        if b <= a:
            continue
        if float(had[a:b].mean()) < 0.3 and float(loud[a:b].mean()) > 0.5:
            kept.append(list(note))
            had[a:b] = True
    all_notes = [list(note) for note in l] + kept
    all_notes.sort(key=lambda z: (float(z[0]), float(z[1])))
    return all_notes


def voice(y, tuning, path):
    """The singer: a pitch line, with holes filled by wide listening."""
    a = sung(line(y, tuning, 70, 1000))
    if _loud_covered_share(y, a) >= 0.8:
        return a
    more = checked({"vocals": y}, "vocals", heard(path)(0), tuning)
    return holes(y, a, more)


def faint(sound):
    """Stems a hundred times quieter than the loudest hold only leaks."""
    if not sound:
        return set()
    vals = {}
    for name, sig in sound.items():
        sig = np.asarray(sig, dtype=float)
        if sig.size == 0:
            vals[name] = 0.0
            continue
        r = librosa.feature.rms(y=sig, frame_length=1024, hop_length=HOP)[0]
        vals[name] = float(np.percentile(r, 95)) if r.size else 0.0
    top = max(vals.values()) if vals else 0.0
    if top <= 0.0:
        return set()
    return {name for name, v in vals.items() if v < 0.01 * top}


def finish_test():
    """Asserts on synthetic sounds."""
    sr = SR
    n = int(1.8 * sr)
    y = np.zeros(n, dtype=float)
    f0 = 440.0 * 2.0 ** ((57 - 69) / 12.0)

    def add_tone(start, end, amp):
        rel = 0.03
        tail = 0.2
        i0 = int(start * sr)
        i1 = min(n, int((end + tail) * sr))
        t = np.arange(i1 - i0) / sr
        env = np.ones_like(t)
        after = t > (end - start)
        env[after] = np.exp(-(t[after] - (end - start)) / rel)
        tone = np.zeros_like(t)
        for h in range(1, 7):
            tone += np.sin(2.0 * np.pi * f0 * h * t) / h
        y[i0:i1] += amp * env * tone

    add_tone(0.3, 0.8, 1.0)
    add_tone(1.1, 1.6, 0.25)
    notes = [[0.3, 1.4, 57, 0.5], [1.1, 1.6, 57, 0.5]]
    before = [list(item) for item in notes]
    out = finish(y, notes)
    assert notes == before
    assert abs(out[0][1] - 0.8) < 0.08
    assert out[1][4] < 0.6 * out[0][4]

    y_h = 0.5 * np.sin(2.0 * np.pi * 220.0 * np.arange(int(1.2 * sr)) / sr)
    existing = [[0.1, 0.4, 57, 0.9]]
    more = [[0.5, 0.8, 57, 0.5], [0.2, 0.35, 57, 0.8]]
    got = holes(y_h, existing, more)
    assert len(got) == 2
    assert any(abs(float(item[0]) - 0.5) < 1e-9 for item in got)
    assert not any(abs(float(item[0]) - 0.2) < 1e-9 for item in got)
    assert faint({"a": y_h, "b": y_h * 0.001}) == {"b"}

def self_test():
    midi_judge.self_test()
    finish_test()
    t = np.arange(SR * 2) / SR
    tone = lambda m, a, b, top=6: np.where((t >= a) & (t < b), sum(np.sin(2 * np.pi * 440 * 2 ** ((m - 69) / 12) * h * t) / h for h in range(1, top + 1)) * 0.2 * np.exp(-2 * np.maximum(0, t - a)), 0)
    got = [n[2] for n in line(tone(33, 0.2, 0.7) + tone(40, 0.8, 1.3) + tone(28, 1.4, 1.9))]
    assert got == [33, 40, 28], got
    assert [n[2] for n in sung([[0, 0.4, 60, 0.8], [0.4, 0.46, 61, 0.8], [0.46, 0.9, 62, 0.8], [1.5, 1.58, 64, 0.8]])] == [60, 62, 64], "a slide joins its note, a short note alone stays"
    y = tone(57, 0.3, 1.2)
    read = [[0.3, 1.2, 57, 0.7], [0.3, 0.9, 69, 0.5], [0.3, 0.9, 45, 0.4], [0.31, 1.0, 64, 0.5]]  # the note, its octave, the phantom below, a leak
    got = [n[2] for n in checked({"piano": y + tone(64, 0.3, 1.2) * 0.1, "guitar": tone(64, 0.3, 1.2)}, "piano", read, 0)]
    assert got == [57], got
    both = {"piano": y + tone(69, 0.3, 1.2)}
    assert [n[2] for n in checked(both, "piano", [[0.3, 1.2, 57, 0.7], [0.3, 1.2, 69, 0.65]], 0)] == [57, 69], "a real octave stays"
    X = colour(tone(57, 0.3, 1.2)); good, more, wrong = [[0.3, 1.2, 57]], [[0.3, 1.2, 57], [0.7, 1.0, 62]], [[0.3, 1.2, 62]]
    assert fit(X, good, 0, 0) > max(fit(X, more, 0, 0), fit(X, wrong, 0, 0), fit(X, [], 0, 0)), "the right notes tell the sound best"
    print("midi_notes ok")

if d == "test":
    self_test()
    sys.exit()

old = {}
if os.path.exists(os.path.join(d, "notes.json")):
    with open(os.path.join(d, "notes.json")) as f: old = json.load(f)
# rev 12: guitar, piano and synths judged together by midi_judge.py, then each note given to the stem where it is loudest (a song at rev 11: only that is redone)
# rev 11: each note has its real end and its real strength (fifth number; the fourth stays how sure it is), the holes of the voice are filled, nothing is read in a stem that only holds leaks (a song at rev 10: only that is redone, no wide listening but for the voice)
# rev 10: the drums are read by drum_ear.py, eight kinds of hits (a song at rev 9: only that is redone); rev 9: how strict to be is chosen by the sound, passage by passage; rev 8: the voice too, and no more shadows an octave or a fifth away; rev 7: every pitched note is checked against the sound
PITCHED = ("other", "guitar", "piano")
if len(sys.argv) > 6 and sys.argv[2] == "passage":  # <dir> passage <stem> <from> <to> <sense>: these seconds only, read again
    import tempfile, soundfile
    stem, a, b, sense = sys.argv[3], float(sys.argv[4]), float(sys.argv[5]), max(-2, min(2, int(sys.argv[6])))
    lead = min(a, 1.0)  # a second before and after: the notes already ringing, the ends of the last ones
    cut = lambda k: librosa.load(wav(k), sr=SR, mono=True, offset=a - lead, duration=b - a + lead + 1)[0]
    if stem == "drums": sound = {"drums": cut("drums")}
    elif stem in ("bass", "vocals"): sound = {stem: cut(stem)}
    else: sound = {k: cut(k) for k in ("bass", *PITCHED, "vocals") if wav(k)}
    tuning = old.get("tuning", 0.0)
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, "x.wav")
        soundfile.write(p, sound[stem], SR)
        if stem == "drums": got = [[t, t + 0.1, part, v] for t, v, _, part in drum_ear.hits(sound["drums"], sense)]
        elif stem in ("bass", "vocals"):
            got = line(sound[stem], tuning) if stem == "bass" else sung(line(sound[stem], tuning, 70, 1000), 0.12 - 0.04 * sense)
            got = [n for n in got if n[1] - n[0] >= 0.09 - 0.03 * sense and n[3] >= 0.16 - 0.08 * sense]
        else: got = notes(sound, stem, tuning, p, sense)
    if stem != "drums": got = finish(sound[stem], got, tuning)
    print(json.dumps([[round(n[0] + a - lead, 3), round(n[1] + a - lead, 3), n[2], n[3], *n[4:]] for n in sorted(got) if a - 0.03 <= n[0] + a - lead < b - 0.03]))
    sys.exit()
def load(k): return librosa.load(wav(k), sr=SR, mono=True)[0]
def joined(o):  # with 6 stems guitar and piano carry the chords: their notes join "other"
    own = {tuple(n[:3]) for k in ("guitar", "piano") for n in old.get(k, []) + o.get(k, [])}
    return sorted([n for n in o.get("other", []) if tuple(n[:3]) not in own] + o.get("guitar", []) + o.get("piano", []), key=lambda n: (n[0], n[2]))
def together(sound, out, quiet, tuning):
    """a separation spreads one instrument over several stems: read alone, each gives notes twice, or shadows. Heard together,
    then shared out. Without the second ear (torch, its weights) the usual reading stays as it is"""
    names = [k for k in PITCHED if k in sound and k not in quiet]
    if not names or not midi_judge.ready(): return
    apart = {tuple(n[:3]) for k in ("guitar", "piano") for n in out.get(k, [])}
    now = [n for k in names for n in out.get(k, []) if k != "other" or tuple(n[:3]) not in apart]
    y = np.zeros(max(len(sound[k]) for k in names), "f4")
    for k in names: y[:len(sound[k])] += sound[k]
    try: got = midi_judge.shared(midi_judge.judged(y, now), {k: sound[k] for k in names})
    except Exception as e: return print("midi_judge:", e, file=sys.stderr)  # a reading without it is better than none
    for k in names: out[k] = [[*n[:2], *m[2:]] for n, m in zip(got[k], finish(sound[k], got[k], tuning))]  # the judge already knows the ends
if old.get("rev") == 11:
    sound = {k: load(k) for k in PITCHED if wav(k)}
    out = {**old, "rev": 12}
    together(sound, out, faint(sound), old.get("tuning", 0.0))
    old = {}
    if any(k in out for k in ("guitar", "piano")): out["other"] = joined({**out, "other": [n for n in out.get("other", []) if tuple(n[:3]) not in {tuple(m[:3]) for k in ("guitar", "piano") for m in out.get(k, [])}]})
    print(json.dumps(out, separators=(",", ":")))
    sys.exit()
if old.get("rev") in (9, 10):
    sound = {k: load(k) for k in ("bass", *PITCHED, "vocals") if wav(k)}
    tuning, quiet, out = old.get("tuning", 0.0), faint(sound), {**old, "rev": 12}
    out["other"] = joined({"other": old.get("other", [])})  # the synths alone again
    for k in PITCHED + ("bass",):
        if k in out: out[k] = [] if k in quiet or k not in sound else finish(sound[k], out[k], tuning, 4 if k == "bass" else 8)
    together(sound, out, quiet, tuning)
    old = {**old, "guitar": [], "piano": []}
    if any(k in out for k in PITCHED): out["other"] = joined({k: out[k] for k in PITCHED if k in out})
    if out.get("vocals"): out["vocals"] = finish(sound["vocals"], voice(sound["vocals"], tuning, wav("vocals")), tuning)
    if old.get("rev") == 9 and wav("drums"): out["drums"] = drum_ear.hits(load("drums"))
    print(json.dumps(out, separators=(",", ":")))
    sys.exit()
sound = {k: load(k) for k in ("bass", *PITCHED, "vocals") if wav(k)}
sound = {k: y for k, y in sound.items() if len(y) > SR and np.abs(y).max() > 1e-3}  # an empty stem has no notes
quiet = faint(sound)
out = {"version": 1, "rev": 12}
ref = sound.get("other", sound.get("bass"))
if ref is not None: out["tuning"] = round(float(librosa.estimate_tuning(y=ref[:180 * SR], sr=SR)), 2)  # écart au la 440 en demi-tons (± 0,5)
tuning = out.get("tuning", 0.0)
for k in PITCHED:
    if k in sound: out[k] = [] if k in quiet else finish(sound[k], notes(sound, k, tuning), tuning)
old = {}
together(sound, out, quiet, tuning)
if any(k in out for k in PITCHED): out["other"] = joined(out)
if "bass" in sound: out["bass"] = finish(sound["bass"], line(sound["bass"], tuning), tuning, 4)
level = {k: float(np.percentile(librosa.feature.rms(y=y)[0], 95)) for k, y in sound.items()}
if level.get("vocals", 0) > 0.05 * max(level.values(), default=1): out["vocals"] = finish(sound["vocals"], voice(sound["vocals"], tuning, wav("vocals")), tuning)  # else an instrumental: only leaks
if wav("drums"): out["drums"] = drum_ear.hits(load("drums"))
print(json.dumps(out, separators=(",", ":")))
