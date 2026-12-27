"""Music that never stops, steered while it plays: Magenta RealTime 2 small (Google; code Apache-2.0, weights CC-BY-4.0).

The model comes ready to run (.mlxfn): this file only feeds it, after magenta_rt/mlx/system.py and magenta_rt/musiccoca.py.
argv: MODEL_DIR CACHE_DIR. stdin: one order a line, {"styles": [[words or {"song": file of 48 kHz stereo floats}, weight], ...], "drums": bool, "notes": [midi], "wild": 1.3}; the end of stdin stops it.
stdout: 48 kHz stereo, 16 bits, no header. stderr: READY, then STEP <ms a frame of 40 ms> now and then.
"""
import hashlib
import json
import sys
import threading
import time
from pathlib import Path

import numpy as np

FRAME, OFFSET, LEVELS, KEPT = 0.04, 7, 12, 6  # OFFSET: reserved tokens; KEPT: the coarse levels of the style, as their own app does
LEAD = 0.5  # seconds made ahead: what a change of style waits for


def mix(vectors, weights):
    """The place between the styles, on the sphere where they live."""
    v = np.tensordot(np.maximum(np.asarray(weights, np.float32), 0), np.asarray(vectors, np.float32), 1)
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-6 else np.asarray(vectors[0], np.float32)


def conditions(style, notes, drums):
    """Three rows: what is asked, the same without the style, the same without the notes. -1 leaves the choice to the model."""
    n = np.full(128, -1, np.int32)
    n[[p for p in notes if 0 <= p < 128]] = 3
    s = np.full(LEVELS, -1, np.int32)
    s[:KEPT] = np.asarray(style[:KEPT])
    d = np.array([-1 if drums else 0], np.int32)
    free = lambda x: np.full_like(x, -1)
    return [np.concatenate(r)[None, None] + OFFSET for r in ((s, n, d), (free(s), n, d), (s, free(n), d))]


class Styles:
    """Words or a song to a point of the style space (MusicCoCa). Known ones are read from the disk; the big readers leave the memory at once."""

    def __init__(self, where, cache):
        self.where, self.cache, self.known, self.quant = where, cache, {}, None

    def net(self, name):
        from ai_edge_litert.interpreter import Interpreter
        i = Interpreter(model_path=str(self.where / f"{name}.tflite"), num_threads=4)
        i.allocate_tensors()
        return i

    @staticmethod
    def run(net, *inputs):
        for d, x in zip(net.get_input_details(), inputs):
            net.set_tensor(d["index"], x.reshape(d["shape"]).astype(d["dtype"]))
        net.invoke()
        return net.get_tensor(net.get_output_details()[0]["index"])

    def words(self, text):
        import sentencepiece
        ids = [1] + sentencepiece.SentencePieceProcessor(model_file=str(self.where / "spm.model")).EncodeAsIds(text.lower())[:127]
        net, row, pad = self.net("text_encoder"), np.zeros(128, np.int32), np.ones(128, np.float32)
        row[:len(ids)], pad[:len(ids)] = ids, 0
        return self.run(net, *(row if d["dtype"] == np.int32 else pad for d in net.get_input_details())).ravel()

    def song(self, sound):
        from scipy.signal import resample_poly
        rate, x = 48000, np.fromfile(sound, "<f4").reshape(-1, 2).mean(1)
        starts = [int(len(x) * p) for p in (0.25, 0.5, 0.7)] if len(x) > 40 * rate else [0]  # ten seconds at three places are enough for a style
        prep, enc, out = self.net("audio_preprocessor"), self.net("music_encoder"), []
        for s in starts:
            y = resample_poly(x[s:s + 10 * rate], 1, 3)[:160000]
            out.append(self.run(enc, self.run(prep, np.pad(y, (0, 160000 - len(y))))).ravel())
        return np.mean(out, 0)

    def vector(self, s):
        name = s if isinstance(s, str) else f"song:{s['song']}"
        if name not in self.known:
            f = self.cache / f"{hashlib.sha256(name.encode()).hexdigest()[:24]}.npy"
            if f.exists():
                v = np.load(f)
            else:
                v = self.words(s) if isinstance(s, str) else self.song(s["song"])
                v = (v / np.linalg.norm(v)).astype(np.float32)
                self.cache.mkdir(parents=True, exist_ok=True)
                np.save(f, v)
            self.known[name] = v
        return self.known[name]

    def tokens(self, styles):
        self.quant = self.quant or self.net("pretrained_vector_quantizer")
        return self.run(self.quant, mix([self.vector(s) for s, _ in styles], [w for _, w in styles])).ravel()[:LEVELS].astype(np.int32)


def main():
    import mlx.core as mx
    root, cache = Path(sys.argv[1]), Path(sys.argv[2])
    styles, now, stop, first = Styles(root / "resources/musiccoca", cache), {}, threading.Event(), threading.Event()

    def listen():
        for line in sys.stdin:
            try:
                o = json.loads(line)
                t = styles.tokens(o["styles"])
                now["order"] = (conditions(t, o.get("notes") or [], o.get("drums", True)), float(o.get("wild", 1.3)))
                first.set()
            except Exception as e:  # a style that cannot be read must not stop the music
                print("ERR", repr(e)[:300], file=sys.stderr, flush=True)
        stop.set()
        first.set()

    threading.Thread(target=listen, daemon=True).start()
    mx.set_cache_limit(128 << 20)
    d = root / "models/mrt2_small"
    fn, (saved, meta) = mx.import_function(str(d / "mrt2_small.mlxfn")), mx.load(str(d / "mrt2_small_state.safetensors"), return_metadata=True)
    state = [saved[f"state_{i}"] for i in range(len(saved))]
    negatives, skip = int(meta.get("signature_num_negative_inputs", 2)), 1 + (meta.get("output_tokens") == "true")
    fresh = state
    first.wait()
    out, t0, made, spent, args, have = sys.stdout.buffer, None, -10, [], None, None  # ten frames to warm up, not heard
    while not stop.is_set():
        a = time.monotonic()
        if now["order"] is not have:
            have = now["order"]
            (ask, *no), wild = have
            args = [mx.array(ask), mx.array([wild]), mx.array([40], mx.int32), mx.array([3.0]), mx.array([5.0]), mx.array([1.0]), *[mx.array(x) for x in no[:negatives]], mx.full((1, 12), -1, mx.int32)]
        r = fn(args + state)
        mx.eval(r)
        state = list(r[skip:])
        made += 1
        if made <= 0:
            state = fresh
            continue
        out.write(np.clip(np.array(r[0])[0].T, -32768, 32767).astype("<i2").tobytes())
        out.flush()
        spent.append(time.monotonic() - a)
        if t0 is None:
            t0 = time.monotonic()
            print("READY", file=sys.stderr, flush=True)
        if made % 50 == 0:
            print(f"STEP {1000 * sum(spent) / len(spent):.1f}", file=sys.stderr, flush=True)
            spent.clear()
        time.sleep(max(0, made * FRAME - LEAD - (time.monotonic() - t0)))


def test():
    a, b = np.eye(768, dtype=np.float32)[:2]
    m = mix([a, b], [1, 1])
    assert abs(np.linalg.norm(m) - 1) < 1e-6 and abs(m[0] - m[1]) < 1e-6 and np.allclose(mix([a, b], [0, 0]), a)
    ask, no_style, no_notes = conditions(np.arange(12), [60, 200], False)
    assert ask.shape == (1, 1, 141) and list(ask[0, 0, :7]) == [7, 8, 9, 10, 11, 12, 6] and ask[0, 0, 72] == 10 and ask[0, 0, 140] == 7
    assert (no_style[0, 0, :12] == 6).all() and no_style[0, 0, 72] == 10 and (no_notes[0, 0, 12:140] == 6).all() and conditions(np.arange(12), [], True)[0][0, 0, 140] == 6
    print("ok")


if __name__ == "__main__":
    test() if sys.argv[1:] == ["test"] else main()
