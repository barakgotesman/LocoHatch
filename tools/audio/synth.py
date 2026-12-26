"""DSP building blocks for the Loco Hatch sound generator.

Everything here is synthesized from scratch with numpy/scipy: oscillators, envelopes,
filters, a few toy-like instruments (marimba, glockenspiel, ukulele pluck, felt keys,
round bass, soft drums) and a tiny convolution reverb.

Conventions
- Sample rate is SR (44.1 kHz). Signals are float64 numpy arrays in roughly [-1, 1].
- Mono signals are 1-D; stereo signals are shape (n, 2).
- Every function that needs randomness takes an explicit numpy Generator so the whole
  render is deterministic: the same script always produces the same files.
"""

from __future__ import annotations

import numpy as np
from scipy import signal

SR = 44100
Rng = np.random.Generator


# ---------------------------------------------------------------------------
# Basics
# ---------------------------------------------------------------------------

def n_samples(dur: float) -> int:
    """Number of samples for a duration in seconds."""
    return max(1, int(round(dur * SR)))


def t_axis(dur: float) -> np.ndarray:
    """Time axis in seconds for a duration."""
    return np.arange(n_samples(dur)) / SR


def midi_hz(m: float) -> float:
    """MIDI note number to frequency in Hz (A4 = 69 = 440 Hz)."""
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def exp_env(dur: float, tau: float, attack: float = 0.002) -> np.ndarray:
    """Percussive envelope: a short linear attack, then an exponential decay with time constant tau.

    The attack ramp avoids the click a hard 0 -> 1 jump would make.
    """
    t = t_axis(dur)
    env = np.exp(-np.maximum(t - attack, 0.0) / tau)
    if attack > 0:
        env *= np.clip(t / attack, 0.0, 1.0)
    return env


def fade_edges(x: np.ndarray, fade_in: float = 0.001, fade_out: float = 0.01) -> np.ndarray:
    """Short linear fades at both ends so a one-shot never starts or stops on a non-zero sample."""
    y = x.copy()
    fi = min(len(y), n_samples(fade_in))
    fo = min(len(y), n_samples(fade_out))
    ramp_shape = (len(y),) + (1,) * (y.ndim - 1)
    if fi > 1:
        y[:fi] *= np.linspace(0.0, 1.0, fi).reshape((fi,) + ramp_shape[1:])
    if fo > 1:
        y[-fo:] *= np.linspace(1.0, 0.0, fo).reshape((fo,) + ramp_shape[1:])
    return y


def sine(freq: float | np.ndarray, dur: float, phase: float = 0.0) -> np.ndarray:
    """Sine oscillator. freq may be a constant or a per-sample array (for sweeps and vibrato)."""
    n = n_samples(dur)
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,))
    ph = 2 * np.pi * np.cumsum(f) / SR + phase
    return np.sin(ph)


def sweep(f0: float, f1: float, dur: float, curve: float = 1.0) -> np.ndarray:
    """Per-sample frequency array gliding exponentially from f0 to f1.

    curve > 1 makes the glide happen early (snappy), < 1 late.
    """
    u = np.linspace(0.0, 1.0, n_samples(dur)) ** (1.0 / curve)
    return f0 * (f1 / f0) ** u


def additive(freq: float | np.ndarray, dur: float, partials: list[tuple[float, float, float]]) -> np.ndarray:
    """Sum of partials (ratio, amplitude, decay tau) on top of a (possibly moving) base frequency."""
    out = np.zeros(n_samples(dur))
    for ratio, amp, tau in partials:
        f = np.asarray(freq, dtype=float) * ratio
        if np.max(f) >= SR / 2 - 200:
            continue  # skip partials that would alias above Nyquist
        out += amp * sine(f, dur) * exp_env(dur, tau)
    return out


def noise(dur: float, rng: Rng) -> np.ndarray:
    """White noise."""
    return rng.uniform(-1.0, 1.0, n_samples(dur))


# ---------------------------------------------------------------------------
# Filters
# ---------------------------------------------------------------------------

def _sos(kind: str, fc: float | tuple[float, float], order: int) -> np.ndarray:
    """Butterworth second-order sections, with cutoffs clamped below Nyquist."""
    nyq = SR / 2
    if isinstance(fc, tuple):
        wn: float | list[float] = [min(fc[0], nyq * 0.95) / nyq, min(fc[1], nyq * 0.95) / nyq]
    else:
        wn = min(fc, nyq * 0.95) / nyq
    return signal.butter(order, wn, btype=kind, output="sos")


def lowpass(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    """Butterworth low-pass along the time axis."""
    return signal.sosfilt(_sos("lowpass", fc, order), x, axis=0)


def highpass(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    """Butterworth high-pass along the time axis."""
    return signal.sosfilt(_sos("highpass", fc, order), x, axis=0)


def bandpass(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    """Butterworth band-pass along the time axis."""
    return signal.sosfilt(_sos("bandpass", (lo, hi), order), x, axis=0)


def svf_bandpass(x: np.ndarray, fc: np.ndarray, q: float = 2.0) -> np.ndarray:
    """State-variable band-pass with a per-sample cutoff, for sweeping whooshes.

    A plain Python loop: only used on short one-shots, so speed does not matter.
    """
    y = np.zeros_like(x)
    low = band = 0.0
    damp = 1.0 / q
    for i in range(len(x)):
        f = 2.0 * np.sin(np.pi * min(fc[i], SR / 6) / SR)
        high = x[i] - low - damp * band
        band += f * high
        low += f * band
        y[i] = band
    return y


def periodic_filter(x: np.ndarray, response) -> np.ndarray:
    """Filter a signal in the frequency domain, treating it as one period of a loop.

    Because the FFT is circular, the result wraps around perfectly, which is exactly what a
    seamless ambience loop (grill sizzle, fryer bubbles) needs.
    response(freqs_hz) -> gain array.
    """
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1.0 / SR)
    return np.fft.irfft(spec * response(freqs), n=len(x))


# ---------------------------------------------------------------------------
# Stereo helpers and the mixing timeline
# ---------------------------------------------------------------------------

def pan(x: np.ndarray, p: float) -> np.ndarray:
    """Equal-power pan of a mono signal; p in [-1 (left), 1 (right)]."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


class Timeline:
    """A stereo mixing buffer that notes are dropped onto at times in seconds.

    For loops, the buffer is longer than the loop so reverb and note tails can ring past the
    end; fold() then wraps that spill back onto the start, which makes the loop truly periodic
    (no click, and the tail of the last bar is heard under the first bar on repeat).
    """

    def __init__(self, length: float, tail: float = 3.0):
        self.length = length
        self.buf = np.zeros((n_samples(length + tail), 2))

    def add(self, x: np.ndarray, at: float, gain: float = 1.0, p: float = 0.0) -> None:
        """Mix a mono (panned with p) or stereo signal in at time `at`."""
        st = x if x.ndim == 2 else pan(x, p)
        i = n_samples(at) if at > 0 else 0
        j = min(len(self.buf), i + len(st))
        if j > i:
            self.buf[i:j] += gain * st[: j - i]

    def fold(self) -> np.ndarray:
        """Wrap everything past the loop length back onto the start and return one period."""
        n = n_samples(self.length)
        out = self.buf[:n].copy()
        spill = self.buf[n:]
        k = 0
        while k < len(spill):
            chunk = spill[k : k + n]
            out[: len(chunk)] += chunk
            k += n
        return out

    def oneshot(self) -> np.ndarray:
        """Return the whole buffer (loop length plus tail) for non-looping cues, trimmed of silence."""
        mag = np.max(np.abs(self.buf), axis=1)
        idx = np.nonzero(mag > 1e-4)[0]
        end = int(idx[-1]) + 1 if len(idx) else len(self.buf)
        return fade_edges(self.buf[:end], 0.0005, 0.05)


# ---------------------------------------------------------------------------
# Reverb
# ---------------------------------------------------------------------------

def reverb_ir(rng: Rng, seconds: float = 1.4, tau: float = 0.35, predelay: float = 0.012,
              damp_hz: float = 5000.0, stereo: bool = True) -> np.ndarray:
    """A synthetic room impulse response: decaying filtered noise, decorrelated per channel.

    Good enough for a warm "small room / miniature diorama" glue; not trying to be a real hall.
    """
    chans = 2 if stereo else 1
    t = t_axis(seconds)
    irs = []
    for _ in range(chans):
        n = rng.normal(0, 1, len(t)) * np.exp(-t / tau)
        # Darken the tail over time: high frequencies die first in real rooms.
        bright = lowpass(n, damp_hz)
        dark = lowpass(n, damp_hz / 4)
        mix = np.exp(-t / (tau * 0.5))
        n = bright * mix + dark * (1 - mix)
        n = np.concatenate([np.zeros(n_samples(predelay)), n])
        irs.append(n / np.sqrt(np.sum(n**2)))
    return np.stack(irs, axis=1) if stereo else irs[0]


def apply_reverb(x: np.ndarray, ir: np.ndarray, wet: float) -> np.ndarray:
    """Convolve with an impulse response and blend. Output is longer than the input by the IR length."""
    if x.ndim == 1:
        w = signal.fftconvolve(x, ir if ir.ndim == 1 else ir[:, 0])
        dry = np.pad(x, (0, len(w) - len(x)))
        return dry + wet * w
    out = []
    for c in range(2):
        w = signal.fftconvolve(x[:, c], ir[:, c])
        dry = np.pad(x[:, c], (0, len(w) - len(x)))
        out.append(dry + wet * w)
    return np.stack(out, axis=1)


# ---------------------------------------------------------------------------
# Instruments (all mono; place them with Timeline.add)
# ---------------------------------------------------------------------------

def marimba(freq: float, dur: float = 0.6, vel: float = 1.0, rng: Rng | None = None) -> np.ndarray:
    """Wooden bar: strong fundamental, the marimba's tuned 4th partial (~3.9x), and a felt mallet tick."""
    tau = 0.18 + 60.0 / (freq + 200)  # low notes ring longer
    x = additive(freq, dur, [(1.0, 1.0, tau), (3.93, 0.32, tau * 0.25), (9.2, 0.06, 0.012)])
    if rng is not None:
        click = lowpass(noise(0.01, rng), 3000) * exp_env(0.01, 0.002)
        x[: len(click)] += 0.15 * click
    return fade_edges(x * vel, 0.0008, 0.02)


def glock(freq: float, dur: float = 0.9, vel: float = 1.0) -> np.ndarray:
    """Glockenspiel / toy bell: bright, slightly inharmonic metal bar partials."""
    x = additive(freq, dur, [(1.0, 1.0, 0.45), (2.76, 0.35, 0.12), (5.40, 0.18, 0.05), (8.93, 0.08, 0.02)])
    return fade_edges(x * vel, 0.0005, 0.03)


def kalimba(freq: float, dur: float = 1.0, vel: float = 1.0) -> np.ndarray:
    """Thumb piano: sine core, a soft metallic overtone and a tiny "tine buzz" at the attack."""
    x = additive(freq, dur, [(1.0, 1.0, 0.55), (5.95, 0.22, 0.04), (2.0, 0.08, 0.2)])
    return fade_edges(x * vel, 0.001, 0.03)


def pluck(freq: float, dur: float, rng: Rng, bright: float = 0.6, decay: float = 0.995) -> np.ndarray:
    """Karplus-Strong string pluck (ukulele-ish).

    Vectorized in blocks of one delay-line length: each block only depends on the previous
    one, so numpy can compute a whole period at a time instead of looping per sample.
    """
    n = n_samples(dur)
    period = max(2, int(round(SR / freq)))
    y = np.zeros(n + period + 1)
    burst = rng.uniform(-1, 1, period)
    burst = lowpass(burst, 1500 + 7000 * bright)  # softer pick = darker excitation
    y[1 : period + 1] = burst
    pos = period + 1
    while pos < len(y):
        end = min(pos + period, len(y))
        a = y[pos - period : end - period]
        b = y[pos - period - 1 : end - period - 1]
        y[pos:end] = decay * 0.5 * (a + b)
        pos = end
    out = y[1 : n + 1]
    return fade_edges(out / (np.max(np.abs(out)) + 1e-9), 0.0005, 0.03)


def felt_keys(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Soft electric-piano-ish tone from simple FM: the bell-like bite fades into a round sine."""
    t = t_axis(dur)
    index = 1.6 * np.exp(-t / 0.25)
    mod = index * np.sin(2 * np.pi * freq * 1.0 * t)
    x = np.sin(2 * np.pi * freq * t + mod) * exp_env(dur, 1.1, 0.004)
    x += 0.15 * np.sin(2 * np.pi * freq * 2 * t) * exp_env(dur, 0.3, 0.004)
    return fade_edges(x * vel, 0.002, 0.08)


def round_bass(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Round plucked bass: sine plus a touch of 2nd/3rd harmonic, gently saturated for warmth."""
    x = additive(freq, dur, [(1.0, 1.0, 0.45), (2.0, 0.35, 0.12), (3.0, 0.12, 0.06)])
    x = np.tanh(1.6 * x) / np.tanh(1.6)
    x *= np.clip(t_axis(dur) / 0.006, 0, 1)
    return fade_edges(lowpass(x * vel, 1800), 0.001, 0.03)


def brass_stab(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Soft toy-brass stab: band-limited sawtooth with a filter that opens and closes ("bwap")."""
    t = t_axis(dur)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
    saw = np.zeros_like(t)
    for k in range(1, 18):
        if freq * k > 9000:
            break
        saw += np.sin(2 * np.pi * freq * k * np.cumsum(vib) / SR) / k
    env = exp_env(dur, dur * 0.5, 0.015)
    # Brightness follows the envelope, which is what makes a brass note "speak".
    bright = lowpass(saw, 900 + 1800 * vel) * env
    return fade_edges(bright * vel * 0.6, 0.002, 0.04)


def kick(vel: float = 1.0) -> np.ndarray:
    """Soft round kick: a short sine that drops in pitch. Toy-like, no click."""
    dur = 0.28
    x = sine(sweep(140, 48, dur, curve=3.0), dur) * exp_env(dur, 0.09, 0.002)
    return fade_edges(x * vel, 0.0005, 0.02)


def rim(rng: Rng, vel: float = 1.0) -> np.ndarray:
    """Rim click / woodblock tick."""
    dur = 0.08
    x = additive(1650, dur, [(1.0, 1.0, 0.012), (2.3, 0.4, 0.008)])
    x += 0.3 * bandpass(noise(dur, rng), 2000, 6000) * exp_env(dur, 0.006)
    return fade_edges(x * vel, 0.0003, 0.01)


def woodblock(freq: float, rng: Rng, vel: float = 1.0) -> np.ndarray:
    """Hollow woodblock at a given pitch."""
    dur = 0.12
    x = additive(freq, dur, [(1.0, 1.0, 0.03), (2.8, 0.3, 0.01)])
    x += 0.1 * bandpass(noise(dur, rng), 1500, 5000) * exp_env(dur, 0.004)
    return fade_edges(x * vel, 0.0003, 0.01)


def shaker(rng: Rng, vel: float = 1.0, dur: float = 0.09) -> np.ndarray:
    """Shaker hit: high-passed noise with a soft swell, like beads in a tin."""
    t = t_axis(dur)
    env = (t / dur) ** 0.4 * np.exp(-t / (dur * 0.35))
    x = highpass(noise(dur, rng), 5000) * env
    return fade_edges(x * vel, 0.001, 0.01)


def hat(rng: Rng, vel: float = 1.0) -> np.ndarray:
    """Closed hi-hat: very short bright noise."""
    dur = 0.05
    x = highpass(noise(dur, rng), 7000) * exp_env(dur, 0.012)
    return fade_edges(x * vel, 0.0003, 0.005)


def clap(rng: Rng, vel: float = 1.0) -> np.ndarray:
    """Hand clap: three quick noise bursts and a short tail, band-passed around 1-2 kHz."""
    dur = 0.25
    t = t_axis(dur)
    env = np.zeros_like(t)
    for off in (0.0, 0.011, 0.022):
        env += np.exp(-np.maximum(t - off, 0) / 0.006) * (t >= off)
    env += 0.5 * np.exp(-np.maximum(t - 0.03, 0) / 0.06) * (t >= 0.03)
    x = bandpass(noise(dur, rng), 900, 2600) * env
    return fade_edges(x * vel * 0.8, 0.0003, 0.02)


def tambourine(rng: Rng, vel: float = 1.0) -> np.ndarray:
    """Tambourine jingle: metallic partial cluster plus bright noise."""
    dur = 0.22
    x = highpass(noise(dur, rng), 6000) * exp_env(dur, 0.05, 0.002)
    for f in (5200, 6900, 8100):
        x += 0.15 * sine(f * (1 + rng.uniform(-0.01, 0.01)), dur) * exp_env(dur, 0.04)
    return fade_edges(x * vel, 0.0005, 0.02)


def cymbal_swell(rng: Rng, dur: float = 1.2) -> np.ndarray:
    """Reverse-ish cymbal swell for fanfares: noise that rises then rings off."""
    t = t_axis(dur)
    peak = dur * 0.7
    env = np.where(t < peak, (t / peak) ** 2, np.exp(-(t - peak) / 0.15))
    x = highpass(noise(dur, rng), 4000) * env
    return fade_edges(x, 0.001, 0.05)


# ---------------------------------------------------------------------------
# Mastering helpers
# ---------------------------------------------------------------------------

def soft_clip(x: np.ndarray, ceiling: float = 0.98) -> np.ndarray:
    """Memoryless soft limiter. Being sample-by-sample, it keeps a periodic loop periodic."""
    return ceiling * np.tanh(x / ceiling)


def normalize(x: np.ndarray, peak: float) -> np.ndarray:
    """Scale so the absolute peak equals `peak` (linear)."""
    m = np.max(np.abs(x))
    return x * (peak / m) if m > 0 else x
