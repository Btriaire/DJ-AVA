"""Elasticity-gated RTS Kalman Phase-Locked Loop (PLL), Meter-Aware Viterbi & Coherent Phasor Decoder.

Converts PhaseIt's continuous whole-song oscillator predictions into clean,
Rekordbox PQTZ-compatible beat grids: `[(beat_number, tempo_x100, time_ms)]`.
Supports arbitrary/changing meters (2/4, 3/4, 4/4, 5/4, 6/8, 7/8), octave-safe
tempo disambiguation, and optional +/-8 ms percussive transient micro-snap.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.optimize import minimize_scalar
from scipy.signal import find_peaks

from phaseit.constants import FPS, FRAME_DT, MAX_BPM, METER_CLASSES, MIN_BPM


@dataclass
class BeatEntry:
    beat_number: int  # 1..M (1 = downbeat)
    tempo_x100: int   # BPM * 100
    time_ms: int      # integer milliseconds (Rekordbox PQTZ)
    time_sec: float   # exact sub-ms float seconds


@dataclass
class DecodedGrid:
    beats: list[BeatEntry]
    regime: str                  # "constant" | "piecewise" | "elastic"
    anchors_sec: list[float]
    segment_regimes: list[str]
    median_bpm: float
    phrase_offset_beats: int     # 0, M, 2M, or 3M
    dominant_meter: int = 4      # Most common beats-per-bar (e.g. 4, 3, 5, 6)


def _wrap_cycles(x: np.ndarray | float) -> np.ndarray | float:
    """Wrap phase difference in cycles into [-0.5, +0.5)."""
    return (x + 0.5) % 1.0 - 0.5


def _weighted_median(values: np.ndarray, weights: np.ndarray) -> float:
    if values.size == 0:
        return 2.0
    w = np.maximum(weights, 0.0)
    if float(w.sum()) < 1e-8:
        return float(np.median(values))
    order = np.argsort(values)
    v_s = values[order]
    w_s = w[order]
    cdf = np.cumsum(w_s) / w_s.sum()
    idx = int(np.searchsorted(cdf, 0.5))
    return float(v_s[min(idx, len(v_s) - 1)])


def _sample_signal_local_max(sig: np.ndarray, times_sec: np.ndarray, fps: int, radius: int = 1) -> np.ndarray:
    """Sample local peak of a 1D signal within +/- `radius` frames around each timestamp."""
    if len(times_sec) == 0 or len(sig) == 0:
        return np.empty(0, dtype=np.float64)
    n = len(sig)
    centers = np.clip(np.rint(times_sec * fps).astype(np.int64), 0, n - 1)
    if radius <= 0:
        return sig[centers].astype(np.float64)
    vals = sig[centers].astype(np.float64)
    for d in range(1, radius + 1):
        vals = np.maximum(vals, sig[np.clip(centers - d, 0, n - 1)])
        vals = np.maximum(vals, sig[np.clip(centers + d, 0, n - 1)])
    return vals


def _coherent_phasor_fit(
    times: np.ndarray,
    u1: np.ndarray,
    weights: np.ndarray,
    omega_init: float,
    bpm_min: float = MIN_BPM,
    bpm_max: float = MAX_BPM,
) -> tuple[float, float, float, float]:
    """Fit exact constant tempo `omega*` (beats/s) and phase offset `phi0` (cycles)
    by maximizing coherent phasor alignment across ALL frames in a segment.

    Returns `(omega_opt, phi0_opt, coherence_R, rms_err_ms)`.
    """
    w_sum = float(np.sum(weights))
    if w_sum < 1e-6 or len(times) < 4:
        return omega_init, 0.0, 0.0, 999.0

    t0 = times[0]
    t_rel = times - t0
    w_u1 = weights * u1

    lo = max(bpm_min / 60.0, omega_init * 0.94)
    hi = min(bpm_max / 60.0, omega_init * 1.06)

    # Coarse grid spacing <= 0.12 cycles across full segment duration guarantees we
    # never miss the narrow main lobe of the coherent phasor peak.
    dur = max(float(t_rel[-1] - t_rel[0]), 1.0)
    step = min(0.005, 0.12 / dur)
    n_grid = max(41, min(4001, int(np.ceil((hi - lo) / step)) + 1))
    grid = np.linspace(lo, hi, n_grid)

    best_r = -1.0
    best_omega = omega_init
    chunk = 128
    for i in range(0, len(grid), chunk):
        omegas = grid[i : i + chunk]
        angles = -2.0 * np.pi * omegas[:, None] * t_rel[None, :]
        phasor = np.exp(1j * angles) @ w_u1
        r_vals = np.abs(phasor) / w_sum
        j = int(np.argmax(r_vals))
        if float(r_vals[j]) > best_r:
            best_r = float(r_vals[j])
            best_omega = float(omegas[j])

    fine_half = max(2.0 * (hi - lo) / max(n_grid - 1, 1), 1e-4)

    def _neg_coherence(om: float) -> float:
        s = np.sum(w_u1 * np.exp(-2j * np.pi * om * t_rel))
        return -float(np.abs(s) / w_sum)

    res = minimize_scalar(
        _neg_coherence,
        bounds=(max(lo, best_omega - fine_half), min(hi, best_omega + fine_half)),
        method="bounded",
        options={"xatol": 1e-7},
    )
    omega_opt = float(res.x)
    s_opt = complex(np.sum(w_u1 * np.exp(-2j * np.pi * omega_opt * t_rel)))
    coherence = float(abs(s_opt) / w_sum)
    phi0_rel = float(np.angle(s_opt) / (2.0 * np.pi))
    phi0_abs = (phi0_rel - omega_opt * t0) % 1.0

    # Measure robust trimmed RMS phase timing error (ms) on confident frames so a
    # few seam frames right at an anchor/splice boundary don't distort a clean segment.
    conf = weights >= 0.35
    if int(np.sum(conf)) >= 4:
        pred_cycles = omega_opt * times[conf] + phi0_abs
        obs_cycles = np.angle(u1[conf]) / (2.0 * np.pi)
        err_ms = np.abs(_wrap_cycles(obs_cycles - pred_cycles) / omega_opt) * 1000.0
        p95 = float(np.percentile(err_ms, 95))
        inliers = err_ms[err_ms <= p95]
        rms_err_ms = float(np.sqrt(np.mean(inliers**2))) if inliers.size > 0 else float(np.sqrt(np.mean(err_ms**2)))
    else:
        rms_err_ms = 999.0

    return omega_opt, phi0_abs, coherence, rms_err_ms


def _disambiguate_constant_octave(
    seg_t: np.ndarray,
    omega_opt: float,
    phi0_abs: float,
    beat_prob_full: np.ndarray | None,
    fps: int = FPS,
    bpm_min: float = MIN_BPM,
    bpm_max: float = MAX_BPM,
) -> tuple[float, float]:
    """Resolve 0.5x / 2.0x tempo octave errors on constant segments using `beat_prob`.

    Only flips when the auxiliary onset head shows overwhelming, unambiguous evidence
    that beats fall on every second cycle (0.5x) or on exact mid-beat subdivisions (2.0x).
    """
    if beat_prob_full is None or len(seg_t) < 2 * fps:
        return omega_opt, phi0_abs

    t_start, t_end = float(seg_t[0]), float(seg_t[-1])
    k0 = int(np.ceil(omega_opt * t_start + phi0_abs - 1e-9))
    k1 = int(np.floor(omega_opt * t_end + phi0_abs + 1e-9))
    if k1 - k0 < 8:
        return omega_opt, phi0_abs

    ks = np.arange(k0, k1 + 1, dtype=np.float64)
    beat_ts = (ks - phi0_abs) / omega_opt
    on_scores = _sample_signal_local_max(beat_prob_full, beat_ts, fps=fps, radius=1)

    # Check 0.5x (double-time error: only even OR odd beats carry real onset energy)
    half_om = 0.5 * omega_opt
    if half_om >= bpm_min / 60.0 and len(on_scores) >= 12:
        even_m = float(np.mean(on_scores[0::2]))
        odd_m = float(np.mean(on_scores[1::2]))
        hi_m = max(even_m, odd_m)
        lo_m = min(even_m, odd_m)
        if hi_m >= 0.25 and lo_m < 0.25 * hi_m:
            # Keep the stronger parity as integer cycles of half_om
            anchor_t = beat_ts[0] if even_m >= odd_m else beat_ts[1]
            new_phi0 = (-half_om * anchor_t) % 1.0
            return half_om, new_phi0

    # Check 2.0x (half-time error: midpoints have nearly equal beat_prob to integer beats)
    dbl_om = 2.0 * omega_opt
    if dbl_om <= bpm_max / 60.0 and len(beat_ts) >= 8:
        mid_ts = beat_ts[:-1] + 0.5 / omega_opt
        mid_scores = _sample_signal_local_max(beat_prob_full, mid_ts, fps=fps, radius=1)
        on_mean = float(np.mean(on_scores))
        mid_mean = float(np.mean(mid_scores))
        # Also verify midpoints aren't just wide smear from high BPM (require IBI_2x >= 250ms)
        if (1.0 / dbl_om) >= 0.25 and mid_mean >= 0.30 and mid_mean >= 0.72 * max(on_mean, 1e-6):
            new_phi0 = (2.0 * phi0_abs) % 1.0
            return dbl_om, new_phi0

    return omega_opt, phi0_abs


def _micro_snap_constant_phase(
    beat_times: np.ndarray,
    onset_env: np.ndarray | None,
    omega: float,
    max_snap_ms: float = 8.0,
    fps: int = FPS,
) -> float:
    """Optional +/- `max_snap_ms` global transient alignment for constant DJ grids."""
    if onset_env is None or len(beat_times) < 8 or max_snap_ms <= 0.0:
        return 0.0
    max_shift_sec = max_snap_ms / 1000.0
    shifts = np.linspace(-max_shift_sec, max_shift_sec, 17)
    n = len(onset_env)
    best_s = 0.0
    best_val = -1e18
    for sh in shifts:
        f_pos = np.clip((beat_times + sh) * fps, 0.0, n - 1.0001)
        i0 = np.floor(f_pos).astype(np.int64)
        i1 = np.minimum(i0 + 1, n - 1)
        w = f_pos - i0
        val = float(np.mean((1.0 - w) * onset_env[i0] + w * onset_env[i1]))
        if val > best_val:
            best_val = val
            best_s = float(sh)
    # Only apply snap if it meaningfully improves onset alignment (>3% gain)
    f0 = np.clip(beat_times * fps, 0.0, n - 1.0001)
    i0 = np.floor(f0).astype(np.int64)
    i1 = np.minimum(i0 + 1, n - 1)
    w = f0 - i0
    base_val = float(np.mean((1.0 - w) * onset_env[i0] + w * onset_env[i1]))
    if best_val > base_val * 1.03:
        return best_s
    return 0.0


def _rts_kalman_pll(
    times: np.ndarray,
    u1: np.ndarray,
    weights: np.ndarray,
    omega_obs: np.ndarray,
    elasticity: np.ndarray,
    dt: float = FRAME_DT,
    bpm_min: float = MIN_BPM,
    bpm_max: float = MAX_BPM,
) -> tuple[np.ndarray, np.ndarray]:
    """Fixed-interval RTS Kalman Phase-Locked Loop (PLL) over `[Phi(t), omega(t)]`.

    Process noise on tempo `omega` is gated directly by the model's predicted
    `elasticity(t)`. Low-elasticity tracks (subtle vinyl/tape drift) use a tight
    low-bandwidth floor (0.03) for ultra-low BPM jitter, while high-elasticity live
    drummers get full tracking bandwidth.
    """
    n = len(times)
    om_min = bpm_min / 60.0
    om_max = bpm_max / 60.0
    om_init = float(np.clip(_weighted_median(omega_obs, weights), om_min, om_max))

    conf_idx = np.where(weights >= 0.3)[0]
    i0 = int(conf_idx[0]) if conf_idx.size > 0 else 0
    phi_at_i0 = float(np.angle(u1[i0]) / (2.0 * np.pi)) % 1.0
    phi_init = phi_at_i0 - om_init * (times[i0] - times[0])

    x_filt = np.zeros((n, 2), dtype=np.float64)
    p_filt = np.zeros((n, 2, 2), dtype=np.float64)
    x_pred = np.zeros((n, 2), dtype=np.float64)
    p_pred = np.zeros((n, 2, 2), dtype=np.float64)

    f_mat = np.array([[1.0, dt], [0.0, 1.0]], dtype=np.float64)
    f_t = f_mat.T

    x = np.array([phi_init, om_init], dtype=np.float64)
    p = np.array([[0.25, 0.0], [0.0, 0.05]], dtype=np.float64)

    obs_angles = np.angle(u1) / (2.0 * np.pi)
    q_om_min = 2.0e-7   # Tight stability when elasticity ~ 0
    q_om_max = 1.8e-4   # Tracks smooth live-drummer drift & tempo ramps cleanly

    for k in range(n):
        if k > 0:
            x = f_mat @ x
            x[1] = float(np.clip(x[1], om_min, om_max))
            el = float(np.clip(elasticity[k], 0.0, 1.0))
            # v3.5 tighter floor (0.03 vs 0.15) keeps adaptive vinyl drift smooth with low jitter
            q_om = q_om_min + (q_om_max - q_om_min) * (0.03 + 0.97 * el * el)
            q_mat = np.array([[1.0e-6, 0.0], [0.0, q_om]], dtype=np.float64)
            p = f_mat @ p @ f_t + q_mat

        x_pred[k] = x
        p_pred[k] = p

        w_k = float(weights[k])
        if w_k > 0.15:
            r_phi = (0.04 / max(w_k, 0.15)) ** 2
            r_om = (0.12 / max(w_k, 0.15)) ** 2
            y = np.array(
                [
                    float(_wrap_cycles(obs_angles[k] - x[0])),
                    float(np.clip(omega_obs[k], om_min, om_max) - x[1]),
                ],
                dtype=np.float64,
            )
            s = p + np.diag([r_phi, r_om])
            det = s[0, 0] * s[1, 1] - s[0, 1] * s[1, 0]
            if det > 1e-18:
                s_inv = np.array([[s[1, 1], -s[0, 1]], [-s[1, 0], s[0, 0]]], dtype=np.float64) / det
                k_gain = p @ s_inv
                x = x + k_gain @ y
                x[1] = float(np.clip(x[1], om_min, om_max))
                p = (np.eye(2) - k_gain) @ p

        x_filt[k] = x
        p_filt[k] = p

    # Backward RTS smoothing pass
    x_smooth = x_filt.copy()
    for k in range(n - 2, -1, -1):
        pk_next = p_pred[k + 1]
        det = pk_next[0, 0] * pk_next[1, 1] - pk_next[0, 1] * pk_next[1, 0]
        if det > 1e-18:
            inv_next = np.array(
                [[pk_next[1, 1], -pk_next[0, 1]], [-pk_next[1, 0], pk_next[0, 0]]],
                dtype=np.float64,
            ) / det
            g_gain = p_filt[k] @ f_t @ inv_next
            x_smooth[k] = x_filt[k] + g_gain @ (x_smooth[k + 1] - x_pred[k + 1])
            x_smooth[k, 1] = float(np.clip(x_smooth[k, 1], om_min, om_max))

    return x_smooth[:, 0], x_smooth[:, 1]


def _extract_integer_crossings(times: np.ndarray, phi: np.ndarray, omega: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Find exact sub-millisecond timestamps where continuous `phi(t)` crosses integers."""
    if len(times) < 2:
        return np.empty(0, dtype=np.float64), np.empty(0, dtype=np.float64)
    phi_mono = np.maximum.accumulate(phi)
    k_start = int(np.ceil(phi_mono[0] - 1e-9))
    k_end = int(np.floor(phi_mono[-1] + 1e-9))
    if k_end < k_start:
        return np.empty(0, dtype=np.float64), np.empty(0, dtype=np.float64)
    ks = np.arange(k_start, k_end + 1, dtype=np.float64)
    beat_times = np.interp(ks, phi_mono, times)
    beat_omegas = np.interp(beat_times, times, omega)
    return beat_times, beat_omegas


def _viterbi_bar_numbers(
    z4_b: np.ndarray,
    meter: int = 4,
    transition_penalty: float = 5.5,
) -> list[int]:
    """M-state Viterbi decoder over bar-phase states `0..M-1` (`beat_number = s + 1`).

    Allows seamless bar-1 re-locking after bootleg splices or meter drops while
    preventing single-bar noise from flipping a steady groove.
    """
    n = len(z4_b)
    if n == 0:
        return []
    z4_u = z4_b / np.maximum(np.abs(z4_b), 1e-4)
    angles = np.exp(-1j * (2.0 * np.pi / float(meter)) * np.arange(meter, dtype=np.float64))
    emit = np.real(z4_u[:, None] * angles[None, :])  # (N, M)

    dp = np.full((n, meter), -1e18, dtype=np.float64)
    back = np.zeros((n, meter), dtype=np.int32)
    dp[0] = emit[0]

    trans = np.full((meter, meter), -transition_penalty, dtype=np.float64)
    for s_prev in range(meter):
        trans[s_prev, (s_prev + 1) % meter] = 0.0

    for k in range(1, n):
        scores = dp[k - 1][:, None] + trans
        best_prev = np.argmax(scores, axis=0)
        back[k] = best_prev
        dp[k] = scores[best_prev, np.arange(meter)] + emit[k]

    states = np.zeros(n, dtype=np.int32)
    states[-1] = int(np.argmax(dp[-1]))
    for k in range(n - 2, -1, -1):
        states[k] = back[k + 1, states[k + 1]]

    return [int(s) + 1 for s in states]


def _viterbi_multi_meter_bar_numbers(
    z_bar_b: np.ndarray,
    meter_prob_b: np.ndarray,         # (N, len(METER_CLASSES)) probabilities for M in 2..7
    downbeat_prob_b: np.ndarray | None = None,
    meter_weight: float = 0.65,
    downbeat_weight: float = 0.35,
    meter_switch_penalty: float = 3.2,
    splice_penalty: float = 6.0,
) -> tuple[list[int], list[int]]:
    """Generalized 27-state `(M, s)` Viterbi HMM for arbitrary & time-varying meters.

    States enumerate `(M, s)` for `M in (2, 3, 4, 5, 6, 7)` and `s in 0..M-1`.
    Clean downbeat meter switches (`(M1, M1-1) -> (M2, 0)`) pay a modest bar-boundary
    cost, while mid-bar splices pay `splice_penalty`, handling 3/4, 5/4, 6/8, 2-beat
    EDM pickups, mid-song meter switches, and bootleg splices in <1 ms!
    """
    n = len(z_bar_b)
    if n == 0:
        return [], []

    # Enumerate states
    state_m: list[int] = []
    state_s: list[int] = []
    state_cls: list[int] = []
    for cls_idx, m in enumerate(METER_CLASSES):
        for s in range(m):
            state_m.append(m)
            state_s.append(s)
            state_cls.append(cls_idx)
    n_states = len(state_m)
    arr_m = np.asarray(state_m, dtype=np.float64)
    arr_s = np.asarray(state_s, dtype=np.float64)
    arr_cls = np.asarray(state_cls, dtype=np.int64)

    # Precompute emission matrix (N, n_states)
    z_u = z_bar_b / np.maximum(np.abs(z_bar_b), 1e-4)
    phase_ref = np.exp(-1j * 2.0 * np.pi * (arr_s / arr_m))  # (S,)
    emit = np.real(z_u[:, None] * phase_ref[None, :])        # (N, S)

    # Meter log-probability emission
    p_m = np.clip(meter_prob_b[:, : len(METER_CLASSES)], 1e-4, 1.0)
    p_m = p_m / np.maximum(p_m.sum(axis=1, keepdims=True), 1e-6)
    emit += meter_weight * np.log(p_m[:, arr_cls])

    # Optional downbeat onset boost on s == 0
    if downbeat_prob_b is not None:
        is_db_state = (arr_s == 0.0).astype(np.float64)
        emit += downbeat_weight * (downbeat_prob_b[:, None] * is_db_state[None, :])

    # Transition matrix (S_prev, S_cur)
    trans = np.full((n_states, n_states), -splice_penalty, dtype=np.float64)
    for i in range(n_states):
        mi, si = state_m[i], state_s[i]
        for j in range(n_states):
            mj, sj = state_m[j], state_s[j]
            if mi == mj and sj == (si + 1) % mi:
                trans[i, j] = 0.0
            elif si == mi - 1 and sj == 0 and mi != mj:
                trans[i, j] = -meter_switch_penalty

    dp = np.full((n, n_states), -1e18, dtype=np.float64)
    back = np.zeros((n, n_states), dtype=np.int32)
    dp[0] = emit[0]

    for k in range(1, n):
        scores = dp[k - 1][:, None] + trans
        best_prev = np.argmax(scores, axis=0)
        back[k] = best_prev
        dp[k] = scores[best_prev, np.arange(n_states)] + emit[k]

    path = np.zeros(n, dtype=np.int32)
    path[-1] = int(np.argmax(dp[-1]))
    for k in range(n - 2, -1, -1):
        path[k] = back[k + 1, path[k + 1]]

    beat_numbers = [state_s[int(st)] + 1 for st in path]
    meters = [state_m[int(st)] for st in path]
    return beat_numbers, meters


def _align_bar_and_phrase(
    beat_times: np.ndarray,
    z4_full: np.ndarray,
    z16_full: np.ndarray,
    fps: int = FPS,
    allow_splice_flips: bool = False,
    meter_prob_full: np.ndarray | None = None,
    downbeat_prob_full: np.ndarray | None = None,
) -> tuple[list[int], int, int]:
    """Lock bar-1 (`beat_number` 1..M), 4-bar phrase offset, and dominant meter across a segment."""
    if len(beat_times) == 0:
        return [], 0, 4
    f_coords = np.clip(beat_times * fps, 0.0, len(z4_full) - 1.0001)
    idx0 = np.floor(f_coords).astype(np.int64)
    idx1 = np.minimum(idx0 + 1, len(z4_full) - 1)
    frac = f_coords - idx0
    z4_b = (1.0 - frac) * z4_full[idx0] + frac * z4_full[idx1]
    z16_b = (1.0 - frac) * z16_full[idx0] + frac * z16_full[idx1]

    ks = np.arange(len(beat_times), dtype=np.float64)
    dom_meter = 4

    if meter_prob_full is not None and meter_prob_full.shape[0] >= len(METER_CLASSES):
        # Sample per-beat meter probabilities: (N, C_std)
        mp_std = meter_prob_full[: len(METER_CLASSES)]  # (6, T)
        mp_b = ((1.0 - frac)[None, :] * mp_std[:, idx0] + frac[None, :] * mp_std[:, idx1]).T  # (N, 6)
        mean_mp = np.mean(mp_b, axis=0)
        top_cls = int(np.argmax(mean_mp))
        dom_meter = METER_CLASSES[top_cls]
        top_conf = float(mean_mp[top_cls])

        db_b = (
            _sample_signal_local_max(downbeat_prob_full, beat_times, fps=fps, radius=1)
            if downbeat_prob_full is not None
            else None
        )

        if (not allow_splice_flips) and top_conf >= 0.72:
            # High-confidence constant single-meter segment (e.g. steady 3/4, 4/4, 5/4, 6/8)
            best_psi = 0
            best_score = -1e18
            for psi in range(dom_meter):
                target = np.exp(1j * (2.0 * np.pi / float(dom_meter)) * (ks + psi))
                score = float(np.sum(np.real(z4_b * np.conj(target))))
                if db_b is not None:
                    score += 0.35 * float(np.sum(db_b[((np.arange(len(beat_times)) + psi) % dom_meter) == 0]))
                if score > best_score:
                    best_score = score
                    best_psi = psi
            beat_numbers = [int((k + best_psi) % dom_meter) + 1 for k in range(len(beat_times))]
        else:
            # Mixed-meter, uncertain-meter, or elastic/spliced segment -> 27-state multi-meter Viterbi!
            beat_numbers, decoded_meters = _viterbi_multi_meter_bar_numbers(
                z4_b, mp_b, downbeat_prob_b=db_b
            )
            if decoded_meters:
                vals, cnts = np.unique(decoded_meters, return_counts=True)
                dom_meter = int(vals[int(np.argmax(cnts))])
            best_psi = (beat_numbers[0] - 1) % dom_meter
    else:
        # Legacy v1/v2/v3 4/4 path (100% backwards-compatible)
        if allow_splice_flips:
            beat_numbers = _viterbi_bar_numbers(z4_b, meter=4, transition_penalty=5.5)
            best_psi = (beat_numbers[0] - 1) % 4
        else:
            best_psi = 0
            best_score = -1e18
            for psi in range(4):
                target = np.exp(1j * (2.0 * np.pi / 4.0) * (ks + psi))
                score = float(np.sum(np.real(z4_b * np.conj(target))))
                if score > best_score:
                    best_score = score
                    best_psi = psi
            beat_numbers = [int((k + best_psi) % 4) + 1 for k in range(len(beat_times))]

    # Phrase-1 alignment among the 4 possible bar offsets (0, 1, 2, 3 bars -> 0, M, 2M, 3M beats)
    best_p16 = 0
    best_p16_score = -1e18
    phrase_len = 4 * dom_meter
    for bar_idx in range(4):
        beat_shift = bar_idx * dom_meter
        target16 = np.exp(1j * (2.0 * np.pi / float(phrase_len)) * (ks + best_psi + beat_shift))
        score = float(np.sum(np.real(z16_b * np.conj(target16))))
        if score > best_p16_score:
            best_p16_score = score
            best_p16 = beat_shift

    return beat_numbers, best_p16, dom_meter


def _rhythmic_activity_weights(z1: np.ndarray, beat_prob: np.ndarray | None, fps: int) -> np.ndarray:
    """Compute per-frame rhythmic confidence in [0, 1].

    When `phase_beat` is unit-normalized on S^1, `|z1| == 1` everywhere; if the
    auxiliary onset head `beat_prob` is provided, we derive a smooth +/-0.75s local
    peak-activity envelope so silent intros/outros/breakdowns are down-weighted.
    """
    mag = np.clip(np.abs(z1), 0.0, 1.0)
    if beat_prob is None:
        return mag
    win = max(5, int(round(1.5 * fps)))
    env = maximum_filter1d(beat_prob.astype(np.float64), size=win, mode="nearest")
    env = uniform_filter1d(env, size=max(3, fps // 2), mode="nearest")
    act = np.clip(env / 0.45, 0.05, 1.0)
    return mag * act


def decode_phaseit_grid(
    phase_beat: np.ndarray,      # (2, T)
    phase_bar: np.ndarray,       # (2, T)
    phase_phrase: np.ndarray,    # (2, T)
    log_tempo: np.ndarray,       # (T,)
    anchor_prob: np.ndarray,     # (T,)
    elasticity: np.ndarray,      # (T,)
    beat_prob: np.ndarray | None = None,      # Optional (T,) auxiliary onset confidence
    downbeat_prob: np.ndarray | None = None,  # Optional (T,) auxiliary downbeat confidence
    meter_prob: np.ndarray | None = None,     # Optional (7, T) softmax meter probabilities (v3.5+)
    transient_snap_env: np.ndarray | None = None,  # Optional (T,) onset flux for +/-8ms DJ snap
    fps: int = FPS,
    mode: Literal["auto", "constant", "elastic"] = "auto",
    anchor_thresh: float = 0.45,
    octave_disambiguate: bool = True,
    bpm_min: float = MIN_BPM,
    bpm_max: float = MAX_BPM,
) -> DecodedGrid:
    """Decode PhaseIt oscillator & DJ-grid heads into a clean Rekordbox PQTZ grid."""
    t_len = phase_beat.shape[1]
    times = np.arange(t_len, dtype=np.float64) / float(fps)

    z1 = phase_beat[0].astype(np.float64) + 1j * phase_beat[1].astype(np.float64)
    z4 = phase_bar[0].astype(np.float64) + 1j * phase_bar[1].astype(np.float64)
    z16 = phase_phrase[0].astype(np.float64) + 1j * phase_phrase[1].astype(np.float64)
    weights = _rhythmic_activity_weights(z1, beat_prob, fps=fps)
    u1 = z1 / np.maximum(np.abs(z1), 1e-6)
    omega_obs = np.clip(np.exp(log_tempo.astype(np.float64)), bpm_min / 60.0, bpm_max / 60.0)

    # 1. Anchor segmentation
    anchors_frames: list[int] = []
    if mode != "constant" and t_len > 6 * fps:
        peaks, _ = find_peaks(anchor_prob, height=anchor_thresh, distance=4 * fps)
        margin = 2 * fps
        anchors_frames = [int(p) for p in peaks if margin <= p <= t_len - margin]

    bounds = [0] + anchors_frames + [t_len]
    all_beats: list[BeatEntry] = []
    seg_regimes: list[str] = []
    seg_meters: list[int] = []
    phrase_offset = 0

    for seg_i in range(len(bounds) - 1):
        s, e = bounds[seg_i], bounds[seg_i + 1]
        if e - s < int(1.0 * fps):
            continue

        seg_t = times[s:e]
        seg_u1 = u1[s:e]
        seg_w = weights[s:e]
        seg_om = omega_obs[s:e]
        seg_el = elasticity[s:e]

        om_init = _weighted_median(seg_om, seg_w)
        om_opt, phi0_abs, coherence, rms_err_ms = _coherent_phasor_fit(
            seg_t, seg_u1, seg_w, om_init, bpm_min=bpm_min, bpm_max=bpm_max
        )
        mean_el = float(np.mean(seg_el))

        use_constant = (
            mode == "constant"
            or (mode == "auto" and mean_el < 0.62 and coherence >= 0.72 and rms_err_ms <= 16.0)
        )

        if use_constant:
            if octave_disambiguate and beat_prob is not None:
                om_opt, phi0_abs = _disambiguate_constant_octave(
                    seg_t, om_opt, phi0_abs, beat_prob, fps=fps, bpm_min=bpm_min, bpm_max=bpm_max
                )
            seg_regimes.append("constant")
            phi_seg = om_opt * seg_t + phi0_abs
            om_seg = np.full_like(seg_t, om_opt)
            b_times, b_oms = _extract_integer_crossings(seg_t, phi_seg, om_seg)
            if transient_snap_env is not None and len(b_times) >= 8:
                snap_dt = _micro_snap_constant_phase(b_times, transient_snap_env, om_opt, max_snap_ms=8.0, fps=fps)
                if abs(snap_dt) > 1e-5:
                    b_times = b_times + snap_dt
                    keep_b = (b_times >= seg_t[0]) & (b_times <= seg_t[-1])
                    b_times = b_times[keep_b]
                    b_oms = b_oms[keep_b]
        else:
            seg_regimes.append("elastic")
            phi_s, om_s = _rts_kalman_pll(
                seg_t,
                seg_u1,
                seg_w,
                seg_om,
                seg_el,
                dt=1.0 / fps,
                bpm_min=bpm_min,
                bpm_max=bpm_max,
            )
            b_times, b_oms = _extract_integer_crossings(seg_t, phi_s, om_s)

        if len(b_times) == 0:
            continue

        # Deduplicate seam beats closer than 200 ms to the previous segment's final beat
        if all_beats:
            min_t = all_beats[-1].time_sec + 0.20
            keep = b_times >= min_t
            b_times = b_times[keep]
            b_oms = b_oms[keep]
            if len(b_times) == 0:
                continue

        b_nums, p16, seg_m = _align_bar_and_phrase(
            b_times,
            z4,
            z16,
            fps=fps,
            allow_splice_flips=(not use_constant),
            meter_prob_full=meter_prob,
            downbeat_prob_full=downbeat_prob,
        )
        seg_meters.append(seg_m)
        if seg_i == 0:
            phrase_offset = p16

        for t_s, om_b, bn in zip(b_times, b_oms, b_nums):
            bpm_x100 = int(round(float(om_b) * 60.0 * 100.0))
            all_beats.append(
                BeatEntry(
                    beat_number=bn,
                    tempo_x100=bpm_x100,
                    time_ms=int(round(float(t_s) * 1000.0)),
                    time_sec=float(t_s),
                )
            )

    if len(seg_regimes) <= 1:
        overall_regime = seg_regimes[0] if seg_regimes else "constant"
    elif all(r == "constant" for r in seg_regimes):
        overall_regime = "piecewise"
    else:
        overall_regime = "elastic"

    med_bpm = (
        float(np.median([b.tempo_x100 / 100.0 for b in all_beats]))
        if all_beats
        else 120.0
    )
    if seg_meters:
        vals, cnts = np.unique(seg_meters, return_counts=True)
        dom_meter = int(vals[int(np.argmax(cnts))])
    else:
        dom_meter = 4

    return DecodedGrid(
        beats=all_beats,
        regime=overall_regime,
        anchors_sec=[f / float(fps) for f in anchors_frames],
        segment_regimes=seg_regimes,
        median_bpm=med_bpm,
        phrase_offset_beats=phrase_offset,
        dominant_meter=dom_meter,
    )


def decode_bce_peaks(
    beat_prob: np.ndarray,
    downbeat_prob: np.ndarray,
    fps: int = FPS,
    beat_thresh: float = 0.40,
    min_ibi_sec: float = 0.22,
) -> DecodedGrid:
    """Standard peak-picking + parabolic sub-frame interpolation for BCE ablation / Beat This!"""
    dist = max(1, int(round(min_ibi_sec * fps)))
    peaks, _ = find_peaks(beat_prob, height=beat_thresh, distance=dist)
    if len(peaks) == 0:
        return DecodedGrid([], "elastic", [], ["elastic"], 120.0, 0)

    beat_times: list[float] = []
    for p in peaks:
        delta = 0.0
        if 0 < p < len(beat_prob) - 1:
            y0, y1, y2 = float(beat_prob[p - 1]), float(beat_prob[p]), float(beat_prob[p + 1])
            denom = y0 - 2.0 * y1 + y2
            if abs(denom) > 1e-8:
                delta = float(np.clip(0.5 * (y0 - y2) / denom, -0.5, 0.5))
        beat_times.append((p + delta) / float(fps))

    bt = np.asarray(beat_times, dtype=np.float64)
    db_scores = np.array(
        [float(np.max(downbeat_prob[max(0, p - 1) : min(len(downbeat_prob), p + 2)])) for p in peaks]
    )
    best_psi = int(np.argmax([float(np.sum(db_scores[psi::4])) for psi in range(4)]))

    ibis = np.diff(bt) if len(bt) >= 2 else np.array([0.5])
    ibis_ext = np.append(ibis, ibis[-1])
    beats: list[BeatEntry] = []
    for i, (t_s, ibi) in enumerate(zip(bt, ibis_ext)):
        bpm_x100 = int(round(float(np.clip(60.0 / max(ibi, 0.2), MIN_BPM, MAX_BPM)) * 100.0))
        bn = ((i - best_psi) % 4) + 1
        beats.append(
            BeatEntry(
                beat_number=bn,
                tempo_x100=bpm_x100,
                time_ms=int(round(float(t_s) * 1000.0)),
                time_sec=float(t_s),
            )
        )
    med_bpm = float(np.median([b.tempo_x100 / 100.0 for b in beats]))
    return DecodedGrid(beats, "elastic", [], ["elastic"], med_bpm, 0)


def fit_dj_grid_from_beats(
    beats_sec: np.ndarray | list[float],
    downbeats_sec: np.ndarray | list[float],
    duration_sec: float,
    bpm_min: float = MIN_BPM,
    bpm_max: float = MAX_BPM,
) -> DecodedGrid:
    """Apply a DJ constant-vs-dynamic grid fitter to raw beat/downbeat timestamps.

    Used to give impulse-based baselines (e.g. Beat This!, BCE Ablation) an apples-to-apples
    constant-BPM grid & global bar-1 alignment comparison against PhaseIt's PLL.
    """
    bt = np.asarray(beats_sec, dtype=np.float64)
    db = np.asarray(downbeats_sec, dtype=np.float64)
    if bt.size < 4:
        return DecodedGrid([], "elastic", [], ["elastic"], 120.0, 0)

    ibis = np.diff(bt)
    valid_ibis = ibis[(ibis >= 60.0 / bpm_max) & (ibis <= 60.0 / bpm_min)]
    if valid_ibis.size == 0:
        valid_ibis = ibis[ibis > 0.1]
    ibi_med = float(np.median(valid_ibis))
    omega_init = 1.0 / max(ibi_med, 0.2)

    t0 = bt[0]
    t_rel = bt - t0
    lo = max(bpm_min / 60.0, omega_init * 0.94)
    hi = min(bpm_max / 60.0, omega_init * 1.06)
    dur = max(float(t_rel[-1] - t_rel[0]), 1.0)
    step = min(0.005, 0.12 / dur)
    n_grid = max(41, min(4001, int(np.ceil((hi - lo) / step)) + 1))
    grid = np.linspace(lo, hi, n_grid)

    best_r = -1.0
    best_om = omega_init
    for i in range(0, len(grid), 128):
        oms = grid[i : i + 128]
        r_vals = np.abs(np.mean(np.exp(-2j * np.pi * oms[:, None] * t_rel[None, :]), axis=1))
        j = int(np.argmax(r_vals))
        if float(r_vals[j]) > best_r:
            best_r = float(r_vals[j])
            best_om = float(oms[j])

    fine_half = max(2.0 * (hi - lo) / max(n_grid - 1, 1), 1e-4)
    res = minimize_scalar(
        lambda om: -float(np.abs(np.mean(np.exp(-2j * np.pi * om * t_rel)))),
        bounds=(max(lo, best_om - fine_half), min(hi, best_om + fine_half)),
        method="bounded",
        options={"xatol": 1e-7},
    )
    om_opt = float(res.x)
    s_opt = complex(np.mean(np.exp(-2j * np.pi * om_opt * t_rel)))
    coherence = float(abs(s_opt))
    phi0_abs = (-float(np.angle(s_opt) / (2.0 * np.pi)) - om_opt * t0) % 1.0

    err_ms = np.abs(_wrap_cycles(om_opt * bt + phi0_abs) / om_opt) * 1000.0
    p90 = float(np.percentile(err_ms, 90))
    inliers = err_ms[err_ms <= p90]
    rms_ms = float(np.sqrt(np.mean(inliers**2))) if inliers.size > 0 else 999.0

    if coherence >= 0.72 and rms_ms <= 16.0:
        k_start = int(np.ceil(phi0_abs - 1e-9))
        k_end = int(np.floor(om_opt * duration_sec + phi0_abs + 1e-9))
        ks = np.arange(k_start, k_end + 1, dtype=np.float64)
        grid_t = (ks - phi0_abs) / om_opt
        grid_t = grid_t[(grid_t >= 0.0) & (grid_t <= duration_sec)]

        best_psi = 0
        if db.size > 0 and grid_t.size > 0:
            scores = []
            for psi in range(4):
                cand = grid_t[psi::4]
                if cand.size == 0:
                    scores.append(0.0)
                    continue
                idx = np.searchsorted(cand, db)
                il = np.clip(idx - 1, 0, cand.size - 1)
                ir = np.clip(idx, 0, cand.size - 1)
                d = np.minimum(np.abs(db - cand[il]), np.abs(db - cand[ir]))
                scores.append(float(np.sum(d <= 0.045)))
            best_psi = int(np.argmax(scores))

        bpm_x100 = int(round(om_opt * 60.0 * 100.0))
        entries = [
            BeatEntry(
                beat_number=((i - best_psi) % 4) + 1,
                tempo_x100=bpm_x100,
                time_ms=int(round(float(t) * 1000.0)),
                time_sec=float(t),
            )
            for i, t in enumerate(grid_t)
        ]
        return DecodedGrid(entries, "constant", [], ["constant"], om_opt * 60.0, 0)

    ibis_ext = np.append(ibis, ibis[-1])
    entries = []
    cur_bn = 1
    for t_s, ibi in zip(bt, ibis_ext):
        is_db = db.size > 0 and float(np.min(np.abs(db - t_s))) <= 0.045
        if is_db:
            cur_bn = 1
        bpm_x100 = int(round(float(np.clip(60.0 / max(ibi, 0.2), bpm_min, bpm_max)) * 100.0))
        entries.append(
            BeatEntry(
                beat_number=cur_bn,
                tempo_x100=bpm_x100,
                time_ms=int(round(float(t_s) * 1000.0)),
                time_sec=float(t_s),
            )
        )
        cur_bn = (cur_bn % 4) + 1
    med_bpm = float(np.median([e.tempo_x100 / 100.0 for e in entries]))
    return DecodedGrid(entries, "elastic", [], ["elastic"], med_bpm, 0)
