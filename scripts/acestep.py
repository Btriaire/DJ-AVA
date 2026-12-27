"""ACE-Step 1.5 turbo on MLX, cut down for 8 GB: the DiT in 8 bits, each part loaded when needed and dropped once used (2.9 GB at most on an M2, 4.5 GB otherwise) (engine: ACE-Music-V1-Flash code, Apache-2.0).
One JSON on stdin: {model, prompt, lyrics, language, bpm, key, seconds, seed, source, strength, out}. Prints "PCT n", writes a WAV.
source: a WAV to make a variation of; strength 0..1 = how close to it the new sound stays."""
import json, sys, wave
from pathlib import Path
import numpy as np

RATE = 48000


def fit(x, n):
    return np.resize(x, (n, x.shape[1]))  # cut, or played again until it is long enough: a cell is often shorter than the sound asked


def read_wav(path):
    from scipy.signal import resample_poly
    with wave.open(path, "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
        x, sr = x.reshape(-1, w.getnchannels()), w.getframerate()
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    g = np.gcd(RATE, sr)
    return (x if sr == RATE else resample_poly(x, RATE // g, sr // g, axis=0)).astype(np.float32)


PIECE, JOIN = 100, 2  # seconds: a whole song at once fills 8 GB; longer ones are made in pieces that overlap


def cuts(seconds):  # [(start, length)] in whole seconds, each piece JOIN seconds over the one before
    n = max(1, -(-(seconds - JOIN) // (PIECE - JOIN)))
    at = [round(i * (seconds - JOIN) / n) for i in range(n + 1)]
    return [(a, b - a + JOIN) for a, b in zip(at, at[1:])]


def join(parts, places, rate):  # equal at the seam: both sides follow the same rhythm
    out = np.zeros((round((places[-1][0] + places[-1][1]) * rate), parts[0].shape[1]), np.float32)
    n = JOIN * rate
    for i, (x, (a, _)) in enumerate(zip(parts, places)):
        x = np.array(x, np.float32)
        if i:
            x[:n] *= np.linspace(0, 1, n, dtype=np.float32)[:, None]
        if i < len(parts) - 1:
            x[-n:] *= np.linspace(1, 0, n, dtype=np.float32)[:, None]
        out[a * rate:a * rate + len(x)] += x[: len(out) - a * rate]
    return out


def share(lyrics, n):  # the lines of a long song, in order, over its pieces
    lines = lyrics.splitlines()
    return ["\n".join(lines[round(i * len(lines) / n):round((i + 1) * len(lines) / n)]).strip() for i in range(n)]


def loud(x):
    return float(np.sqrt(np.mean(np.square(x)))) + 1e-6


def lift(x, want, top=0.94, step=RATE // 50):  # as loud as asked; the gain comes down for the peaks alone, slowly enough not to be heard
    x = x * min(2.5, want / loud(x))
    need = np.minimum(1, top / np.array([max(1e-9, np.abs(x[i:i + step]).max()) for i in range(0, len(x), step)]))
    low = np.minimum(need, np.minimum(np.append(need[1:], 1), np.append(1, need[:-1])))  # the lowest of each step and its neighbours: always low enough in between
    return x * np.interp(np.arange(len(x)), np.arange(len(low)) * step + step / 2, low).astype(np.float32)[:, None]


def main():
    import gc
    import mlx.core as mx
    from acemusic.backend.step15 import mlx as step
    from acemusic.backend.step15.cover import encode_source
    a = json.load(sys.stdin)
    root, total, seed = Path(a["model"]), int(a["seconds"]), int(a["seed"])
    mx.set_cache_limit(256 * 1024**2)
    full = step.recipe
    step.recipe = lambda path, dit=None: full(path)  # the weights were checked at the install: not hashed again for every sound
    places = cuts(total) if (a.get("source") or total > PIECE) else [(0, total)]
    sound = fit(read_wav(a["source"]), total * RATE) if a.get("source") else None

    words = share(a.get("lyrics") or "", len(places))

    def make(k, start, seconds):
        def tell(p):
            print("PCT", int((k * 100 + p) / len(places)), flush=True)

        pipe = step.Audio(root, "turbo", staged=True)
        read_words = pipe.condition

        def condition(d):  # the words first, the DiT only after: the weights are read from the disk when they are used
            out = read_words(d)
            pipe.quantize(8, lambda k: k.startswith("decoder.layers."))
            mx.clear_cache()
            tell(20)
            return out

        pipe.condition = condition
        tell(5)
        data = {
            "metadata": {"caption": a["prompt"], "duration": seconds, "language": a.get("language") or "unknown", "bpm": a.get("bpm"), "keyscale": a.get("key"), "timesignature": 4},
            "lyrics": words[k] or "[Instrumental]", "think": False,
        }
        if sound is not None:
            enc = step.SourceEncoder(pipe.vae.root)
            mean, scale = np.split(encode_source(sound[start * RATE:(start + seconds) * RATE], seconds, enc, lambda: False), 2, axis=1)
            del enc
            latent = mean + (np.logaddexp(scale, 0) + 1e-4) * np.random.default_rng([seed, 1]).standard_normal(mean.shape, dtype=np.float32)
            codes = [c for i in range(0, len(latent), 250) for c in pipe.source_tokens(latent[i:i + 250])]
            data.update(think=True, codes=codes, source_latent=latent, cover_noise_strength=float(a.get("strength", 0.3)))
            mx.clear_cache()

        def progress(i, n):
            tell(20 + int(60 * i / n))
            if i == n:
                pipe.quantized.clear()  # the model is done: its memory goes to the decoder
                mx.clear_cache()

        return pipe.offline(data, seed, lambda: False, progress=progress)  # the same seed: the pieces sound alike

    parts = []
    for k, (start, seconds) in enumerate(places):
        x = make(k, start, seconds)
        ref = sound[start * RATE:(start + seconds) * RATE] if sound is not None else (parts[0] if parts else None)
        parts.append(x if len(places) == 1 or ref is None else x * loud(ref) / loud(x))  # steady loudness across pieces
        gc.collect(); mx.clear_cache()
    pcm = join(parts, places, RATE)
    if sound is not None:
        pcm = lift(pcm, loud(sound))  # compared by ear with the song it comes from: the quieter one always seems the poorer
    with wave.open(a["out"], "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes((np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes())
    print("PCT 100", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["test"]:
        x = np.arange(10).reshape(5, 2)
        assert fit(x, 7)[5:].tolist() == [[0, 1], [2, 3]] and fit(x, 3).tolist() == x[:3].tolist()
        assert share("a\nb\nc\nd", 2) == ["a\nb", "c\nd"] and share("a\n\nb", 1) == ["a\n\nb"] and share("", 3) == [""] * 3
        assert cuts(30) == [(0, 30)] and cuts(100) == [(0, 100)]
        for n in (101, 296, 360):
            c = cuts(n)
            assert c[0][0] == 0 and sum(c[-1]) == n and max(d for _, d in c) <= PIECE + 1 and all(q[0] + q[1] - r[0] == JOIN for q, r in zip(c, c[1:])), c
            one = join([np.ones((d * 10, 2)) for _, d in c], c, 10)
            assert one.shape == (n * 10, 2) and abs(one - 1).max() < 0.06
        t = np.sin(np.arange(RATE) * 0.05)[:, None].repeat(2, 1) * np.linspace(0.05, 0.6, RATE)[:, None]
        y = lift(t, 2 * loud(t))
        assert np.abs(y).max() <= 0.9401 and 1.8 < loud(y) / loud(t) <= 2 and abs(loud(lift(t, loud(t) / 3)) * 3 / loud(t) - 1) < 1e-3
        print("ok")
    else:
        main()
