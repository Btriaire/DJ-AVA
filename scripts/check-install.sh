#!/bin/sh
# What DJSynth needs on this Mac besides its own code: each engine is started, each model is looked for. sh scripts/check-install.sh
cd "$(dirname "$0")/.." || exit 1
D=/Volumes/AI_STUDIO/heavy_caches; G=${MUSIC_GEN_DIR:-$D/dj_app_music_gen}; bad=0
say() { if [ "$1" = 0 ]; then echo "ok      $2"; else echo "MANQUE  $2 : $3"; bad=1; fi; }
py() { "$1" -c "$2" >/dev/null 2>&1; say $? "$3" "$4"; }     # an engine that starts
file() { [ -s "$1" ]; say $? "$2" "$3"; }                      # a model that is there
[ -d .stems-cache/ ]; say $? "dossier des stems" "mkdir -p $D/dj_app_stems_cache"
py .venv-stems/bin/python "import torch, librosa, onnxruntime, basic_pitch" "tempo, tonalité" "sh scripts/setup-stems.sh"
py .venv-mlx/bin/python "import mlx.core, demucs_mlx" "séparation des stems" "uv python install 3.11.15"
py .venv-spotdl/bin/python "import spotdl" "Spotify (spotDL)" "uv python install 3.11.15"
py "$HOME/.djsynth-midi/bin/python" "import basic_pitch" "notes MIDI" "sh scripts/setup-pitch.sh"
py "$HOME/.djsynth-pitch/bin/python" "import swift_f0" "hauteur de la voix" "sh scripts/setup-pitch.sh"
py "$D/dj_app_midi_models/venv/bin/python" "import numpy" "conversion MIDI fine" "uv python install 3.11.15"
py "$G/venv-musicgen/bin/python" "import transformers" "MusicGen" "sh scripts/setup-music-gen.sh"
py "$G/venv-magenta/bin/python" "import mlx.core" "Magenta" "uv python install 3.12.13"
py "$G/ACE-Music-V1-Flash/.venv/bin/python" "import mlx.core" "ACE Music" "uv python install 3.12.13"
for m in htdemucs htdemucs_ft htdemucs_6s; do file "$HOME/.cache/demucs-mlx/$m.safetensors" "modèle $m" "se retélécharge à la première séparation"; done
for m in encoder separator; do file "$HOME/.djsynth-stems/fission/$m.safetensors" "modèle Fission ($m)" ".venv-stems/bin/python scripts/install_fission.py"; done
file "$HOME/.djsynth-stems/phaseit/phaseit.onnx" "modèle PhaseIt" "voir scripts/phaseit_grid.py"
for m in ace-music ace-step magenta-rt2 musicgen-small; do [ -n "$(ls -A "$G/models/$m" 2>/dev/null)" ]; say $? "modèle $m" "sh scripts/setup-music-gen.sh"; done
[ -n "$(ls -A /Volumes/AI_STUDIO/audio_samples/djsynth_vrais_sons/pack 2>/dev/null)" ]; say $? "vrais sons" "dossier djsynth_vrais_sons/pack"
command -v ffmpeg >/dev/null || [ -x /opt/homebrew/bin/ffmpeg ]; say $? "ffmpeg" "brew install ffmpeg"
[ $bad = 0 ] && echo "Tout est là."; exit $bad
