import argparse
import fnmatch
import json
import sys
import math
import re
from collections import defaultdict
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 44100
PACK_DIR = Path(".")
BRUT_DIR = Path(".")
INDEX = {}
CACHE = {}
STATS = []

NOTE_RE = re.compile(r"[A-Ga-g]#?-?\d")
PITCH_CLASS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
AUDIO_EXT = {".wav", ".flac", ".aif", ".aiff"}


def is_audio(p):
    return p.suffix.lower() in AUDIO_EXT


def read_audio(path):
    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    if data.ndim != 2:
        data = data.reshape(-1, 1)
    if data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)
    elif data.shape[1] > 2:
        data = data[:, :2]
    if sr != SR:
        g = math.gcd(SR, sr)
        up = SR // g
        down = sr // g
        data = resample_poly(data, up, down, axis=0)
    data = np.asarray(data, dtype=np.float32)
    np.nan_to_num(data, copy=False)
    return data


def parse_note(name):
    m = NOTE_RE.search(name)
    if not m:
        return None, None
    tok = m.group(0)
    letter = tok[0].upper()
    acc = 1 if "#" in tok else 0
    oct_s = tok[1 + acc:]
    try:
        octave = int(oct_s)
    except Exception:
        return None, None
    midi = 12 * (octave + 1) + PITCH_CLASS.get(letter, 0) + acc
    return float(midi), tok


def match_velocity(name, vel_list):
    if not vel_list:
        return 0.7
    for pat, v in vel_list:
        if pat is None:
            return float(v)
        if re.search(pat, name, re.I):
            return float(v)
    return float(vel_list[-1][1])


def trim_attack(x):
    if len(x) == 0:
        return x
    mono = x.mean(axis=1).astype(np.float64)
    frame = max(1, int(0.003 * SR))
    hop = max(1, frame // 2)
    if len(mono) < frame:
        return x
    sq = mono * mono
    cs = np.concatenate(([0.0], np.cumsum(sq)))
    starts = np.arange(0, len(mono) - frame + 1, hop)
    rms = np.sqrt(np.maximum((cs[starts + frame] - cs[starts]) / frame, 0.0))
    mx = float(rms.max())
    if mx <= 1e-9:
        return x
    hits = np.nonzero(rms > mx * 0.03)[0]
    if len(hits) == 0:
        return x
    first = int(starts[hits[0]])
    cut = max(0, first - int(0.004 * SR))
    y = x[cut:].copy()
    n = min(len(y), int(0.002 * SR))
    if n > 1:
        ramp = (0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n)).astype(np.float32)[:, None]
        y[:n] *= ramp
    return y


def midi_to_freq(m):
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def measure_pitch(x, expected, vote=False):
    mono = x.mean(axis=1).astype(np.float64)
    i0 = int(0.15 * SR)
    i1 = int(0.75 * SR)
    if len(mono) <= i0 + 512:
        seg = mono[:min(len(mono), i1)]
    else:
        seg = mono[i0:min(len(mono), i1)]
    if len(seg) < 512:
        return expected, 0.0

    seg = seg - seg.mean()
    n = len(seg)
    w = np.hanning(n)
    nfft = 1 << int(math.ceil(math.log2(max(2, 2 * n - 1))))
    xw = seg * w
    X = np.fft.rfft(xw, nfft)
    ac = np.fft.irfft(X * np.conj(X), nfft)[:n]
    W = np.fft.rfft(w, nfft)
    wac = np.fft.irfft(W * np.conj(W), nfft)[:n]
    den = np.maximum(wac, 0.05 * wac[0])
    acn = ac / den
    if acn[0] <= 1e-12:
        return expected, 0.0
    acn = acn / acn[0]

    def best_in_range(m_lo, m_hi):
        f_lo = midi_to_freq(m_lo)
        f_hi = midi_to_freq(m_hi)
        lag_min = max(2, int(math.floor(SR / f_hi)))
        lag_max = min(n - 2, int(math.ceil(SR / f_lo)))
        if lag_max <= lag_min:
            return -1e9, None
        sl = acn[lag_min:lag_max + 1]
        k = int(np.argmax(sl))
        idx = lag_min + k
        score = float(acn[idx])
        a = float(acn[idx - 1]) if idx - 1 >= 0 else score
        c = float(acn[idx + 1]) if idx + 1 < n else score
        denom = a - 2.0 * score + c
        delta = 0.5 * (a - c) / denom if abs(denom) > 1e-12 else 0.0
        delta = max(-0.5, min(0.5, delta))
        lag = idx + delta
        if lag <= 0:
            return score, None
        f = SR / lag
        midi = 69.0 + 12.0 * math.log2(f / 440.0)
        return score, midi

    if expected is None:
        score, midi = best_in_range(24.0, 96.0)
        if midi is None:
            return None, 0.0
        return midi, max(score, 0.0)

    if vote:  # the period and its multiples all match: the shortest that still does is the note
        cand = [(o, best_in_range(expected + o - 1.5, expected + o + 1.5)[0]) for o in (-12.0, 0.0, 12.0)]
        top = max(sc for _, sc in cand)
        if top <= 0:
            return 0.0, 0.0
        return max(o for o, sc in cand if sc >= 0.85 * top), top
    score, midi = best_in_range(expected - 1.5, expected + 1.5)
    return (expected, 0.0) if midi is None else (midi, max(score, 0.0))


def compute_loop(x):
    mono = x.mean(axis=1).astype(np.float64)
    win = int(0.1 * SR)
    hop = max(1, win // 2)
    if len(mono) < win * 2:
        return None
    sq = mono * mono
    cs = np.concatenate(([0.0], np.cumsum(sq)))
    starts = np.arange(0, len(mono) - win + 1, hop)
    rms = np.sqrt(np.maximum((cs[starts + win] - cs[starts]) / win, 0.0))
    after = starts >= int(0.5 * SR)
    if not np.any(after):
        after = np.ones(len(starts), dtype=bool)
    med = float(np.median(rms[after]))
    if med <= 1e-9:
        return None
    loud = np.nonzero(rms >= 0.35 * med)[0]
    useful = min(len(mono), int(starts[loud[-1]]) + win)
    ls = int(0.45 * useful)
    le = int(0.95 * useful)
    le = min(le, len(mono))
    ls = min(ls, le - 1)
    xf = min(int(0.4 * SR), (le - ls) // 3, ls - 1)
    if ls < 2 or le - ls < 8 or xf < 1:
        return None
    return ls, le, xf


def apply_fade_out(x, start):
    if len(x) == 0:
        return
    start = max(0, min(int(start), len(x) - 1))
    n = len(x) - start
    if n <= 0:
        return
    ramp = (0.5 + 0.5 * np.cos(np.pi * np.arange(n) / n)).astype(np.float32)[:, None]
    x[start:] *= ramp


def normalize_level(x):
    n = min(len(x), int(0.8 * SR))
    if n <= 0:
        return
    rms = math.sqrt(float(np.mean(x[:n].astype(np.float64) ** 2)))
    if rms > 1e-7:
        x *= (0.18 / rms)
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if peak > 0.97:
        x *= (0.97 / peak)
    np.clip(x, -1.0, 1.0, out=x)


def find_files(base, patterns, ci=False):
    if isinstance(patterns, str):
        patterns = [patterns]
    for pat in patterns:
        found = []
        if ci:
            pos_list = [p for p in (pat.find("*"), pat.find("?"), pat.find("[")) if p >= 0]
            prefix = pat[:min(pos_list)] if pos_list else pat
            d = base / prefix
            if not d.is_dir():
                d = d.parent
            if not d.is_dir():
                continue
            pl = pat.lower()
            for p in d.rglob("*"):
                if p.is_file() and is_audio(p):
                    rel = p.relative_to(base).as_posix().lower()
                    if fnmatch.fnmatchcase(rel, pl):
                        found.append(p)
        else:
            try:
                for p in base.glob(pat):
                    if p.is_file() and is_audio(p):
                        found.append(p)
            except Exception:
                pass
        if found:
            return sorted(set(found))
    return []


def limit_rr(entries, rr):
    if not rr or rr <= 0:
        return entries
    groups = defaultdict(list)
    for e in entries:
        key = (e["tok"] if e["tok"] else e["path"].stem, round(e["v"], 3))
        groups[key].append(e)
    out = []
    for key in sorted(groups.keys(), key=lambda k: (str(k[0]), k[1])):
        items = sorted(groups[key], key=lambda e: str(e["path"]))
        out.extend(items[:rr])
    return out


def select_every(recs, every, rr):
    if every is None or every <= 0:
        every = 1
    by_v = defaultdict(list)
    for r in recs:
        by_v[round(r["v"], 3)].append(r)
    out = []
    for v, lst in by_v.items():
        bins = defaultdict(list)
        for r in lst:
            b = int(math.floor(r["root"] / every + 0.5))
            bins[b].append(r)
        for b, items in bins.items():
            best = max(items, key=lambda r: r["score"])
            root0 = best["root"]
            same = [r for r in items if abs(r["root"] - root0) < 0.5]
            same.sort(key=lambda r: (-r["score"], str(r["path"])))
            out.extend(same[:max(1, rr)])
    out.sort(key=lambda r: (r["root"], r["v"], str(r["path"])))
    return out


def save_index():
    PACK_DIR.mkdir(parents=True, exist_ok=True)
    with open(PACK_DIR / "index.json", "w", encoding="utf-8") as f:
        json.dump(INDEX, f, ensure_ascii=False, indent=2, sort_keys=True)


def process_file_instrument(spec):
    id_ = spec["id"]
    base = BRUT_DIR / spec["base"] if spec["base"] else BRUT_DIR
    files = find_files(base, spec["globs"], spec.get("ci", False))
    if spec.get("ignore_release", False):
        files = [p for p in files if "release" not in p.name.lower()]

    if not files:
        if id_ not in INDEX:
            INDEX[id_] = {
                "name": spec["name"],
                "family": spec["family"],
                "maker": spec["maker"],
                "zones": [],
            }
            save_index()
        STATS.append({"id": id_, "zones": len(INDEX.get(id_, {}).get("zones", [])), "mb": 0.0, "cents": None})
        return

    entries = []
    for p in files:
        name = p.stem
        exp, tok = parse_note(name)
        if exp is None and id_.startswith("bs-") and re.fullmatch(r"[A-G]#?", name):
            exp, tok = 28 + (PITCH_CLASS[name[0]] + name.count("#") - 4) % 12, name  # one octave from the low E
        v = match_velocity(name, spec["vel"])
        entries.append({"path": p, "exp": exp, "tok": tok, "v": v})
    entries.sort(key=lambda e: str(e["path"]))
    entries = limit_rr(entries, spec.get("rr", 1))

    # each library names its octaves its own way: the sounds themselves say which one is meant
    votes = [measure_pitch(trim_attack(read_audio(e["path"])), e["exp"], True) for e in entries[:: max(1, len(entries) // 24)] if e["exp"] is not None]
    if votes:
        said = [o for o, sc in votes if sc > 0.35] or [0.0]
        shift = max(set(said), key=said.count)
        for e in entries:
            if e["exp"] is not None:
                e["exp"] += shift
        print(f"{id_}: octave {int(shift):+d} ({said.count(shift)}/{len(said)})")

    recs = []
    for e in entries:
        try:
            x = read_audio(e["path"])
        except Exception:
            continue
        x = trim_attack(x)
        if len(x) == 0:
            continue
        midi, score = measure_pitch(x, e["exp"])
        rec = dict(e)
        rec["meas"] = midi
        rec["score"] = score
        if e["exp"] is None:
            if midi is None or score < 0.35:
                continue
            rec["offset"] = None
            rec["root"] = midi
        else:
            if midi is not None and score >= 0.35:
                rec["offset"] = midi - e["exp"]
            else:
                rec["offset"] = None
            rec["root"] = 0.0
        recs.append(rec)

    offsets = [r["offset"] for r in recs if r.get("offset") is not None]
    med_off = float(np.median(offsets)) if offsets else 0.0

    for r in recs:
        if r["exp"] is None:
            continue
        if r.get("offset") is not None:
            r["root"] = r["meas"]
        else:
            r["root"] = r["exp"] + med_off

    selected = select_every(recs, spec.get("every", 1), spec.get("rr", 1))

    out_dir = PACK_DIR / id_
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.flac"):
        old.unlink()

    zones = []
    cap_n = int(float(spec["cap"]) * SR)
    for rec in selected:
        try:
            x = read_audio(rec["path"])
        except Exception:
            continue
        x = trim_attack(x)
        if len(x) == 0:
            continue
        if len(x) > cap_n:
            x = x[:cap_n].copy()

        lp = compute_loop(x) if spec.get("loop", False) else None
        fade_len = int(0.08 * SR)
        if lp is not None:
            start_fade = max(len(x) - fade_len, lp[1])
        else:
            start_fade = len(x) - fade_len
        if lp is not None:
            x = x[: lp[1] + 64].copy()
        else:
            apply_fade_out(x, start_fade)
        normalize_level(x)

        n = len(zones) + 1
        rel = f"{id_}/{n}.flac"
        out_path = PACK_DIR / rel
        sf.write(str(out_path), x, SR, subtype="PCM_16", format="FLAC")

        zone = {
            "f": rel,
            "root": round(float(rec["root"]), 3),
            "v": round(float(rec["v"]), 3),
        }
        if lp is not None:
            zone["ls"] = int(lp[0])
            zone["le"] = int(lp[1])
            zone["xf"] = int(lp[2])
        zones.append(zone)

    INDEX[id_] = {
        "name": spec["name"],
        "family": spec["family"],
        "maker": spec["maker"],
        "zones": zones,
    }
    save_index()

    mb = 0.0
    for z in zones:
        try:
            mb += (PACK_DIR / z["f"]).stat().st_size / 1e6
        except Exception:
            pass
    cents = float(np.median([abs(r["offset"]) for r in recs if r.get("offset") is not None]) * 100.0) if offsets else None
    STATS.append({"id": id_, "zones": len(zones), "mb": mb, "cents": cents})


def get_zone(instr_id, midi, v):
    inst = INDEX.get(instr_id)
    if not inst:
        return None
    zones = inst.get("zones", [])
    if not zones:
        return None
    return min(zones, key=lambda z: (abs(float(z["root"]) - float(midi)), abs(float(z["v"]) - float(v))))


def load_zone_audio(zone):
    key = zone["f"]
    if key in CACHE:
        return CACHE[key]
    try:
        data = read_audio(PACK_DIR / key)
    except Exception:
        data = None
    CACHE[key] = data
    return data


def note(instr_id, midi, v, hold=6.0):
    z = get_zone(instr_id, midi, v)
    if z is None:
        return None
    src = load_zone_audio(z)
    if src is None or len(src) == 0:
        return None

    ratio = 2.0 ** ((float(midi) - float(z["root"])) / 12.0)
    hold_n = int(hold * SR)

    if abs(ratio - 1.0) < 1e-6:
        x = src.copy()
    else:
        n_out = max(1, int(len(src) / ratio))
        idx = np.arange(n_out, dtype=np.float64) * ratio
        base = np.arange(len(src), dtype=np.float64)
        ch0 = np.interp(idx, base, src[:, 0]).astype(np.float32)
        ch1 = np.interp(idx, base, src[:, 1]).astype(np.float32)
        x = np.stack([ch0, ch1], axis=1)

    if "ls" in z and "le" in z:
        ls = int(round(float(z["ls"]) / ratio))
        le = int(round(float(z["le"]) / ratio))
        xf = int(round(float(z.get("xf", 0)) / ratio))
        le = max(1, min(le, len(x)))
        ls = max(0, min(ls, le - 1))
        xf = min(xf, (le - ls) // 3, max(0, ls - 1))
        if xf >= 1 and le - ls >= 8 and ls >= 1:
            out = x[:le].copy()
            chunk = x[ls:le]
            guard = 0
            while len(out) < hold_n and len(chunk) > xf and guard < 2000:
                guard += 1
                if len(out) >= xf:
                    w = np.linspace(0.0, 1.0, xf, dtype=np.float32)[:, None]
                    out[-xf:] = out[-xf:] * (1.0 - w) + chunk[:xf] * w
                    out = np.concatenate([out, chunk[xf:]], axis=0)
                else:
                    out = np.concatenate([out, chunk[xf:]], axis=0)
            return out[:hold_n]

    return x[:min(len(x), hold_n)].copy()


def add_note(mix, sig, gain_db, pan, delay_ms):
    if sig is None or len(sig) == 0:
        return
    off = int(float(delay_ms) * SR / 1000.0)
    end = min(len(mix), off + len(sig))
    if end <= off:
        return
    seg = sig[:end - off].copy()
    theta = (float(pan) + 1.0) * math.pi / 4.0
    gl = math.cos(theta) * math.sqrt(2.0)
    gr = math.sin(theta) * math.sqrt(2.0)
    g = 10.0 ** (float(gain_db) / 20.0)
    seg[:, 0] *= gl * g
    seg[:, 1] *= gr * g
    mix[off:end] += seg


def build_ensemble(spec):
    global CACHE
    CACHE = {}
    id_ = spec["id"]
    cap = float(spec["cap"])
    cap_n = int(cap * SR)
    loop = bool(spec.get("loop", False))

    roots = list(range(28, 97, 3))
    vels = [0.45, 0.9]

    out_dir = PACK_DIR / id_
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.flac"):
        old.unlink()

    zones = []
    for v in vels:
        for m in roots:
            mix = np.zeros((cap_n, 2), dtype=np.float32)

            if spec.get("bass") and m <= 50:
                add_note(mix, note(spec["bass"], m, v), 0.0, 0.5, 0.0)
                if (m - 12) >= 24 and m < 62:
                    add_note(mix, note(spec["bass"], m - 12, v), -5.0, 0.5, 0.0)

            if spec.get("cello") and 36 <= m <= 72:
                add_note(mix, note(spec["cello"], m, v), 0.0, 0.4, 6.0)

            if spec.get("viola") and 48 <= m <= 84:
                add_note(mix, note(spec["viola"], m, v), 0.0, 0.1, 12.0)

            if spec.get("violin") and m >= 55:
                add_note(mix, note(spec["violin"], m, v), 0.0, -0.45, 18.0)
                if m >= 67:
                    add_note(mix, note(spec["violin"], m + 12, v), -10.0, -0.45, 18.0)

            peak = float(np.max(np.abs(mix))) if len(mix) else 0.0
            if peak < 1e-6:
                continue

            lp = compute_loop(mix) if loop else None
            fade_len = int(0.08 * SR)
            if lp is not None:
                start_fade = max(len(mix) - fade_len, lp[1])
            else:
                start_fade = len(mix) - fade_len
            apply_fade_out(mix, start_fade)
            normalize_level(mix)

            n = len(zones) + 1
            rel = f"{id_}/{n}.flac"
            out_path = PACK_DIR / rel
            sf.write(str(out_path), mix, SR, subtype="PCM_16", format="FLAC")

            zone = {
                "f": rel,
                "root": round(float(m), 3),
                "v": round(float(v), 3),
            }
            if lp is not None:
                zone["ls"] = int(lp[0])
                zone["le"] = int(lp[1])
                zone["xf"] = int(lp[2])
            zones.append(zone)

    INDEX[id_] = {
        "name": spec["name"],
        "family": spec["family"],
        "maker": spec["maker"],
        "zones": zones,
    }
    save_index()
    CACHE = {}

    mb = 0.0
    for z in zones:
        try:
            mb += (PACK_DIR / z["f"]).stat().st_size / 1e6
        except Exception:
            pass
    STATS.append({"id": id_, "zones": len(zones), "mb": mb, "cents": None})


VSCO_VEL = [
    ("_v1(?![0-9])", 0.35),
    ("_v2(?![0-9])", 0.7),
    ("_v3(?![0-9])", 0.95),
    (None, 0.7),
]
DEFAULT_VEL = [(None, 0.7)]


def S(id_, name, family, maker, globs, cap=6.0, loop=False, rr=1, every=1,
      vel=None, base="", ci=False, ignore_release=False):
    return {
        "id": id_,
        "name": name,
        "family": family,
        "maker": maker,
        "globs": globs,
        "cap": cap,
        "loop": loop,
        "rr": rr,
        "every": every,
        "vel": vel if vel is not None else DEFAULT_VEL,
        "base": base,
        "ci": ci,
        "ignore_release": ignore_release,
    }


VMAKER = "Versilian Studios"
VBASE = "VSCO-2-CE/Strings"

FILE_SPECS = [
    S("violins-sus", "Violons tenus", "Cordes tenues", VMAKER,
      ["Violin Section/susVib/*.wav", "Violin Section/SusVib/*.wav"],
      cap=6.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),
    S("violas-sus", "Altos tenus", "Cordes tenues", VMAKER,
      ["Viola Section/susvib/*", "Viola Section/SusVib/*"],
      cap=6.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),
    S("celli-sus", "Violoncelles tenus", "Cordes tenues", VMAKER,
      ["Cello Section/susvib/*", "Cello Section/SusVib/*"],
      cap=6.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),
    S("bass-sus", "Contrebasse tenue", "Cordes tenues", VMAKER,
      ["Solo Contrabass/SusVib/*", "Solo Contrabass/susvib/*"],
      cap=6.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),

    S("violins-trem", "Violons tremolo", "Tremolos", VMAKER,
      ["Violin Section/Trem/trem/*", "Violin Section/trem/trem/*", "Violin Section/Trem/*"],
      cap=5.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),
    S("violas-trem", "Altos tremolo", "Tremolos", VMAKER,
      ["Viola Section/Trem/trem/*", "Viola Section/trem/trem/*", "Viola Section/Trem/*"],
      cap=5.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),
    S("celli-trem", "Violoncelles tremolo", "Tremolos", VMAKER,
      ["Cello Section/Trem/trem/*", "Cello Section/trem/trem/*", "Cello Section/Trem/*"],
      cap=5.0, loop=True, rr=1, every=2, vel=VSCO_VEL, base=VBASE),

    S("violins-pizz", "Violons pizzicato", "Pizzicati", VMAKER,
      ["Violin Section/Pizz/*", "Violin Section/pizz/*"],
      cap=2.2, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("violas-pizz", "Altos pizzicato", "Pizzicati", VMAKER,
      ["Viola Section/pizz/*", "Viola Section/Pizz/*"],
      cap=2.2, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("celli-pizz", "Violoncelles pizzicato", "Pizzicati", VMAKER,
      ["Cello Section/pizzT/*", "Cello Section/PizzT/*", "Cello Section/pizz/*"],
      cap=2.2, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("bass-pizz", "Contrebasse pizzicato", "Pizzicati", VMAKER,
      ["Solo Contrabass/Pizz/*", "Solo Contrabass/pizz/*"],
      cap=2.2, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),

    S("violins-spic", "Violons spiccato", "Spiccato", VMAKER,
      ["Violin Section/Spic/*", "Violin Section/spic/*"],
      cap=1.4, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("violas-spic", "Altos spiccato", "Spiccato", VMAKER,
      ["Viola Section/spic/*", "Viola Section/Spic/*"],
      cap=1.4, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("celli-spic", "Violoncelles spiccato", "Spiccato", VMAKER,
      ["Cello Section/Spic/*", "Cello Section/spic/*"],
      cap=1.4, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),
    S("bass-spic", "Contrebasse spiccato", "Spiccato", VMAKER,
      ["Solo Contrabass/spic/*", "Solo Contrabass/Spic/*"],
      cap=1.4, loop=False, rr=2, every=2, vel=VSCO_VEL, base=VBASE),

    S("gt-nylon", "Guitare classique", "Guitares acoustiques", "FreePats",
      ["spanish-classical-guitar/samples/*.flac"],
      cap=5.0, rr=1, every=2, vel=[(None, 0.7)]),
    S("eg-clean", "Guitare electrique clean", "Guitares electriques", "FreePats",
      ["electric-guitar-FSBS-clean/samples/bridge/small/*",
       "electric-guitar-FSBS-clean/samples/**/*.flac"],
      cap=5.0, rr=1, every=1, vel=[(None, 0.7)]),
    S("eg-jazz", "Guitare electrique jazz", "Guitares electriques", "FreePats",
      ["electric-guitar-FSBS-jazz/samples/bridge/small/*",
       "electric-guitar-FSBS-jazz/samples/**/*.flac"],
      cap=5.0, rr=1, every=1, vel=[(None, 0.7)]),
    S("eg-dist", "Guitare electrique distorsion", "Guitares electriques", "FreePats",
      ["electric-guitar-FSBS-dist2/samples/**/*.flac"],
      cap=5.0, rr=2, every=2, vel=[("soft", 0.4), (None, 0.85)]),
    S("bs-finger", "Basse doigts", "Basses", "FreePats",
      ["electric-bass-YR/samples/finger/*.flac"],
      cap=4.0, rr=1, every=1, vel=[(None, 0.7)], ci=True),
    S("bs-pick", "Basse mediator", "Basses", "FreePats",
      ["electric-bass-YR/samples/pick/*.flac"],
      cap=4.0, rr=1, every=1, vel=[(None, 0.7)], ci=True),

    S("gt-steel", "Guitare acier", "Guitares acoustiques", "Karoryfer",
      ["karoryfer.shinyguitar/Samples/acoustic/*_vl*_rr[12]_1.wav"],
      cap=5.0, rr=2, every=3,
      vel=[("_vl1", 0.3), ("_vl2", 0.55), ("_vl3", 0.8), ("_vl4", 0.95)],
      ignore_release=True),
    S("eg-shiny", "Guitare electrique shiny", "Guitares electriques", "Karoryfer",
      ["karoryfer.shinyguitar/Samples/electric/*_vl*_rr[12]_2.wav"],
      cap=5.0, rr=2, every=3,
      vel=[("_vl1", 0.3), ("_vl2", 0.55), ("_vl3", 0.8), ("_vl4", 0.95)],
      ignore_release=True),
    S("gt-emily", "Guitare Emily", "Guitares acoustiques", "Karoryfer",
      ["karoryfer.emilyguitar/notes/*_rr[12].wav"],
      cap=3.0, rr=1, every=3,
      vel=[("_mf", 0.6), ("_p", 0.3), ("_f", 0.9)],
      ignore_release=True),
]

ENSEMBLE_SPECS = [
    {
        "id": "orch-sus",
        "name": "Orchestre cordes tenues",
        "family": "Grand orchestre",
        "maker": "La Ruche",
        "bass": "bass-sus",
        "cello": "celli-sus",
        "viola": "violas-sus",
        "violin": "violins-sus",
        "loop": True,
        "cap": 6.0,
    },
    {
        "id": "orch-trem",
        "name": "Orchestre tremolos",
        "family": "Grand orchestre",
        "maker": "La Ruche",
        "bass": None,
        "cello": "celli-trem",
        "viola": "violas-trem",
        "violin": "violins-trem",
        "loop": True,
        "cap": 6.0,
    },
    {
        "id": "orch-pizz",
        "name": "Orchestre pizzicati",
        "family": "Grand orchestre",
        "maker": "La Ruche",
        "bass": "bass-pizz",
        "cello": "celli-pizz",
        "viola": "violas-pizz",
        "violin": "violins-pizz",
        "loop": False,
        "cap": 2.2,
    },
    {
        "id": "orch-spic",
        "name": "Orchestre spiccato",
        "family": "Grand orchestre",
        "maker": "La Ruche",
        "bass": "bass-spic",
        "cello": "celli-spic",
        "viola": "violas-spic",
        "violin": "violins-spic",
        "loop": False,
        "cap": 1.4,
    },
]

ENSEMBLE_MAP = {s["id"]: s for s in ENSEMBLE_SPECS}
ALL_SPECS = FILE_SPECS + ENSEMBLE_SPECS
ALL_IDS = [s["id"] for s in ALL_SPECS]


def check():
    """Reads the pack again: files, loops, peaks, and the pitch each zone really plays."""
    good = True
    for sid, inst in INDEX.items():
        fine = 0
        for z in inst["zones"]:
            x, _ = sf.read(str(PACK_DIR / z["f"]), dtype="float32", always_2d=True)
            assert 20 <= z["root"] <= 110 and np.abs(x).max() <= 1, z
            assert "ls" not in z or z["xf"] < z["ls"] < z["le"] <= len(x), z
            midi, score = measure_pitch(x, z["root"])
            fine += score < 0.35 or abs(midi - z["root"]) < 0.4
        share = fine / max(1, len(inst["zones"]))
        good = good and bool(inst["zones"]) and share >= 0.85
        print(f"{sid}: {len(inst['zones'])} zones, {share:.0%}")
    return good


def main():
    global PACK_DIR, BRUT_DIR, INDEX

    parser = argparse.ArgumentParser(description="Build small playable sound banks.")
    parser.add_argument("brut")
    parser.add_argument("pack")
    parser.add_argument("--only", default=None)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    BRUT_DIR = Path(args.brut)
    PACK_DIR = Path(args.pack)
    PACK_DIR.mkdir(parents=True, exist_ok=True)

    idx_path = PACK_DIR / "index.json"
    if idx_path.exists():
        try:
            with open(idx_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                INDEX = data
        except Exception:
            INDEX = {}

    if args.check:
        sys.exit(0 if check() else 1)

    if args.only:
        wanted = [s.strip() for s in args.only.split(",") if s.strip()]
        run_set = set(wanted)
        ordered = [sid for sid in ALL_IDS if sid in run_set]
        unknown = [sid for sid in wanted if sid not in set(ALL_IDS)]
        for sid in unknown:
            print(f"unknown instrument: {sid}")
    else:
        ordered = list(ALL_IDS)

    for sid in ordered:
        if sid in ENSEMBLE_MAP:
            build_ensemble(ENSEMBLE_MAP[sid])
        else:
            spec = next(s for s in FILE_SPECS if s["id"] == sid)
            process_file_instrument(spec)

    save_index()

    for st in STATS:
        cents = "-" if st["cents"] is None else f"{st['cents']:.1f}"
        print(f"{st['id']} zones={st['zones']} Mo={st['mb']:.2f} ecart_median={cents}")


if __name__ == "__main__":
    main()
