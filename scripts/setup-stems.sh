#!/bin/sh
# The Python of DJSynth's readings (tempo, key, notes) and of the torch separation: .venv-stems, about 1 GB. Safe to run again.
cd "$(dirname "$0")/.." || exit 1
V=.venv-stems; [ -L "$V" ] && V=$(readlink "$V") # the folder may live on another disk
[ -x "$V/bin/python" ] || uv venv -q --python 3.11.15 "$V" || exit 1
uv pip install -q --python "$V/bin/python" "torch==2.12.1" "torchaudio==2.11.*" demucs librosa soundfile scipy einops "onnxruntime==1.31.*" basic-pitch pretty_midi "setuptools<81" || exit 1
"$V/bin/python" -c "import torch, torchaudio, librosa, soundfile, onnxruntime, demucs, basic_pitch, pretty_midi" && echo "stems: prêt dans $V"
