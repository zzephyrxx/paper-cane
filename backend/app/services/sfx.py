"""Deterministic procedural subtle UI motion SFX renderer (inspired by adu-motion-video).

Zero external copyrighted audio files. Fixed RNG seed ensures 100% reproducible WAV output
for 1080p MP4 export, matching the frontend WebAudio SFX engine.
"""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 44100


def _soft_pop(rng: np.random.Generator, freq_start: float = 280.0, freq_end: float = 520.0, dur: float = 0.09) -> np.ndarray:
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = np.linspace(freq_start, freq_end, n)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.exp(-t * 36.0) * np.minimum(1.0, t / 0.006)
    sig = np.sin(phase) * env * 0.22
    return np.stack([sig, sig], axis=1)


def _soft_whoosh(rng: np.random.Generator, dur: float = 0.24) -> np.ndarray:
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.normal(0, 1, n)
    # Simple moving-average low-pass for smooth airy sweep
    kernel = np.ones(28) / 28.0
    smooth = np.convolve(noise, kernel, mode="same")
    env = np.sin(np.pi * t / dur) ** 1.6
    sig = smooth * env * 0.18
    return np.stack([sig, sig * 0.96], axis=1)


def _soft_chime(rng: np.random.Generator, dur: float = 0.38) -> np.ndarray:
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    env = np.exp(-t * 10.5) * np.minimum(1.0, t / 0.008)
    s = (0.65 * np.sin(2 * np.pi * 523.25 * t) + 0.35 * np.sin(2 * np.pi * 783.99 * t)) * env * 0.16
    return np.stack([s, s], axis=1)


def _soft_slash(rng: np.random.Generator, dur: float = 0.16) -> np.ndarray:
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = np.linspace(920.0, 240.0, n)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.exp(-t * 20.0) * np.minimum(1.0, t / 0.004)
    sig = (0.5 * np.sin(phase) + 0.35 * rng.normal(0, 0.25, n)) * env * 0.16
    return np.stack([sig, sig], axis=1)


def render_sfx_wav(
    events: list[dict],
    total_sec: float,
    out_path: Path,
) -> Path | None:
    if not events or total_sec <= 0:
        return None
    rng = np.random.default_rng(11)
    n_total = int(round((total_sec + 0.5) * SR))
    buf = np.zeros((n_total, 2), dtype=np.float64)

    for ev in events:
        t0 = max(0.0, float(ev.get("t", 0.0)))
        kind = str(ev.get("kind", "pop"))
        gain = float(ev.get("gain", 0.55))
        if kind == "whoosh":
            clip = _soft_whoosh(rng)
        elif kind == "chime":
            clip = _soft_chime(rng)
        elif kind == "slash":
            clip = _soft_slash(rng)
        else:
            clip = _soft_pop(rng)

        idx = int(round(t0 * SR))
        end = min(n_total, idx + len(clip))
        if end > idx:
            buf[idx:end] += clip[: end - idx] * gain

    peak = float(np.max(np.abs(buf)))
    if peak > 0.85:
        buf = buf * (0.85 / peak)

    pcm = np.clip(buf * 32767.0, -32767, 32767).astype(np.int16)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    return out_path
