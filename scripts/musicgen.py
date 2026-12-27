"""AudioCraft's MusicGen (small), run offline. One JSON on stdin: {model, prompt, seconds, seed, source, out}. Prints "PCT n", writes a WAV.
source: a WAV whose last seconds the model goes on from; the file written then starts with those seconds."""
import json, sys, wave
import numpy as np


def tail(x, rate, seconds):
    return x[-int(rate * seconds):]


def read_wav(path):
    with wave.open(path, "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
        return x.reshape(-1, w.getnchannels()).mean(axis=1), w.getframerate()


def main():
    import torch
    from scipy.signal import resample_poly
    from transformers import AutoProcessor, MusicgenForConditionalGeneration, StoppingCriteria, StoppingCriteriaList
    a = json.load(sys.stdin)
    torch.manual_seed(int(a["seed"]))
    # the graphics chip in half precision: half the memory, and 33 s instead of 167 s on a Mac with 8 GB
    where, kind = ("mps", torch.float16) if torch.backends.mps.is_available() else ("cpu", torch.float32)
    proc = AutoProcessor.from_pretrained(a["model"], local_files_only=True)
    model = MusicgenForConditionalGeneration.from_pretrained(a["model"], local_files_only=True, use_safetensors=True, attn_implementation="eager", torch_dtype=kind).eval().to(where)
    rate, steps = model.config.audio_encoder.sampling_rate, int(a["seconds"] * model.config.audio_encoder.frame_rate)
    print("PCT 5", flush=True)
    kw = {"text": [a["prompt"]], "padding": True, "return_tensors": "pt"}
    if a.get("source"):
        x, sr = read_wav(a["source"])
        g = np.gcd(rate, sr)
        kw.update(audio=tail(resample_poly(tail(x, sr, 10), rate // g, sr // g), rate, 10), sampling_rate=rate)

    class Tick(StoppingCriteria):
        n = 0

        def __call__(self, ids, scores, **_):
            Tick.n += 1
            if Tick.n % 10 == 0:
                print("PCT", 5 + int(90 * min(1, Tick.n / steps)), flush=True)
            return torch.zeros(ids.shape[0], dtype=torch.bool, device=ids.device)

    # oneDNN cannot build the decoder's LSTM on Apple silicon ("could not create a primitive")
    with torch.inference_mode(), torch.backends.mkldnn.flags(enabled=False):
        y = model.generate(**{k: (v.to(where, kind) if v.is_floating_point() else v.to(where)) for k, v in proc(**kw).items()}, do_sample=True, guidance_scale=3, max_new_tokens=steps, stopping_criteria=StoppingCriteriaList([Tick()]))
    y = y[0, 0].float().cpu().numpy()
    y = y / max(1.0, float(np.abs(y).max()) / 0.97)
    with wave.open(a["out"], "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes((y * 32767).astype("<i2").tobytes())
    print("PCT 100", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["test"]:
        assert len(tail(np.zeros(100), 10, 3)) == 30 and len(tail(np.zeros(5), 10, 3)) == 5
        print("ok")
    else:
        main()
