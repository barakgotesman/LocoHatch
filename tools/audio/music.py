"""Music for Loco Hatch: original loops and stingers, composed note by note in code.

Style: a light, sunny street-food groove. Ukulele strums (Karplus-Strong), marimba and
kalimba melodies, a round plucked bass, shaker and rim clicks. Toy-like and warm, never
dense: it sits under the SFX, which carry the gameplay information.

Tracks
- menu: 92 BPM, C major, laid-back felt keys + kalimba. Home screen.
- play: 116 BPM, G major, uke + marimba groove. Not stressful at the start of a level.
- play_combo: a glockenspiel/tambourine layer, sample-locked to `play`, faded in as the
  streak multiplier climbs ("rising music" from the spec's combo hook).
- rush: 140 BPM, same key and chords as `play` so the switch feels like the same song
  speeding up: driving bass, four-on-the-floor, brass stabs, ticking woodblock.
- end_0..end_3: level-end stingers for 0-3 stars, in G to follow the play/rush tracks.

All melodies are written here for this game; no existing tune is quoted.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from synth import (
    Rng, Timeline, apply_reverb, brass_stab, clap, cymbal_swell, felt_keys, glock, hat, kalimba,
    kick, marimba, midi_hz, pluck, reverb_ir, rim, round_bass, shaker, soft_clip, tambourine,
    woodblock,
)

# Chord tables: name -> MIDI notes of a mid-register voicing (root position-ish, uke range).
CHORDS = {
    "C": [60, 64, 67, 72], "Am": [57, 60, 64, 69], "F": [60, 65, 69, 72], "G": [59, 62, 67, 71],
    "Em": [59, 64, 67, 71], "D": [62, 66, 69, 74], "Bm": [59, 62, 66, 71],
}
# Bass roots (MIDI, around octave 2) and fifths.
ROOT = {"C": 36, "Am": 45, "F": 41, "G": 43, "Em": 40, "D": 38, "Bm": 47}


def fifth(ch: str) -> int:
    """The fifth above the chord root, kept in the bass register."""
    return ROOT[ch] + 7 if ROOT[ch] + 7 <= 50 else ROOT[ch] - 5


@dataclass
class Song:
    """Beat-based helper around a Timeline: places notes by bar and beat instead of seconds."""

    bpm: float
    bars: int
    tail: float = 3.5
    tl: Timeline = field(init=False)

    def __post_init__(self) -> None:
        """Create the timeline for exactly `bars` bars of 4/4."""
        self.tl = Timeline(self.length, self.tail)

    @property
    def beat(self) -> float:
        """Length of one beat in seconds."""
        return 60.0 / self.bpm

    @property
    def length(self) -> float:
        """Length of the whole loop in seconds."""
        return self.bars * 4 * self.beat

    def at(self, bar: int, beat: float) -> float:
        """Time in seconds of a (bar, beat) position."""
        return (bar * 4 + beat) * self.beat

    def add(self, x: np.ndarray, bar: int, beat: float, gain: float = 1.0, p: float = 0.0, swing: float = 0.0) -> None:
        """Place a sound; `swing` delays off-beat 8ths by that fraction of an 8th for a relaxed lilt."""
        b = beat
        if swing and abs((beat * 2) % 2 - 1) < 1e-6:
            b += swing * 0.5
        self.tl.add(x, self.at(bar, b), gain, p)


def strum(song: Song, rng: Rng, chord: list[int], bar: int, beat: float, down: bool, vel: float,
          length: float = 0.7, p: float = -0.25, swing: float = 0.0) -> None:
    """A ukulele strum: the chord's strings plucked a few ms apart, low-to-high on a down stroke."""
    notes = chord if down else list(reversed(chord))
    for k, m in enumerate(notes):
        x = pluck(midi_hz(m), length, rng, bright=0.35 + 0.3 * vel, decay=0.993)
        song.tl.add(x, song.at(bar, beat + (swing * 0.5 if abs((beat * 2) % 2 - 1) < 1e-6 else 0)) + k * 0.011,
                    0.16 * vel * (1.0 if down else 0.7), p + 0.05 * k)


def render_loop(song: Song, rng: Rng, wet: float = 0.18, peak: float = 0.84) -> np.ndarray:
    """Reverb the unfolded timeline, fold it into one exact period, then limit and normalize.

    Reverb runs before folding so its tail wraps onto the loop start, exactly as it would
    when the loop repeats for real.
    """
    ir = reverb_ir(rng, seconds=1.6, tau=0.4, predelay=0.015, damp_hz=4500)
    song.tl.buf = apply_reverb(song.tl.buf, ir, wet)
    loop = song.tl.fold()
    loop = soft_clip(loop / (np.max(np.abs(loop)) + 1e-9) * 1.1)
    return loop / np.max(np.abs(loop)) * peak


def render_oneshot(song: Song, rng: Rng, wet: float = 0.22, peak: float = 0.84) -> np.ndarray:
    """Reverb and level a non-looping cue (stingers)."""
    ir = reverb_ir(rng, seconds=1.8, tau=0.45, predelay=0.015, damp_hz=4500)
    song.tl.buf = apply_reverb(song.tl.buf, ir, wet)
    x = song.tl.oneshot()
    x = soft_clip(x / (np.max(np.abs(x)) + 1e-9) * 1.05)
    return x / np.max(np.abs(x)) * peak


# ---------------------------------------------------------------------------
# Menu loop
# ---------------------------------------------------------------------------

MENU_CHORDS = ["C", "Am", "F", "G", "C", "Em", "F", "G"]
# (bar, beat, midi, beats) - a sparse, sunny kalimba line on C major pentatonic.
MENU_MELODY = [
    (0, 0, 76, 1), (0, 1, 79, 1), (0, 2.5, 76, 0.5), (0, 3, 74, 1),
    (1, 0, 72, 1.5), (1, 2, 76, 1), (1, 3, 69, 1),
    (2, 0, 69, 0.5), (2, 0.5, 72, 0.5), (2, 1, 77, 1), (2, 2, 76, 1), (2, 3, 72, 1),
    (3, 0, 74, 2), (3, 2.5, 71, 0.5), (3, 3, 74, 1),
    (4, 0, 76, 1), (4, 1, 79, 1), (4, 2, 81, 0.5), (4, 2.5, 79, 0.5), (4, 3, 76, 1),
    (5, 0, 79, 1.5), (5, 2, 76, 0.5), (5, 2.5, 74, 0.5), (5, 3, 71, 1),
    (6, 0, 72, 1), (6, 1, 69, 1), (6, 2, 72, 0.5), (6, 2.5, 74, 0.5), (6, 3, 76, 1),
    (7, 0, 74, 3),
]


def menu(rng: Rng) -> np.ndarray:
    """Home screen: relaxed, warm, a little dreamy. Invites you in without hurrying you."""
    s = Song(bpm=92, bars=8)
    sw = 0.3
    for bar, ch in enumerate(MENU_CHORDS):
        voicing = CHORDS[ch]
        for beat, vel in ((0, 0.9), (1.5, 0.6), (2.5, 0.5)):
            for k, m in enumerate(voicing[:3]):
                s.add(felt_keys(midi_hz(m), 1.6, vel), bar, beat, 0.12, -0.3 + 0.3 * k, sw)
        s.add(round_bass(midi_hz(ROOT[ch]), 1.2, 0.9), bar, 0, 0.5)
        s.add(round_bass(midi_hz(fifth(ch)), 0.8, 0.7), bar, 2, 0.45)
        s.add(round_bass(midi_hz(ROOT[ch]), 0.4, 0.5), bar, 3.5, 0.35, swing=sw)
        for e in range(8):
            s.add(shaker(rng, 0.6 if e % 2 else 0.35, 0.12), bar, e * 0.5, 0.05, 0.4, sw)
        s.add(rim(rng, 0.6), bar, 1, 0.06, -0.2)
        s.add(rim(rng, 0.6), bar, 3, 0.06, -0.2)
        s.add(kick(0.6), bar, 0, 0.25)
    for bar, beat, m, dur in MENU_MELODY:
        s.add(kalimba(midi_hz(m), min(2.5, dur * s.beat + 0.8), 0.9), bar, beat, 0.22, 0.15, sw)
        # A quiet octave echo two beats later, panned the other way, for space.
        s.add(kalimba(midi_hz(m + 12), 0.6, 0.4), bar, beat + 0.75, 0.05, -0.5, sw)
    return render_loop(s, rng, wet=0.25)


# ---------------------------------------------------------------------------
# Gameplay loops
# ---------------------------------------------------------------------------

PLAY_CHORDS = ["G", "Em", "C", "D", "G", "Bm", "C", "D"]
PLAY_MELODY = [
    (0, 0, 74, 0.5), (0, 0.5, 76, 0.5), (0, 1, 74, 0.5), (0, 1.5, 71, 1), (0, 3, 67, 0.5), (0, 3.5, 69, 0.5),
    (1, 0, 71, 0.5), (1, 0.5, 74, 1), (1, 2, 76, 0.5), (1, 2.5, 79, 1.5),
    (2, 0, 76, 0.5), (2, 0.5, 74, 0.5), (2, 1, 72, 0.5), (2, 1.5, 76, 1), (2, 3, 74, 0.5), (2, 3.5, 72, 0.5),
    (3, 0, 69, 1), (3, 1, 71, 0.5), (3, 1.5, 69, 0.5), (3, 2, 66, 1),
    (4, 0, 74, 0.5), (4, 0.5, 76, 0.5), (4, 1, 74, 0.5), (4, 1.5, 71, 1), (4, 3, 74, 0.5), (4, 3.5, 76, 0.5),
    (5, 0, 78, 0.5), (5, 0.5, 76, 0.5), (5, 1, 74, 1), (5, 2, 71, 0.5), (5, 2.5, 74, 1.5),
    (6, 0, 76, 0.5), (6, 0.5, 79, 0.5), (6, 1, 76, 0.5), (6, 1.5, 74, 0.5), (6, 2, 72, 1), (6, 3, 76, 0.5), (6, 3.5, 74, 0.5),
    (7, 0, 69, 0.5), (7, 0.5, 71, 0.5), (7, 1, 74, 1), (7, 3, 71, 0.5), (7, 3.5, 72, 0.5),
]
PLAY_BPM = 116
RUSH_BPM = 140


def play(rng: Rng) -> np.ndarray:
    """Gameplay: bouncy island-strum uke, marimba hook, walking pluck bass, light percussion."""
    s = Song(bpm=PLAY_BPM, bars=8)
    sw = 0.18
    # Strum pattern: D . D U . U D U (8th positions), a classic island strum.
    pattern = [(0, True, 1.0), (1, True, 0.7), (1.5, False, 0.6), (2.5, False, 0.6), (3, True, 0.8), (3.5, False, 0.55)]
    for bar, ch in enumerate(PLAY_CHORDS):
        for beat, down, vel in pattern:
            strum(s, rng, CHORDS[ch], bar, beat, down, vel, swing=sw)
        nxt = PLAY_CHORDS[(bar + 1) % len(PLAY_CHORDS)]
        s.add(round_bass(midi_hz(ROOT[ch]), 0.5, 1.0), bar, 0, 0.55)
        s.add(round_bass(midi_hz(ROOT[ch]), 0.25, 0.6), bar, 1.5, 0.4, swing=sw)
        s.add(round_bass(midi_hz(fifth(ch)), 0.5, 0.85), bar, 2, 0.5)
        # Approach note: a half step below the next root, pulling the ear into the next bar.
        s.add(round_bass(midi_hz(ROOT[nxt] - 1), 0.25, 0.6), bar, 3.5, 0.4, swing=sw)
        s.add(kick(0.8), bar, 0, 0.35)
        s.add(kick(0.55), bar, 2, 0.3)
        if bar % 2 == 1:
            s.add(kick(0.4), bar, 2.5, 0.25, swing=sw)
        s.add(rim(rng, 0.8), bar, 1, 0.09, -0.15)
        s.add(rim(rng, 0.8), bar, 3, 0.09, -0.15)
        if bar % 4 == 3:
            s.add(clap(rng, 0.7), bar, 3, 0.1, 0.1)
        for e in range(16):
            s.add(shaker(rng, 0.7 if e % 2 else 0.35, 0.07), bar, e * 0.25, 0.045, 0.45)
    for bar, beat, m, dur in PLAY_MELODY:
        s.add(marimba(midi_hz(m), min(1.2, dur * s.beat + 0.35), 0.9, rng), bar, beat, 0.24, 0.2, sw)
    return render_loop(s, rng, wet=0.16)


def play_combo(rng: Rng) -> np.ndarray:
    """Combo layer: sparkly glock arpeggios + tambourine. Same tempo and length as `play`."""
    s = Song(bpm=PLAY_BPM, bars=8)
    for bar, ch in enumerate(PLAY_CHORDS):
        tones = [m + 12 for m in CHORDS[ch]]
        order = [0, 1, 2, 3, 2, 1, 2, 3]
        for e in range(8):
            m = tones[order[e]]
            s.add(glock(midi_hz(m), 0.4, 0.55 if e % 2 else 0.8), bar, e * 0.5, 0.2, 0.35 if e % 2 else -0.35, 0.18)
        for beat in (0.5, 1.5, 2.5, 3.5):
            s.add(tambourine(rng, 0.7), bar, beat, 0.09, 0.3, 0.18)
        s.add(clap(rng, 0.5), bar, 1, 0.06, -0.1)
        s.add(clap(rng, 0.5), bar, 3, 0.06, -0.1)
    return render_loop(s, rng, wet=0.2, peak=0.8)


def rush_track(rng: Rng) -> np.ndarray:
    """Rush hour: the same song with the handbrake off. Faster, busier, brass stabs, ticking clock."""
    s = Song(bpm=RUSH_BPM, bars=8)
    for bar, ch in enumerate(PLAY_CHORDS):
        for e in range(8):
            strum(s, rng, CHORDS[ch], bar, e * 0.5, e % 2 == 0, 0.9 if e % 2 == 0 else 0.6, length=0.35)
        # Driving octave bass in 8ths.
        for e in range(8):
            m = ROOT[ch] + (12 if e % 2 else 0)
            s.add(round_bass(midi_hz(m), 0.22, 0.95 if e % 2 == 0 else 0.7), bar, e * 0.5, 0.42)
        for beat in range(4):
            s.add(kick(0.85), bar, beat, 0.33)
        s.add(clap(rng, 0.9), bar, 1, 0.14, 0.05)
        s.add(clap(rng, 0.9), bar, 3, 0.14, 0.05)
        for e in range(16):
            s.add(hat(rng, 0.8 if e % 2 else 0.45), bar, e * 0.25, 0.06, 0.4)
        # The woodblock "clock" ticking on every 8th adds urgency without getting louder.
        for e in range(8):
            s.add(woodblock(1200 if e % 2 == 0 else 900, rng, 0.7), bar, e * 0.5, 0.05, -0.45)
        # Ska-ish brass stabs on the off-beats of 2 and 4.
        top = [m + 12 for m in CHORDS[ch][:3]]
        for beat in (1.5, 3.5):
            for k, m in enumerate(top):
                s.add(brass_stab(midi_hz(m), 0.18, 0.8), bar, beat, 0.08, -0.2 + 0.2 * k)
    for bar, beat, m, dur in PLAY_MELODY:
        s.add(marimba(midi_hz(m), min(0.9, dur * s.beat + 0.25), 1.0, rng), bar, beat, 0.22, 0.2)
        s.add(glock(midi_hz(m + 12), 0.4, 0.5), bar, beat, 0.08, -0.2)
    return render_loop(s, rng, wet=0.12)


# ---------------------------------------------------------------------------
# Level-end stingers (G major, to follow play/rush)
# ---------------------------------------------------------------------------

def _stinger_song(bpm: float = 120) -> Song:
    """A short one-shot timeline for a stinger."""
    return Song(bpm=bpm, bars=2, tail=3.0)


def end_0(rng: Rng) -> np.ndarray:
    """0 stars: a gentle, warm "aww" - a slow descending marimba line onto a soft chord. Not a fail buzzer."""
    s = _stinger_song(100)
    for i, m in enumerate([74, 72, 71, 69]):
        s.add(marimba(midi_hz(m), 0.8, 0.8, rng), 0, i * 0.5, 0.35, 0.1)
    for k, m in enumerate([55, 60, 64]):  # C major (IV): bittersweet, unresolved, "try again"
        s.add(felt_keys(midi_hz(m), 2.0, 0.7), 0, 2.0, 0.18, -0.3 + 0.3 * k)
    s.add(round_bass(midi_hz(36), 1.6, 0.7), 0, 2.0, 0.45)
    return render_oneshot(s, rng)


def end_1(rng: Rng) -> np.ndarray:
    """1 star: a short, friendly cadence - D to G with one strum. 'Nice, you did it.'"""
    s = _stinger_song(120)
    s.add(marimba(midi_hz(74), 0.6, 0.9, rng), 0, 0, 0.35)
    s.add(marimba(midi_hz(79), 1.2, 1.0, rng), 0, 0.5, 0.4)
    strum(s, rng, CHORDS["G"], 0, 0.5, True, 1.0, length=1.5)
    s.add(round_bass(midi_hz(43), 1.2, 0.9), 0, 0.5, 0.5)
    s.add(glock(midi_hz(91), 1.0, 0.6), 0, 0.5, 0.15)
    return render_oneshot(s, rng)


def end_2(rng: Rng) -> np.ndarray:
    """2 stars: a bright rising arpeggio, strums and a bell. Clearly better than one star."""
    s = _stinger_song(130)
    for i, m in enumerate([71, 74, 79, 83]):
        s.add(marimba(midi_hz(m), 0.8, 0.9, rng), 0, i * 0.5, 0.35, -0.2 + 0.15 * i)
    strum(s, rng, CHORDS["D"], 0, 1.0, True, 0.8, length=0.5)
    strum(s, rng, CHORDS["G"], 0, 2.0, True, 1.0, length=1.6)
    s.add(round_bass(midi_hz(38), 0.5, 0.8), 0, 1.0, 0.45)
    s.add(round_bass(midi_hz(43), 1.4, 1.0), 0, 2.0, 0.5)
    for m in (86, 91):
        s.add(glock(midi_hz(m), 1.2, 0.7), 0, 2.0, 0.17)
    s.add(tambourine(rng), 0, 2.0, 0.12)
    s.add(kick(0.8), 0, 2.0, 0.3)
    return render_oneshot(s, rng)


def end_3(rng: Rng) -> np.ndarray:
    """3 stars: a full little fanfare - pickup strums, brass, glock run, cymbal swell, big G chord."""
    s = _stinger_song(140)
    s.add(cymbal_swell(rng, 1.3), 0, 0.0, 0.12)
    for i, m in enumerate([74, 76, 78, 79, 81, 83]):
        s.add(glock(midi_hz(m + 12), 0.5, 0.6), 0, i * 0.25, 0.14, -0.3 + 0.12 * i)
    for beat in (0.0, 0.5, 1.0, 1.5):
        strum(s, rng, CHORDS["D"], 0, beat, beat % 1 == 0, 0.8, length=0.3)
        s.add(round_bass(midi_hz(38), 0.25, 0.8), 0, beat, 0.4)
    for k, m in enumerate([67, 71, 74, 79]):
        s.add(brass_stab(midi_hz(m), 1.4, 1.0), 0, 2.0, 0.12, -0.3 + 0.2 * k)
        s.add(marimba(midi_hz(m + 12), 1.0, 0.9, rng), 0, 2.0, 0.18)
    strum(s, rng, CHORDS["G"], 0, 2.0, True, 1.0, length=2.0)
    s.add(round_bass(midi_hz(31), 1.8, 1.0), 0, 2.0, 0.55)
    s.add(kick(1.0), 0, 2.0, 0.4)
    s.add(clap(rng), 0, 2.0, 0.15)
    s.add(tambourine(rng), 0, 2.0, 0.15)
    for i, m in enumerate([91, 95, 98, 103]):
        s.add(glock(midi_hz(m), 1.2, 0.5), 0, 2.25 + i * 0.125, 0.12, 0.3)
    return render_oneshot(s, rng, wet=0.25)


# id -> (render, seamless loop?)
MUSIC = {
    "music_menu": (menu, True),
    "music_play": (play, True),
    "music_play_combo": (play_combo, True),
    "music_rush": (rush_track, True),
    "music_end_0": (end_0, False),
    "music_end_1": (end_1, False),
    "music_end_2": (end_2, False),
    "music_end_3": (end_3, False),
}
