#!/bin/zsh
# Installs the engines of "Créer" (Atelier): AudioCraft's MusicGen small, ACE-Step 1.5 turbo, ACE Music V1 Flash and Magenta RealTime 2 small, about 25 GB, outside the project.
set -e
D=${MUSIC_GEN_DIR:-/Volumes/AI_STUDIO/heavy_caches/dj_app_music_gen}
mkdir -p $D/models; cd $D
export HF_HUB_DISABLE_TELEMETRY=1 HF_HOME=$D/hf
[ -x venv-musicgen/bin/python ] || uv venv --python 3.11 venv-musicgen
uv pip install -q --python venv-musicgen/bin/python torch "transformers>=4.51,<4.58" scipy
[ -d ACE-Music-V1-Flash ] || git clone -q --depth 1 --branch v0.4.1 https://github.com/ACE-Music/ACE-Music-V1-Flash.git
# not "uv sync": it resolves the Windows and CUDA builds too
[ -x ACE-Music-V1-Flash/.venv/bin/python ] || uv venv --python 3.12 ACE-Music-V1-Flash/.venv
uv pip install -q --python ACE-Music-V1-Flash/.venv/bin/python -e "./ACE-Music-V1-Flash[mlx]"
[ -x venv-magenta/bin/python ] || uv venv --python 3.12 venv-magenta
uv pip install -q --python venv-magenta/bin/python "mlx==0.32.1" ai-edge-litert numpy scipy sentencepiece # this very MLX: the model is exported for it
venv-musicgen/bin/python - $D/models <<'PY'
import sys
from huggingface_hub import snapshot_download as get
get("facebook/musicgen-small", local_dir=sys.argv[1] + "/musicgen-small", allow_patterns=["*.json", "model.safetensors", "*.txt", "*.model", "README.md"])
get("ACE-Step/Ace-Step1.5", local_dir=sys.argv[1] + "/ace-step", allow_patterns=["acestep-v15-turbo/*", "vae/*", "Qwen3-Embedding-0.6B/*", "README.md"])
# its licence is accepted by use: https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE
get("ACE-Music/ACE-Music-V1-Flash", revision="24af681c6be59f85cca8213a898de2e0b854ea04", local_dir=sys.argv[1] + "/ace-music", allow_patterns=["config.json", "LICENSE", "README.md", "lm-mlx-4bit/*", "dit/*", "decoder/*", "lm/*"])
# the audio encoder (ACE Music Studio goes on from a real song): research, learning and personal use only
get("mcnameface/ACE-Music-v1-Flash-MS2-Latent-Encoder", revision="5e03a95288047135273a99d13d5a33166d8d32f8", local_dir=sys.argv[1] + "/ace-music/audio-encoder/ms2", allow_patterns=["*.safetensors", "LICENSE*", "NOTICE"])
get("HoppouAI/ACE-Music-v1-Flash-LM-Audio-Tokenizer", revision="4bf3f89aedf20ee4bda487e56814e7dfa730dc02", local_dir=sys.argv[1] + "/ace-music/audio-encoder/tokenizer", allow_patterns=["*.safetensors", "LICENSE*", "NOTICE"])
get("google/magenta-realtime-2", revision="696c73aabc7e667da01503ed99fa93be70a3b97e", local_dir=sys.argv[1] + "/magenta-rt2", allow_patterns=["README.md", "models/mrt2_small/*", "resources/musiccoca/*"])
PY
echo "Installé dans $D"
