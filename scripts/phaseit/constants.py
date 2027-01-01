"""Shared signal-processing and metrical constants for PhaseIt."""

SAMPLE_RATE: int = 22050
FPS: int = 50
HOP_LENGTH: int = SAMPLE_RATE // FPS  # 441 samples -> exact 20.0 ms hop
FRAME_DT: float = 1.0 / FPS  # 0.02 s

N_MELS: int = 128
N_FFT_HARM: int = 2048  # Harmonic / sub-bass frequency resolution
N_FFT_PERC: int = 256   # ~5.8 ms crisp percussive transient resolution
FMIN_HZ: float = 30.0
FMAX_HZ: float = 11000.0

TARGET_RMS_DB: float = -14.0
MIN_BPM: float = 40.0
MAX_BPM: float = 240.0

# Supported discrete bar meters for PhaseIt v3.5 generalized harmonic coupling.
# Index 0..5 -> M in (2, 3, 4, 5, 6, 7); index 6 -> "other" (e.g. 1 or >=8).
METER_CLASSES: tuple[int, ...] = (2, 3, 4, 5, 6, 7)
METER_OTHER_CLASS: int = len(METER_CLASSES)
NUM_METER_CLASSES: int = len(METER_CLASSES) + 1
DEFAULT_METER_CLASS: int = METER_CLASSES.index(4)


def meter_to_class(beats_per_bar: int) -> int:
    try:
        return METER_CLASSES.index(int(beats_per_bar))
    except ValueError:
        return METER_OTHER_CLASS


def class_to_meter(cls_idx: int) -> int:
    if 0 <= cls_idx < len(METER_CLASSES):
        return METER_CLASSES[cls_idx]
    return 4
