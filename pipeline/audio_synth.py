"""Procedural, copyright-free SFX bank and background-music loops (numpy only).

Everything here is synthesised from scratch, so it is safe to use on any platform.
Drop real royalty-free files into assets/sfx/<name>.wav or assets/music/<mood>/ to override.
"""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 44100
rng = np.random.default_rng(1337)


def _write(path: Path, x: np.ndarray, stereo: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    x = np.asarray(x, dtype=np.float64)
    peak = np.max(np.abs(x)) or 1.0
    x = x / peak * 0.89
    if stereo and x.ndim == 1:
        x = np.stack([x, x], axis=1)
    data = (x * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2 if data.ndim == 2 else 1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def _t(d: float) -> np.ndarray:
    return np.arange(int(SR * d)) / SR


def _lp(x: np.ndarray, cutoff) -> np.ndarray:
    """One-pole low-pass. cutoff may be scalar or per-sample array (Hz)."""
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape)
    a = 1 - np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def _env(n: int, attack: float, release: float) -> np.ndarray:
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / max(release, 1e-4))
    return e


def _sweep(f0, f1, d, shape=2.0):
    t = _t(d)
    f = f0 + (f1 - f0) * (t / d) ** shape
    return np.sin(2 * np.pi * np.cumsum(f) / SR), t


# ------------------------------------------------------------------ SFX
def sfx_whoosh(d=0.5):
    n = int(SR * d)
    t = _t(d)
    noise = rng.standard_normal(n)
    cutoff = 300 + 5000 * np.sin(np.pi * t / d) ** 2
    hp = noise - _lp(noise, 200)
    x = _lp(hp, cutoff)
    return x * np.sin(np.pi * t / d) ** 1.5


def sfx_pop(d=0.12):
    s, t = _sweep(1100, 260, d, 0.5)
    click = rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.4
    return (s + click) * np.exp(-t * 30)


def sfx_boom(d=1.6):
    s, t = _sweep(95, 38, d, 0.35)
    body = np.tanh(3 * s * np.exp(-t * 2.2))
    sub = np.sin(2 * np.pi * 42 * t) * np.exp(-t * 1.6) * 0.6
    hit = _lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 25) * 2
    return body + sub + hit


def sfx_ding(d=1.4):
    t = _t(d)
    f = 1318.5
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * (2.5 + m)) for m, a in [(1, 1), (2.76, 0.4), (5.4, 0.2), (0.5, 0.25)])
    return x * np.minimum(1, t * 400)


def sfx_riser(d=1.6):
    s, t = _sweep(180, 1800, d, 2.2)
    s2, _ = _sweep(183, 1830, d, 2.2)
    noise = rng.standard_normal(len(t))
    nz = _lp(noise - _lp(noise, 400), 400 + 7000 * (t / d) ** 2)
    return ((s + s2) * 0.4 + nz * 0.8) * (t / d) ** 2.2


def sfx_glitch(d=0.35):
    n = int(SR * d)
    x = np.zeros(n)
    i = 0
    while i < n:
        seg = int(SR * rng.uniform(0.01, 0.05))
        kind = rng.integers(0, 3)
        tt = np.arange(min(seg, n - i)) / SR
        if kind == 0:
            x[i : i + len(tt)] = np.sign(np.sin(2 * np.pi * rng.uniform(80, 1200) * tt))
        elif kind == 1:
            x[i : i + len(tt)] = np.round(rng.standard_normal(len(tt)) * 3) / 3
        i += seg
    return x * 0.8


def sfx_click(d=0.04):
    t = _t(d)
    return rng.standard_normal(len(t)) * np.exp(-t * 300)


def sfx_bass_drop(d=1.2):
    s, t = _sweep(160, 30, d, 0.6)
    return np.tanh(4 * s) * np.exp(-t * 2.5)


def sfx_cash(d=0.9):
    t = _t(d)
    x = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 6) for f in (2093, 2637, 3136)) * (t > 0.05)
    x += rng.standard_normal(len(t)) * np.exp(-t * 60) * 0.5
    return x


def sfx_heartbeat(d=1.0):
    t = _t(d)
    beat = lambda t0: np.sin(2 * np.pi * 55 * (t - t0)) * np.exp(-np.clip(t - t0, 0, None) * 18) * (t >= t0)
    return beat(0.0) + 0.7 * beat(0.28)


SFX = {
    "whoosh": sfx_whoosh,
    "pop": sfx_pop,
    "boom": sfx_boom,
    "ding": sfx_ding,
    "riser": sfx_riser,
    "glitch": sfx_glitch,
    "click": sfx_click,
    "bass_drop": sfx_bass_drop,
    "cash": sfx_cash,
    "heartbeat": sfx_heartbeat,
}
RISER_LEN = 1.6


# ------------------------------------------------------------------ MUSIC
def _note(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def _kick(n):
    t = np.arange(n) / SR
    f = 50 + 120 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)


def _hat(n, dec=60):
    t = np.arange(n) / SR
    z = rng.standard_normal(n)
    return (z - _lp(z, 7000)) * np.exp(-t * dec)


def _snare(n):
    t = np.arange(n) / SR
    z = rng.standard_normal(n)
    return (_lp(z, 5000) * 0.8 + np.sin(2 * np.pi * 190 * t) * 0.5) * np.exp(-t * 18)


def _pluck(f, n, dec=6.0, bright=3):
    t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * h * t) / h ** 1.2 for h in range(1, bright + 1))
    return x * np.exp(-t * dec) * np.minimum(1, t * 300)


def _pad(freqs, n):
    t = np.arange(n) / SR
    x = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            ph = 2 * np.pi * f * (1 + det / 100) * t
            x += 2 * (ph / (2 * np.pi) % 1) - 1  # saw
    x = _lp(x / (len(freqs) * 3), 1400)
    a = np.minimum(1, t / 0.3) * np.minimum(1, (n / SR - t) / 0.3)
    return x * a


def _place(buf, sig, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sig))
    if i < len(buf):
        buf[i:j] += sig[: j - i]


def music(mood: str, bars: int = 16) -> np.ndarray:
    cfg = {
        "hype": dict(bpm=140, prog=[57, 53, 48, 55], scale="minor"),
        "quirky": dict(bpm=150, prog=[60, 65, 67, 60], scale="major"),
        "chill": dict(bpm=82, prog=[62, 57, 59, 55], scale="major"),
        "epic": dict(bpm=92, prog=[50, 46, 53, 48], scale="minor"),
        "spooky": dict(bpm=70, prog=[45, 46, 45, 51], scale="minor"),
        "motivational": dict(bpm=110, prog=[48, 55, 57, 53], scale="major"),
    }.get(mood) or dict(bpm=128, prog=[57, 53, 48, 55], scale="minor")
    beat = 60 / cfg["bpm"]
    bar = beat * 4
    total = bar * bars
    L = np.zeros(int(total * SR) + SR)
    drums = np.zeros_like(L)
    chords = np.zeros_like(L)
    lead = np.zeros_like(L)
    third = 3 if cfg["scale"] == "minor" else 4
    pent = [0, 3, 5, 7, 10] if cfg["scale"] == "minor" else [0, 2, 4, 7, 9]
    for b in range(bars):
        root = cfg["prog"][b % len(cfg["prog"])]
        t0 = b * bar
        chord = [_note(root), _note(root + third), _note(root + 7), _note(root + 12)]
        if mood in ("spooky", "epic", "chill", "motivational"):
            _place(chords, _pad(chord if mood != "spooky" else [_note(root), _note(root + 6), _note(root + 13)], int(bar * SR)), t0)
        for s in range(16):
            ts = t0 + s * beat / 4
            if mood == "spooky":
                if s in (0, 3) and b % 2 == 0:
                    _place(drums, _kick(int(0.4 * SR)) * 0.8, ts)
                if s == 8 and rng.random() < 0.5:
                    _place(lead, _pluck(_note(root + 24 + int(rng.choice(pent))), int(2.5 * SR), dec=1.2, bright=2) * 0.35, ts)
                continue
            if mood == "chill":
                if s in (0, 10):
                    _place(drums, _kick(int(0.4 * SR)) * 0.7, ts)
                if s in (4, 12):
                    _place(drums, _snare(int(0.3 * SR)) * 0.35, ts)
                if s % 2 == 0:
                    _place(drums, _hat(int(0.1 * SR)) * 0.12, ts)
                continue
            # energetic moods
            if s % 4 == 0:
                _place(drums, _kick(int(0.45 * SR)), ts)
            if s in (4, 12):
                _place(drums, _snare(int(0.3 * SR)) * 0.55, ts)
            if s % 2 == 1 or (mood == "hype" and s % 4 == 3):
                _place(drums, _hat(int(0.08 * SR)) * 0.22, ts)
            if s % 2 == 0:
                f = _note(root - 12 if s % 8 else root - 12)
                _place(chords, _pluck(f, int(beat / 2 * SR), dec=9, bright=4) * 0.6, ts)
            if mood in ("quirky", "hype", "motivational") and (s % 3 == 0 or s == 14):
                deg = pent[(s + b) % len(pent)]
                _place(lead, _pluck(_note(root + 12 + deg), int(beat * SR), dec=10 if mood == "quirky" else 6, bright=3) * 0.32, ts)
    L = drums * 0.9 + chords * 0.55 + lead
    L = L[: int(total * SR)]
    # simple stereo widening via delayed copy
    d = int(0.012 * SR)
    R = np.concatenate([np.zeros(d), L[:-d]])
    return np.stack([L, R * 0.95 + L * 0.05], axis=1)


MOODS = ["hype", "quirky", "chill", "epic", "spooky", "motivational"]


def build_bank(assets: Path, force: bool = False) -> None:
    sfx_dir = assets / "sfx"
    for name, fn in SFX.items():
        p = sfx_dir / f"{name}.wav"
        if force or not p.exists():
            _write(p, fn())
    gen = assets / "music" / "_generated"
    for mood in MOODS:
        p = gen / f"{mood}.wav"
        if force or not p.exists():
            _write(p, music(mood), stereo=True)


if __name__ == "__main__":
    import sys

    root = Path(__file__).resolve().parent.parent / "assets"
    build_bank(root, force="--force" in sys.argv)
    print("bank ok:", root)
