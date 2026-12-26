"""Render every Loco Hatch sound effect and music track, encode to MP3, verify, and write the manifest.

Usage (from the repo root):
    python tools/audio/generate.py            # everything
    python tools/audio/generate.py tap music_play   # only these ids (manifest is still rewritten in full)

Needs: Python 3.10+, numpy, scipy, and ffmpeg (with libmp3lame) on PATH. See README.md.

Output
- apps/web/public/audio/<id>.mp3            (sfx_<id>.mp3 for effects, music_<id>.mp3 for music)
- apps/web/src/services/audio/manifest.ts   (file names and loop windows, imported by the game)

Why MP3: it is the one compressed format every target browser decodes with Web Audio,
including old iOS Safari. Encoder delay/padding is handled two ways:
- one-shots: the runtime skips leading near-silence after decoding, so taps stay instant;
- loops: the file holds one period plus PAD seconds of the loop's own tail before it and
  head after it. The runtime loops the window [PAD, PAD + length]. Because the content is
  periodic across the whole padded region, that window is seamless even if a decoder
  shifts the audio by a few milliseconds.
"""

from __future__ import annotations

import sys

sys.dont_write_bytecode = True  # keep __pycache__ out of the repo

import hashlib
import os
import re
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

from music import MUSIC
from sfx import SFX
from synth import SR, fade_edges, normalize

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "apps" / "web" / "public" / "audio"
MANIFEST = ROOT / "apps" / "web" / "src" / "services" / "audio" / "manifest.ts"
PAD = 0.25  # seconds of circular padding around loops
SEED = 20261226

SFX_KBPS = 64  # mono
MUSIC_KBPS = 96  # stereo (joint)


def seed_for(name: str) -> np.random.Generator:
    """A per-sound RNG so re-rendering one sound never changes the others."""
    h = int(hashlib.sha256(f"{SEED}:{name}".encode()).hexdigest()[:12], 16)
    return np.random.default_rng(h)


def write_wav(path: Path, x: np.ndarray) -> None:
    """Write float audio (mono or stereo) as 16-bit PCM WAV."""
    chans = 1 if x.ndim == 1 else x.shape[1]
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(chans)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def encode_mp3(wav: Path, mp3: Path, kbps: int, chans: int) -> None:
    """Encode with LAME via ffmpeg, without ID3 tags (they would only add bytes)."""
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
        "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-ac", str(chans), "-ar", str(SR),
        "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0", str(mp3),
    ]
    subprocess.run(cmd, check=True)


def decode_mp3(mp3: Path, chans: int) -> np.ndarray:
    """Decode an MP3 back to float samples, to check what the browser will actually get."""
    out = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(mp3), "-f", "f32le", "-ac", str(chans), "-ar", str(SR), "-"],
        check=True, capture_output=True,
    ).stdout
    x = np.frombuffer(out, dtype="<f4").astype(np.float64)
    return x.reshape(-1, chans) if chans > 1 else x


def db(v: float) -> float:
    """Linear amplitude to dBFS."""
    return 20 * np.log10(max(v, 1e-12))


def seam_jump(x: np.ndarray) -> float:
    """How big the wrap-around step (last sample -> first) is compared with typical sample steps.

    ~1 means the seam is as smooth as any other point in the loop; a click would be >> 1.
    """
    mono = x if x.ndim == 1 else x.mean(axis=1)
    steps = np.abs(np.diff(mono))
    ref = np.percentile(steps, 99) + 1e-12
    return float(abs(mono[0] - mono[-1]) / ref)


def trim_tail(x: np.ndarray, floor_db: float = -60.0) -> np.ndarray:
    """Cut a one-shot after its last sample above floor_db relative to its peak.

    Reverb tails decay forever; past -60 dB nobody hears them, but they still cost bytes.
    """
    mag = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), axis=1)
    idx = np.nonzero(mag > np.max(mag) * 10 ** (floor_db / 20))[0]
    end = min(len(x), int(idx[-1]) + 1 + int(0.01 * SR)) if len(idx) else len(x)
    return x[:end]


def decoded_seam_jump(decoded: np.ndarray, start: float, end: float) -> float:
    """The step the player actually hears when the loop window wraps from `end` back to `start`.

    Measured on the decoded MP3 and compared with the signal's typical sample steps (~1 = smooth).
    """
    mono = decoded if decoded.ndim == 1 else decoded.mean(axis=1)
    i, j = int(round(start * SR)), int(round(end * SR))
    steps = np.abs(np.diff(mono[i:j]))
    ref = np.percentile(steps, 99) + 1e-12
    return float(abs(mono[j - 1] - mono[i]) / ref)


def periodic_error_db(decoded: np.ndarray, period: int) -> float:
    """After the codec, compare the padded region with itself one period later (in dB below signal).

    In the file, sample t and sample t + period should be the same audio for t inside the padding.
    Low values (e.g. < -20 dB) mean the loop window is seamless; only codec noise remains.
    """
    mono = decoded if decoded.ndim == 1 else decoded.mean(axis=1)
    pad = int(PAD * SR)
    a, b = int(0.04 * SR), 2 * pad - int(0.04 * SR)
    seg1, seg2 = mono[a:b], mono[a + period : b + period]
    n = min(len(seg1), len(seg2))
    err = np.sqrt(np.mean((seg1[:n] - seg2[:n]) ** 2))
    ref = np.sqrt(np.mean(seg1[:n] ** 2)) + 1e-12
    return db(err / ref)


def render_all(only: set[str]) -> list[dict]:
    """Render, encode and verify every sound; return one report row per file."""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    jobs = []
    for sid, (fn, peak, loop) in SFX.items():
        jobs.append(("sfx", sid, f"sfx_{sid}", lambda r, fn=fn, peak=peak: normalize(fn(r), peak), loop, SFX_KBPS))
    for mid, (fn, loop) in MUSIC.items():
        jobs.append(("music", mid.removeprefix("music_"), mid, fn, loop, MUSIC_KBPS))

    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for kind, key, fname, fn, loop, kbps in jobs:
            mp3 = OUT_DIR / f"{fname}.mp3"
            row = {"kind": kind, "key": key, "file": f"{fname}.mp3", "loop": loop}
            if only and key not in only and fname not in only:
                if not mp3.exists():
                    raise SystemExit(f"{mp3} is missing; render it first")
                row.update(previous_loop_window(row["file"]))
                row["bytes"] = mp3.stat().st_size
                rows.append(row)
                continue
            x = fn(seed_for(fname))
            if not loop:
                x = fade_edges(trim_tail(x), 0.0005, 0.01)
            chans = 1 if x.ndim == 1 else 2
            raw_peak = float(np.max(np.abs(x)))
            row["seconds"] = len(x) / SR
            row["peak_db"] = db(raw_peak)
            row["clipped"] = int(np.sum(np.abs(x) >= 1.0))
            if loop:
                row["seam"] = seam_jump(x)
                pad = int(PAD * SR)
                period = len(x)
                x = np.concatenate([x[-pad:], x, x[:pad]], axis=0)
                row["loop_start"] = PAD
                row["loop_end"] = PAD + period / SR
            wav = Path(tmp) / f"{fname}.wav"
            write_wav(wav, x)
            encode_mp3(wav, mp3, kbps, chans)
            dec = decode_mp3(mp3, chans)
            row["mp3_peak_db"] = db(float(np.max(np.abs(dec))))
            if loop:
                row["periodic_err_db"] = periodic_error_db(dec, period)
                row["dec_seam"] = decoded_seam_jump(dec, row["loop_start"], row["loop_end"])
            row["bytes"] = mp3.stat().st_size
            rows.append(row)
            print(f"  rendered {fname}.mp3", flush=True)
    return rows


def previous_loop_window(file: str) -> dict:
    """When re-rendering a subset, carry over loop windows of untouched files from the old manifest."""
    if not MANIFEST.exists():
        return {}
    pattern = re.compile(rf"file: '{re.escape(file)}', loop: \{{ start: ([\d.]+), end: ([\d.]+) \}}")
    m = pattern.search(MANIFEST.read_text(encoding="utf-8"))
    return {"loop_start": float(m.group(1)), "loop_end": float(m.group(2))} if m else {}


def write_manifest(rows: list[dict]) -> None:
    """Write the TypeScript table the runtime imports (ids, file names, loop windows)."""
    def entry(r: dict) -> str:
        """One object literal line for the manifest."""
        loop = f"{{ start: {r['loop_start']:.6f}, end: {r['loop_end']:.6f} }}" if r["loop"] else "null"
        return f"  {r['key']}: {{ file: '{r['file']}', loop: {loop} }},"

    sfx = [r for r in rows if r["kind"] == "sfx"]
    mus = [r for r in rows if r["kind"] == "music"]
    union = lambda rs: "\n".join(f"  | '{r['key']}'" for r in rs)  # noqa: E731
    lines = [
        "/**",
        " * Audio file table. GENERATED by tools/audio/generate.py: do not edit by hand, rerun the script.",
        " * Files live in apps/web/public/audio/. Loop windows are in seconds (see the generator for why",
        " * loops are padded).",
        " */",
        "",
        "/** One sound effect id per file. */",
        "export type SfxId =",
        union(sfx) + ";",
        "",
        "/** One music id per file: loops, the combo layer and level-end stingers. */",
        "export type MusicId =",
        union(mus) + ";",
        "",
        "/** Where a sound lives and, for loops, which window repeats seamlessly. */",
        "export interface AudioFileInfo {",
        "  /** File name inside /audio/. */",
        "  file: string;",
        "  /** Seamless loop window in seconds, or null for a one-shot. */",
        "  loop: { start: number; end: number } | null;",
        "}",
        "",
        "export const SFX_FILES: Record<SfxId, AudioFileInfo> = {",
        *[entry(r) for r in sfx],
        "};",
        "",
        "export const MUSIC_FILES: Record<MusicId, AudioFileInfo> = {",
        *[entry(r) for r in mus],
        "};",
        "",
    ]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text("\n".join(lines), encoding="utf-8", newline="\n")


def report(rows: list[dict]) -> bool:
    """Print the sanity table; return False if any check fails."""
    ok = True
    print(f"\n{'file':28} {'sec':>6} {'KB':>6} {'peak':>7} {'mp3pk':>7} {'clip':>5} {'seam':>6} {'mp3Seam':>7} {'loopErr':>8}")
    for r in rows:
        if "seconds" not in r:
            print(f"{r['file']:28} {'':>6} {r['bytes'] / 1024:6.1f}  (not re-rendered)")
            continue
        seam = f"{r['seam']:6.2f}" if r["loop"] else "     -"
        dseam = f"{r['dec_seam']:7.2f}" if r["loop"] else "      -"
        perr = f"{r['periodic_err_db']:8.1f}" if r["loop"] else "       -"
        print(f"{r['file']:28} {r['seconds']:6.2f} {r['bytes'] / 1024:6.1f} {r['peak_db']:7.1f} {r['mp3_peak_db']:7.1f} "
              f"{r['clipped']:5d} {seam} {dseam} {perr}")
        if r["clipped"] or r["mp3_peak_db"] > -0.1:
            print(f"    !! {r['file']} clips")
            ok = False
        # The waveform-match check only means something for tonal music: MP3 does not keep the
        # exact waveform of noise (sizzle, bubbles), so those loops are judged on the seam steps.
        tonal = r["kind"] == "music"
        if r["loop"] and (r["seam"] > 1.5 or r["dec_seam"] > 1.5 or (tonal and r["periodic_err_db"] > -15)):
            print(f"    !! {r['file']} loop seam looks discontinuous")
            ok = False
    sfx_kb = sum(r["bytes"] for r in rows if r["kind"] == "sfx") / 1024
    mus_kb = sum(r["bytes"] for r in rows if r["kind"] == "music") / 1024
    print(f"\nSFX total {sfx_kb:.0f} KB (target < 400), music total {mus_kb:.0f} KB (target < 2048)")
    print("All checks passed." if ok else "SOME CHECKS FAILED.")
    return ok


def main() -> None:
    """Entry point: render the requested ids (or all), write the manifest, print the checks."""
    only = set(sys.argv[1:])
    try:
        subprocess.run(["ffmpeg", "-version"], check=True, capture_output=True)
    except (OSError, subprocess.CalledProcessError):
        raise SystemExit("ffmpeg with libmp3lame is required on PATH")
    os.chdir(ROOT)
    rows = render_all(only)
    write_manifest(rows)
    if not report(rows):
        sys.exit(1)


if __name__ == "__main__":
    main()
