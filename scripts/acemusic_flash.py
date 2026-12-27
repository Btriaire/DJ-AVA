"""ACE Music V1 Flash on MLX, cut down for 8 GB: the 4-bit language model writes the song and leaves, then the sound models load (engine: ACE-Music-V1-Flash code, Apache-2.0; weights: ACE Music v1 Flash Community License).
One JSON on stdin: {model, prompt, lyrics, language, bpm, key, seconds, seed, out}. Prints "PCT n", writes a WAV."""
import argparse, json, os, shutil, sys, tempfile, time
from pathlib import Path
from threading import Event, Thread

FPS = 25  # music tokens per second of song


def percent(events, tokens, frames, waited=0.0):  # 5-65 while the song is written, then 70-95 with the clock: their sound process says nothing before its end
    if "decoder" in events:
        return 98
    if "stage_handoff" in events:
        return 70 + int(25 * min(1, waited / (15 + 2.6 * frames / FPS)))
    return 5 + int(60 * min(1, tokens / max(1, frames)))


def audio_worker():  # their audio process, with the big sound model in 8 bits instead of 16: 5.1 GB made the Mac swap
    from acemusic.backend.mlx import dit, worker

    class Small(dit.Tower):
        def __init__(self, config, weights, *, bidirectional, bits=16, **k):
            super().__init__(config, weights, bidirectional=bidirectional, bits=8 if bidirectional else bits, **k)

    dit.Tower = Small
    worker.main()


def session_for(a, st, options, root, validate_options, Session):
    """A new song, or a new version of a song of the studio. Also: the tokens it already has, and how many it still needs."""
    op = st["op"] if st else "new"
    if op == "new":
        return Session(root, validate_options(options)), 0, a["seconds"] * FPS
    from acemusic.engine import Executor
    src, seed = Session.restore(root, st["song"]), options["seed"]
    if not src.state.get("condition"):  # a real song: its plan is written from the words of its card
        from acemusic.cover.encoded import describe
        src.options.update(caption=a["prompt"], lyrics=a.get("lyrics") or "[Instrumental]")
        src.state = describe(src.state, src.options)
    if op == "cover":  # the same melody and chords, another style: from the score the song was written with
        score = (src.state or {}).get("abc")
        if not score:
            raise SystemExit("this song has no score")
        length = src.timeline.committed / 48000
        return Session(root, validate_options({**options, "bpm": None, "keyscale": None, "duration": length, "score": score, "score_semitones": st["semitones"]})), 0, length * FPS
    if op == "vary":
        return src.rerender(root, seed, st["strength"]), 0, 1
    old = src.options["lyrics"]
    Executor.describe_again(src, a["prompt"], a.get("lyrics") or "[Instrumental]")
    if op == "extend":
        s = src.fork(root, seed, st["from"], overrides={"duration": st["from"] + st["length"]})
    else:
        s = src.replace(root, seed, st["from"], st["to"], st["length"], Executor.next_line(None, old, src.options["lyrics"]))
    return s, len(s.state["music_tokens"]), max(1, st["length"] * FPS)


def song_encoder():
    """The engine's own encoder, its language model cut to 8 bits layer by layer: half the memory, on a Mac with 8 GB."""
    import functools
    import mlx.core as mx
    import mlx.nn as nn
    import mlx_lm
    from acemusic.backend import song_encoder as worker
    from acemusic.backend.mlx import audio_tokenizer as t
    mlx_lm.load, add_lora = functools.partial(mlx_lm.load, lazy=True), t.add_lora

    def slim(layers, state):
        print("PCT 35", flush=True)
        add_lora(layers, state)
        for layer in layers:
            nn.quantize(layer, bits=8, class_predicate=lambda _, m: isinstance(m, nn.Linear) and m.weight.shape[-1] % 64 == 0)
            mx.eval(layer.parameters())
            mx.clear_cache()
        print("PCT 60", flush=True)
    t.add_lora = slim
    worker.main()


def encode(a, st, options, root, validate_options, Session):
    """A real song read into music tokens, so that the engine can go on from it."""
    import subprocess
    import numpy as np
    from acemusic.cover.encoded import encoded_state
    models, home = Path(a["model"]), root / st["song"]
    with tempfile.TemporaryDirectory(dir=Path(a["out"]).parent) as tmp:
        text, out = Path(tmp) / "text.json", Path(tmp) / "encoded.npz"
        text.write_text(json.dumps({"caption": options["caption"], "lyrics": options["lyrics"]}))
        subprocess.run([sys.executable, __file__, "encoder", "--backend", "mlx", "--audio", str(home / "audio.f32"), "--encoder", str(models / "audio-encoder"),
                        "--decoder", str(models / "decoder"), "--lm", str(models / "lm"), "--text", str(text), "--out", str(out)], check=True)
        with np.load(out, allow_pickle=False) as e:
            latent, tokens, first = e["latent"], e["tokens"], int(e["first"])
    s = Session(root, validate_options(options), st["song"])
    s.timeline.latent = latent.astype(np.float32, copy=False)
    s.timeline.committed = s.pcm.stat().st_size // 8
    s.state, s.status = encoded_state(tokens, first), "complete"
    s.emit("status", status="complete")
    s.save()


def keep(s, a, st, k):
    """The card of the song, beside what the engine needs to edit it later."""
    import numpy as np
    for name in ("decoded.npy", "window.npy", "overlap.npy", "tail.npy", "cancel"):
        (s.directory / name).unlink(missing_ok=True)
    pcm = np.memmap(s.pcm, mode="r", dtype="<f4").reshape(-1, 2)
    s.save()
    words = "" if s.options["lyrics"] == "[Instrumental]" else s.options["lyrics"]
    card = {
        "id": s.id, "title": st["title"] + (f" ({k + 1})" if st["count"] > 1 else ""), "op": st["op"], "parent": st["song"] or None, "style": s.options["caption"], "lyrics": words,
        "language": a.get("language"), "bpm": a.get("bpm") or 0, "key": a.get("key") or "", "seconds": round(len(pcm) / 48000, 2), "created": int(time.time() * 1000), "liked": False,
        "score": bool((s.state or {}).get("abc")), "peaks": [round(float(np.abs(x).max()), 3) for x in np.array_split(pcm, 600)],
    }
    tmp = s.directory / "song.tmp"
    tmp.write_text(json.dumps(card, ensure_ascii=False))
    tmp.replace(s.directory / "song.json")


def main():
    a = json.load(sys.stdin)
    os.environ.update(ACEMUSIC_WEIGHT_BITS="4", ACEMUSIC_MLX_CACHE_LIMIT_MB="256")
    from acemusic.audio_output import committed_pcm, write_wav
    from acemusic.backend import add_model_arguments, worker_commands
    from acemusic.options import validate_options
    from acemusic.pipeline import Pipeline
    from acemusic.session import Session
    p = argparse.ArgumentParser()
    add_model_arguments(p)
    # no draft model: it only makes the writing faster, for 3 GB more
    args = p.parse_args(["--models", a["model"], "--bits", "4", "--draft-text", "0", "--draft-music", "0", "--staged"])
    lang = a.get("language")
    st = a.get("studio")
    options = {
        "caption": a["prompt"], "lyrics": a.get("lyrics") or "[Instrumental]", "duration": a["seconds"], "seed": a["seed"], "bpm": a.get("bpm"), "keyscale": a.get("key"),
        "timesignature": "4", "language": lang if lang != "unknown" else None, "streaming": False, "fixed_window": True, "music": True,
        "abc": False, "sampler": "ab3",  # no written score first (their best published marks are without it), and the solver with half the passes: 299 s -> 132 s for 30 s
    }
    if st:
        options.update(abc=st["score"], sampling={"music": {"temperature": st["wild"]}})
    print("PCT 5", flush=True)
    if st and st["op"] == "encode":
        encode(a, st, options, Path(a["songs"]), validate_options, Session)
        return print("PCT 100", flush=True)
    with tempfile.TemporaryDirectory(dir=Path(a["out"]).parent) as tmp:
        root = Path(a["songs"]) if st else Path(tmp)
        if st:
            root.mkdir(parents=True, exist_ok=True)
            for d in root.iterdir():  # what a stopped creation left behind; an hour, not to touch a song being imported
                if len(d.name) == 32 and d.is_dir() and time.time() - d.stat().st_mtime > 3600 and not (d / "song.json").exists():
                    shutil.rmtree(d)
        commands = worker_commands(args)
        i = commands["audio"].index("acemusic.backend.mlx.worker")
        commands["audio"][i - 1:i + 1] = [__file__, "audio"]  # in place of "-m", "acemusic.backend.mlx.worker"
        pipe = Pipeline(commands, Path(tmp) / "logs", staged=True)
        count = st["count"] if st else 1
        try:
            for k in range(count):
                s, first, need = session_for(a, st, {**options, "seed": a["seed"] + k}, root, validate_options, Session)
                over = Event()

                def watch(s=s, over=over, k=k, first=first, need=need):
                    since = None
                    while not over.wait(1):
                        state, ev = s.state or {}, {e["event"] for e in list(s.events)}
                        since = since or (time.monotonic() if "stage_handoff" in ev else None)
                        p = percent(ev, len(state.get("music_tokens") or ()) - first, need, time.monotonic() - since if since else 0)
                        print("PCT", (100 * k + p) // count, flush=True)

                Thread(target=watch, daemon=True).start()
                try:
                    pipe.run(s)
                finally:
                    over.set()
                if s.status != "complete":
                    if st:
                        shutil.rmtree(s.directory, ignore_errors=True)
                    sys.exit(next((e["message"] for e in reversed(s.events) if e["event"] == "error"), s.status))
                if st:
                    keep(s, a, st, k)
                else:
                    write_wav(committed_pcm(s.pcm), a["out"])
        finally:
            pipe.close()
    print("PCT 100", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["test"]:
        assert [percent(set(), 0, 250), percent(set(), 125, 250), percent(set(), 999, 250), percent({"stage_handoff"}, 250, 250), percent({"stage_handoff"}, 250, 250, 999), percent({"stage_handoff", "decoder"}, 250, 250)] == [5, 35, 65, 70, 95, 98]
        print("ok")
    elif sys.argv[1:2] == ["audio"]:
        del sys.argv[1]
        audio_worker()
    elif sys.argv[1:2] == ["encoder"]:
        del sys.argv[1]
        song_encoder()
    else:
        main()
