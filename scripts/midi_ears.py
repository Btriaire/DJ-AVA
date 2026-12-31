"""What a neural network trained on real guitars (GAPS, MIT) hears in a sound: midi_ears.py in.wav out.npz
-> on, fr: 100 pictures a second, 88 keys, 0..1. Runs in its own Python (torch), kept out of the project with its weights."""
import os, sys, types
for k in ("matplotlib", "matplotlib.pyplot"): sys.modules.setdefault(k, types.ModuleType(k))  # asked for by the library, never used here
import librosa, numpy as np, torch
from numpy.core.multiarray import _reconstruct, scalar
from piano_transcription_inference import PianoTranscription
from piano_transcription_inference.models import Regress_onset_offset_frame_velocity_CRNN as Net

torch.serialization.add_safe_globals([(_reconstruct, "numpy.core.multiarray._reconstruct"), (scalar, "numpy.core.multiarray.scalar"), np.ndarray, np.dtype] + [type(np.dtype(t)) for t in ("f4", "f8", "i4", "i8", "u4", "b1")])
src, dst = sys.argv[1:3]
dev = "mps" if torch.backends.mps.is_available() else "cpu"
net = Net(100, 88)
net.load_state_dict(torch.load(os.path.join(os.path.dirname(sys.prefix), "w", "guitar-gaps.pth"), map_location="cpu", weights_only=True)["model"], strict=False)
net.eval().to(dev)
y = librosa.load(src, sr=16000, mono=True)[0]
y, n, T = y / max(1e-6, float(np.abs(y).max(initial=0))), 160000, len(y) // 160
tool = PianoTranscription.__new__(PianoTranscription)
seg = tool.enframe(np.concatenate([y, np.zeros(-len(y) % n + n)]).astype("f4")[None], n)
on, fr = [], []
with torch.no_grad():
    for i in range(0, len(seg), 4):  # four pieces of ten seconds at a time: 8 GB machines
        r = net(torch.from_numpy(seg[i:i + 4]).to(dev))
        on.append(r["reg_onset_output"].float().cpu().numpy()); fr.append(r["frame_output"].float().cpu().numpy())
np.savez(dst, **{k: tool.deframe(np.concatenate(v))[:T].astype("f2") for k, v in (("on", on), ("fr", fr))})
