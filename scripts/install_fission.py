"""Stem Fission v1-Small (Meta, MIT): downloads the two released weight files and writes them for MLX, next to each other.
.venv-stems/bin/python scripts/install_fission.py   (1.7 GB downloaded, 850 MB kept; safe to run again)
Source: https://github.com/facebookresearch/stem-fission"""
import hashlib, math, os, subprocess, sys, tempfile
import numpy as np

HOME = os.environ.get("FISSION_HOME") or os.path.expanduser("~/.djsynth-stems/fission")
URL = "https://huggingface.co/facebook/stem-fission/resolve/main/"
FILES = {"encoder": "stem-fission-v1-Small-encoder-da2aaa09.pt", "separator": "stem-fission-v1-Small-separator-967e9642.pt"}  # the name ends with the start of the sha256
MLX = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".venv-mlx", "bin", "python")
SAVE = "import sys, numpy as np, mlx.core as mx; z = np.load(sys.argv[1]); mx.save_safetensors(sys.argv[2], {k: mx.array(z[k]) for k in z.files})"

def fetch(name):
    path = os.path.join(HOME, name)
    if not os.path.exists(path):
        subprocess.run(["curl", "-fL", "--retry", "3", "-C", "-", "-o", path + ".part", URL + name], check=True); os.rename(path + ".part", path)
    with open(path, "rb") as f: digest = hashlib.file_digest(f, "sha256").hexdigest()
    if not digest.startswith(name.rsplit("-", 1)[1][:-3]): sys.exit(f"{name}: not the released file ({digest[:8]})")
    return path

def convert(part, path):
    """half precision, convolutions channels-last, plus the two fixed filters of the encoder (resampling to 24 kHz, mel)"""
    import torch
    from torchaudio.functional import melscale_fbanks
    from torchaudio.functional.functional import _get_sinc_resample_kernel
    out = {}
    for k, v in torch.load(path, map_location="cpu", weights_only=True, mmap=True).items():
        if k.endswith(".weight") and k.split(".")[-2] in ("conv", "conv_in", "conv_out", "patch_embedding"): v = v.movedim(1, -1)
        out[k] = v.contiguous().to(torch.float16).numpy()
    if part == "encoder":
        out["mel"] = melscale_fbanks(513, 0.0, 12000.0, 128, 24000, "slaney", "slaney").numpy()
        kernel, width = _get_sinc_resample_kernel(44100, 24000, math.gcd(44100, 24000))
        out["sinc"], out["sinc_width"] = kernel[:, 0].numpy(), np.array([width])
    with tempfile.TemporaryDirectory(dir=HOME) as t:
        np.savez(t + "/w.npz", **out)
        subprocess.run([MLX, "-c", SAVE, t + "/w.npz", t + "/w.safetensors"], check=True)
        os.rename(t + "/w.safetensors", f"{HOME}/{part}.safetensors")

if __name__ == "__main__":
    os.makedirs(HOME, exist_ok=True)
    for part, name in FILES.items():
        if os.path.exists(f"{HOME}/{part}.safetensors"): print(part, "already there"); continue
        path = fetch(name); convert(part, path); os.remove(path); print(part, "ready")
