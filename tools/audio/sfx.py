"""Sound effects for Loco Hatch.

Palette: a warm, toy-like miniature kitchen. Wood, felt mallets, small bells, ceramic,
soft sizzles. Nothing harsh: errors are "bonks" and "nuh-uhs", never buzzers, because the
player hears them dozens of times per level.

Each entry in SFX maps a file id to (render function, target peak, is_loop). The peak sets
the relative loudness between sounds, so the runtime can play everything at gain 1.
"""

from __future__ import annotations

from typing import Callable

import numpy as np

from synth import (
    SR, Rng, additive, apply_reverb, bandpass, exp_env, fade_edges, glock, highpass, lowpass,
    marimba, midi_hz, n_samples, noise, periodic_filter, reverb_ir, sine, svf_bandpass, sweep,
    t_axis, tambourine,
)


def _mix(dur: float, *parts: tuple[np.ndarray, float]) -> np.ndarray:
    """Place mono parts at offsets (seconds) into a buffer of `dur` seconds."""
    out = np.zeros(n_samples(dur))
    for x, at in parts:
        i = n_samples(at) if at > 0 else 0
        j = min(len(out), i + len(x))
        out[i:j] += x[: j - i]
    return out


def _room(x: np.ndarray, rng: Rng, wet: float = 0.12, size: float = 0.18) -> np.ndarray:
    """A very small room, so dry synth hits sound like objects in a real (tiny) space."""
    ir = reverb_ir(rng, seconds=size * 3, tau=size, predelay=0.004, damp_hz=6000, stereo=False)
    y = apply_reverb(x, ir, wet)
    return fade_edges(y, 0.0005, 0.02)


# --- Taps and handling ------------------------------------------------------

def tap(rng: Rng) -> np.ndarray:
    """Every tap: a tiny, soft wooden "tok". Very short and dull so it never fatigues."""
    dur = 0.05
    x = additive(1250, dur, [(1.0, 1.0, 0.007), (2.45, 0.25, 0.004)])
    x += 0.08 * lowpass(noise(dur, rng), 4000) * exp_env(dur, 0.003)
    return fade_edges(lowpass(x, 3500), 0.0003, 0.008)


def took(rng: Rng) -> np.ndarray:
    """Pick up: a bubbly rising "bwip", like lifting something light."""
    dur = 0.12
    f = sweep(380, 860, dur, curve=2.5)
    x = sine(f, dur) * exp_env(dur, 0.035, 0.003)
    x += 0.2 * sine(f * 2, dur) * exp_env(dur, 0.015, 0.003)
    return _room(x, rng, 0.08)


def placed(rng: Rng) -> np.ndarray:
    """Put down: a falling wooden "tuk" with a little thud, the opposite gesture of `took`."""
    dur = 0.14
    x = sine(sweep(520, 250, dur, curve=3), dur) * exp_env(dur, 0.03, 0.002)
    x += 0.6 * sine(140, dur) * exp_env(dur, 0.025, 0.002)
    x += 0.06 * lowpass(noise(dur, rng), 2500) * exp_env(dur, 0.006)
    return _room(x, rng, 0.08)


def plated(rng: Rng) -> np.ndarray:
    """Food onto a plate: a ceramic "clink" (inharmonic partials) on a soft thud."""
    dur = 0.4
    clink = additive(2350, dur, [(1.0, 1.0, 0.09), (1.65, 0.6, 0.06), (2.4, 0.35, 0.04), (3.07, 0.2, 0.03)])
    thud = sine(180, dur) * exp_env(dur, 0.03, 0.002)
    x = 0.55 * clink + 0.5 * thud + 0.05 * highpass(noise(dur, rng), 3000) * exp_env(dur, 0.004)
    return _room(x, rng, 0.15)


def trashed(rng: Rng) -> np.ndarray:
    """Into the bin: a downward "fwump" of air, then a dull thud and a small lid rattle."""
    dur = 0.45
    air = svf_bandpass(noise(dur, rng), sweep(1800, 250, dur, curve=2), q=1.2) * exp_env(dur, 0.09, 0.01)
    thud = sine(sweep(120, 70, 0.3, 2), 0.3) * exp_env(0.3, 0.05, 0.002)
    lid = additive(620, 0.25, [(1.0, 1.0, 0.05), (2.33, 0.6, 0.04), (3.7, 0.3, 0.03)])
    x = _mix(dur, (0.9 * air, 0.0), (0.9 * thud, 0.07), (0.12 * lid, 0.08))
    return _room(x, rng, 0.12)


def trashed_burnt(rng: Rng) -> np.ndarray:
    """Burnt food into the bin: the same "fwump" but with a dry charcoal crunch on top."""
    base = trashed(rng)
    dur = len(base) / SR
    crackle = np.zeros(n_samples(dur))
    for _ in range(26):
        i = int(rng.uniform(0.04, 0.25) * SR)
        burst = highpass(noise(0.004, rng), 1500) * rng.uniform(0.3, 1.0)
        crackle[i : i + len(burst)] += burst[: len(crackle) - i]
    return base + 0.35 * lowpass(crackle, 7000)


def blocked(rng: Rng) -> np.ndarray:
    """Can't do that: a short muted wooden "bonk". Clearly 'no', but gentle."""
    dur = 0.13
    x = sine(sweep(230, 175, dur, 2), dur) * exp_env(dur, 0.035, 0.002)
    x += 0.25 * sine(540, dur) * exp_env(dur, 0.012, 0.002)
    x += 0.05 * lowpass(noise(dur, rng), 1500) * exp_env(dur, 0.005)
    return _room(lowpass(x, 2000), rng, 0.06)


def rejected(rng: Rng) -> np.ndarray:
    """Wrong dish at the hatch: a soft two-note "nuh-uh" on a felt reed (filtered square)."""
    def reed(m: float, dur: float) -> np.ndarray:
        """One soft square-wave note that bends slightly flat."""
        t = t_axis(dur)
        f = midi_hz(m) * (1 - 0.03 * t / dur)
        sq = np.zeros_like(t)
        for k in (1, 3, 5, 7, 9):
            sq += np.sin(2 * np.pi * k * np.cumsum(f) / SR) / k
        return lowpass(sq, 1100) * exp_env(dur, dur * 0.6, 0.01)
    x = _mix(0.45, (reed(62, 0.14), 0.0), (reed(57, 0.24), 0.15))
    return _room(x, rng, 0.12)


def dash(rng: Rng) -> np.ndarray:
    """Chef dash: a quick airy whoosh that sweeps up and settles."""
    dur = 0.32
    t = t_axis(dur)
    fc = 500 + 2200 * np.sin(np.pi * np.clip(t / (dur * 0.8), 0, 1)) ** 1.5
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    x = svf_bandpass(noise(dur, rng), fc, q=1.6) * env
    return fade_edges(x, 0.002, 0.03)


# --- Grill and fryer --------------------------------------------------------

def sizzle_start(rng: Rng) -> np.ndarray:
    """Patty hits the grill: a bright "PSSHH" that settles down."""
    dur = 0.7
    t = t_axis(dur)
    env = exp_env(dur, 0.12, 0.008) * 0.7 + 0.3 * np.exp(-t / 0.5)
    hiss = bandpass(noise(dur, rng), 2500, 11000) * env
    pops = np.zeros(len(t))
    for _ in range(40):
        i = int(rng.uniform(0, dur * 0.8) * SR)
        b = highpass(noise(0.002, rng), 3000) * rng.uniform(0.3, 1)
        pops[i : i + len(b)] += b[: len(pops) - i]
    x = hiss + 0.6 * pops * env
    return fade_edges(x, 0.001, 0.08)


def _crackle_loop(rng: Rng, dur: float, density: int, lo: float, hi: float) -> np.ndarray:
    """Sparse random pops placed on a circular buffer (wrapping at the end) for seamless loops."""
    n = n_samples(dur)
    out = np.zeros(n)
    for _ in range(density):
        i = int(rng.integers(0, n))
        b = bandpass(noise(0.003, rng), lo, hi) * rng.uniform(0.2, 1.0)
        idx = (i + np.arange(len(b))) % n
        out[idx] += b
    return out


def sizzle_loop(rng: Rng) -> np.ndarray:
    """Background sizzle while a patty cooks. Exactly periodic (FFT-filtered noise + wrapped pops)."""
    dur = 2.0
    hiss = periodic_filter(noise(dur, rng), lambda f: ((f > 2500) & (f < 10000)).astype(float) * (1 - f / 14000))
    hiss /= np.max(np.abs(hiss))
    t = t_axis(dur)
    # Integer number of cycles so the slow "breathing" also wraps cleanly.
    swell = 0.8 + 0.2 * np.sin(2 * np.pi * 2 * t / dur)
    pops = _crackle_loop(rng, dur, 70, 2500, 9000)
    return 0.6 * hiss * swell + 0.5 * pops


def fry_start(rng: Rng) -> np.ndarray:
    """Basket into the fryer: a soft splash then a rush of bubbles."""
    dur = 0.8
    splash = lowpass(noise(dur, rng), 3500) * exp_env(dur, 0.08, 0.005)
    bubbles = _bubbles(rng, dur, 30, start=0.05)
    x = 0.6 * splash + bubbles * np.exp(-t_axis(dur) / 0.5)
    hiss = bandpass(noise(dur, rng), 3000, 9000) * exp_env(dur, 0.3, 0.02)
    return fade_edges(x + 0.25 * hiss, 0.001, 0.08)


def _bubbles(rng: Rng, dur: float, count: int, start: float = 0.0, wrap: bool = False) -> np.ndarray:
    """Oil bubbles: tiny upward-chirping sine blips at random times (optionally wrapped for loops)."""
    n = n_samples(dur)
    out = np.zeros(n)
    for _ in range(count):
        bd = rng.uniform(0.012, 0.03)
        f0 = rng.uniform(350, 900)
        b = sine(sweep(f0, f0 * rng.uniform(1.4, 2.0), bd), bd) * exp_env(bd, bd * 0.4, 0.001)
        b *= rng.uniform(0.2, 0.7)
        i = int(rng.uniform(start, dur) * SR)
        if wrap:
            out[(i + np.arange(len(b))) % n] += b
        else:
            j = min(n, i + len(b))
            out[i:j] += b[: j - i]
    return out


def fry_loop(rng: Rng) -> np.ndarray:
    """Background fryer bubbling, exactly periodic."""
    dur = 2.0
    hiss = periodic_filter(noise(dur, rng), lambda f: ((f > 3000) & (f < 9000)).astype(float))
    hiss /= np.max(np.abs(hiss))
    return 0.25 * hiss + _bubbles(rng, dur, 90, wrap=True)


def cooked(rng: Rng) -> np.ndarray:
    """Golden window: a bright two-note glock "ding-ling" rising a fourth. Reads as 'ready now!'."""
    x = _mix(0.9, (glock(midi_hz(88), 0.8), 0.0), (glock(midi_hz(93), 0.8), 0.075))
    x += _mix(0.9, (0.25 * glock(midi_hz(100), 0.5), 0.075))
    return _room(x, rng, 0.18, 0.25)


def fry_done(rng: Rng) -> np.ndarray:
    """Fries ready: a quick wire-basket rattle, then a ding a step higher than the grill's."""
    dur = 1.0
    rattle = np.zeros(n_samples(0.18))
    for k in range(5):
        i = int(k * 0.03 * SR)
        r = additive(rng.uniform(2800, 3600), 0.05, [(1, 1, 0.01), (1.7, 0.5, 0.008)])
        rattle[i : i + len(r)] += r[: len(rattle) - i] * (0.6 + 0.4 * (k % 2))
    x = _mix(dur, (0.25 * rattle, 0.0), (glock(midi_hz(91), 0.8), 0.16), (0.25 * glock(midi_hz(98), 0.5), 0.16))
    return _room(x, rng, 0.18, 0.25)


def burnt(rng: Rng) -> np.ndarray:
    """Burnt: a smoky "fsssh-poof" with a sad falling tone underneath. Disappointed, not alarming."""
    dur = 0.9
    puff = svf_bandpass(noise(dur, rng), sweep(1400, 350, dur, 2), q=0.9) * exp_env(dur, 0.25, 0.03)
    t = t_axis(dur)
    f = sweep(330, 165, dur, 1.5)
    tri = np.zeros_like(t)
    for k in (1, 3, 5):
        tri += ((-1) ** ((k - 1) // 2)) * np.sin(2 * np.pi * k * np.cumsum(f) / SR) / (k * k)
    tone = lowpass(tri, 900) * exp_env(dur, 0.3, 0.04)
    return _room(0.7 * puff + 0.55 * tone, rng, 0.15, 0.25)


# --- Cutting board ----------------------------------------------------------

def _chop(rng: Rng, vel: float = 1.0) -> np.ndarray:
    """One knife chop: a crisp blade transient on a woody board thunk."""
    dur = 0.1
    blade = bandpass(noise(dur, rng), 3000, 8000) * exp_env(dur, 0.005, 0.0005)
    board = additive(rng.uniform(280, 320), dur, [(1, 1, 0.025), (3.1, 0.35, 0.012)])
    crunch = bandpass(noise(dur, rng), 800, 3000) * exp_env(dur, 0.015, 0.001)
    return vel * (0.5 * blade + 0.8 * board + 0.25 * crunch)


def chop_start(rng: Rng) -> np.ndarray:
    """Chopping begins: three quick chops (tok-tok-tok)."""
    x = _mix(0.5, (_chop(rng, 0.8), 0.0), (_chop(rng, 0.7), 0.13), (_chop(rng, 0.9), 0.26))
    return _room(x, rng, 0.1)


def chopped(rng: Rng) -> np.ndarray:
    """Chopping done: a last firm chop, then a bright "shing" sparkle of a job well done."""
    dur = 0.7
    shing = highpass(noise(0.35, rng), 6000) * exp_env(0.35, 0.08, 0.02)
    x = _mix(dur, (_chop(rng, 1.0), 0.0), (0.25 * shing, 0.06), (glock(midi_hz(86), 0.5, 0.6), 0.06), (glock(midi_hz(91), 0.5, 0.7), 0.12))
    return _room(x, rng, 0.15, 0.25)


# --- Hatch and customers ----------------------------------------------------

def ticket_new(rng: Rng) -> np.ndarray:
    """New order: a small service desk bell. Sharp strike, long shimmering ring with gentle beating."""
    dur = 1.1
    f = 2093.0  # roughly C7; small desk bells sit up here
    x = np.zeros(n_samples(dur))
    for ratio, amp, tau in [(1.0, 1.0, 0.45), (1.003, 0.6, 0.45), (2.32, 0.35, 0.18), (4.25, 0.15, 0.07), (6.63, 0.07, 0.03)]:
        x += amp * sine(f * ratio, dur) * exp_env(dur, tau, 0.0008)
    x += 0.2 * highpass(noise(dur, rng), 4000) * exp_env(dur, 0.003)
    return _room(x, rng, 0.12, 0.3)


def ticket_expired(rng: Rng) -> np.ndarray:
    """Customer walks out: a soft, sad "wah-waaah" on a muted horn, with a sigh of vibrato."""
    def horn(m: float, dur: float, vib: float) -> np.ndarray:
        """One muted-horn note; the filter opens and closes like a plunger mute."""
        t = t_axis(dur)
        f = midi_hz(m) * (1 + vib * np.sin(2 * np.pi * 5 * t) * np.clip((t - 0.15) / 0.2, 0, 1))
        f *= 1 - 0.02 * t / dur
        saw = np.zeros_like(t)
        for k in range(1, 12):
            saw += np.sin(2 * np.pi * k * np.cumsum(f) / SR) / k
        wah = 0.5 - 0.5 * np.cos(2 * np.pi * np.clip(t / dur, 0, 1))
        return lowpass(saw * wah, 1300)
    x = _mix(1.0, (horn(59, 0.3, 0.0), 0.0), (horn(58, 0.65, 0.012), 0.3))
    return _room(x, rng, 0.15, 0.25)


def _served(rng: Rng, notes: list[int], sparkle: bool) -> np.ndarray:
    """Served chime: a quick rising marimba+glock arpeggio. More notes and higher at bigger combos."""
    step = 0.06
    dur = 0.9 + step * len(notes)
    parts = []
    for i, m in enumerate(notes):
        parts.append((marimba(midi_hz(m - 12), 0.6, 0.7, rng), i * step))
        parts.append((0.55 * glock(midi_hz(m), 0.8), i * step))
    if sparkle:
        sh = highpass(noise(0.6, rng), 7000) * exp_env(0.6, 0.15, 0.05)
        parts.append((0.15 * sh, step * (len(notes) - 1)))
        parts.append((0.4 * glock(midi_hz(notes[-1] + 12), 0.6), step * len(notes)))
    return _room(_mix(dur, *parts), rng, 0.2, 0.3)


def served_x1(rng: Rng) -> np.ndarray:
    """Served at x1: two notes, G5 -> D6."""
    return _served(rng, [79, 86], False)


def served_x2(rng: Rng) -> np.ndarray:
    """Served at x2: three notes, a step higher."""
    return _served(rng, [81, 86, 88], False)


def served_x3(rng: Rng) -> np.ndarray:
    """Served at x3: four notes, with a top sparkle."""
    return _served(rng, [83, 86, 88, 91], True)


def served_x4(rng: Rng) -> np.ndarray:
    """Served at x4 (max combo): five notes up to D7, sparkle and octave cap."""
    return _served(rng, [86, 88, 91, 93, 98], True)


def coin(rng: Rng) -> np.ndarray:
    """Tip: three tiny metallic coin pings tumbling into the jar."""
    x = np.zeros(n_samples(0.45))
    for k, (f, at) in enumerate([(3400, 0.0), (3950, 0.045), (3650, 0.1)]):
        c = additive(f, 0.3, [(1, 1, 0.06), (1.48, 0.5, 0.04), (2.12, 0.3, 0.02)])
        i = int(at * SR)
        x[i : i + len(c)] += c[: len(x) - i] * (1.0 - 0.2 * k)
    return _room(x, rng, 0.12)


def perfect(rng: Rng) -> np.ndarray:
    """Perfect timing bonus: a fast pentatonic glock run upward with shimmer."""
    notes = [86, 88, 91, 93, 95, 98]
    parts = [(glock(midi_hz(m), 0.5, 0.45 + 0.08 * i), i * 0.03) for i, m in enumerate(notes)]
    parts.append((0.12 * highpass(noise(0.5, rng), 8000) * exp_env(0.5, 0.15, 0.08), 0.0))
    return _room(_mix(0.8, *parts), rng, 0.2, 0.3)


# --- Level flow -------------------------------------------------------------

def rush(rng: Rng) -> np.ndarray:
    """Rush hour starts: a cheerful two-note toy whistle and a tambourine shake."""
    def whistle(m: float, dur: float) -> np.ndarray:
        """Slide whistle-ish sine with a pitch scoop and fast vibrato."""
        t = t_axis(dur)
        f = midi_hz(m) * (0.94 + 0.06 * np.clip(t / 0.04, 0, 1)) * (1 + 0.015 * np.sin(2 * np.pi * 9 * t))
        x = sine(f, dur) + 0.1 * sine(f * 2, dur)
        x += 0.04 * highpass(noise(dur, rng), 5000)  # breath
        return x * exp_env(dur, dur, 0.01) * np.clip((dur - t) / 0.03, 0, 1)
    x = _mix(1.0, (whistle(84, 0.12), 0.0), (whistle(91, 0.3), 0.14), (0.5 * tambourine(rng), 0.0), (0.4 * tambourine(rng), 0.14))
    return _room(x, rng, 0.15, 0.25)


def count_tick(rng: Rng) -> np.ndarray:
    """Countdown 3-2-1: a woodblock with a soft bell on top."""
    x = additive(900, 0.3, [(1, 1, 0.03), (2.8, 0.3, 0.01)]) + 0.35 * glock(midi_hz(81), 0.3)
    return _room(x, rng, 0.12)


def count_go(rng: Rng) -> np.ndarray:
    """Countdown GO: a bright bell chord (G major) with a tambourine."""
    parts = [(glock(midi_hz(m), 0.8, 0.6), 0.0) for m in (79, 83, 86, 91)]
    parts.append((0.4 * tambourine(rng), 0.0))
    return _room(_mix(0.9, *parts), rng, 0.15, 0.3)


# id -> (render, target peak (linear), seamless loop?)
SFX: dict[str, tuple[Callable[[Rng], np.ndarray], float, bool]] = {
    "tap": (tap, 0.30, False),
    "took": (took, 0.55, False),
    "placed": (placed, 0.6, False),
    "plated": (plated, 0.62, False),
    "trashed": (trashed, 0.65, False),
    "trashed_burnt": (trashed_burnt, 0.65, False),
    "blocked": (blocked, 0.5, False),
    "rejected": (rejected, 0.4, False),
    "dash": (dash, 0.5, False),
    "sizzle_start": (sizzle_start, 0.45, False),
    "sizzle_loop": (sizzle_loop, 0.4, True),
    "fry_start": (fry_start, 0.5, False),
    "fry_loop": (fry_loop, 0.4, True),
    "cooked": (cooked, 0.7, False),
    "fry_done": (fry_done, 0.7, False),
    "burnt": (burnt, 0.65, False),
    "chop_start": (chop_start, 0.6, False),
    "chopped": (chopped, 0.65, False),
    "ticket_new": (ticket_new, 0.5, False),
    "ticket_expired": (ticket_expired, 0.55, False),
    # Peaks tuned so loudness (RMS) also climbs x1 -> x4, not just pitch.
    "served_x1": (served_x1, 0.55, False),
    "served_x2": (served_x2, 0.78, False),
    "served_x3": (served_x3, 0.82, False),
    "served_x4": (served_x4, 0.86, False),
    "coin": (coin, 0.45, False),
    "perfect": (perfect, 0.55, False),
    "rush": (rush, 0.7, False),
    "count_tick": (count_tick, 0.55, False),
    "count_go": (count_go, 0.7, False),
}
