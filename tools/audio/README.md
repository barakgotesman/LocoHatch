# Audio generator

Every sound effect and music track in Loco Hatch is synthesized from scratch by these Python
scripts: no samples, no downloaded sounds, no existing melodies. Output is committed to
`apps/web/public/audio/`, plus a generated table at `apps/web/src/services/audio/manifest.ts`.

## Regenerate
```
python -m pip install numpy scipy      # once (tested with numpy 2.4, scipy 1.17, Python 3.11)
python tools/audio/generate.py         # everything, about 20 s
python tools/audio/generate.py tap music_play   # only some ids (the manifest is still rewritten)
```
Also needs **ffmpeg with libmp3lame** on PATH (`ffmpeg -version`). Rendering is deterministic
(seeded per file), so rerunning without changes produces identical files.

The script prints a sanity table and exits non-zero if a check fails:
- `peak` / `mp3pk`: peak level before and after MP3 encoding, dBFS. Must stay below 0 (no clipping).
- `seam`: the wrap-around step of a loop (last sample to first) compared with the signal's usual
  sample steps. Around 1 or less = no click.
- `mp3Seam`: the same, measured on the decoded MP3 at the exact loop window the game uses.
- `loopErr`: decoded MP3 compared with itself one period later inside the padding, in dB. Music
  must be below -15 dB (only codec noise left). Noise loops (sizzle, fryer) are judged on the
  seam columns only, since MP3 does not keep the exact waveform of noise.

## Files
| File | Contents |
|---|---|
| `synth.py` | DSP: oscillators, envelopes, filters, toy instruments (marimba, glockenspiel, kalimba, Karplus-Strong ukulele, felt keys, round bass, soft drums), reverb, the loop-folding timeline |
| `sfx.py` | One function per sound effect, with its design intent in the docstring |
| `music.py` | Loops and stingers, written note by note |
| `generate.py` | Render, encode, verify, write the manifest |

## Format choice
**MP3** (LAME via ffmpeg), 44.1 kHz: SFX mono 64 kbps, music joint stereo 96 kbps. MP3 is the
one compressed format every target browser can decode with Web Audio, including older iOS
Safari. Encoder padding is handled in two ways:
- **one-shots**: the runtime skips the leading near-silence of each decoded buffer, so taps
  stay instant even on a decoder that keeps the encoder delay;
- **loops**: the file holds one period plus 0.25 s of the loop's own tail before it and its head
  after it, and the game loops the window `[0.25, 0.25 + length]` (from the manifest). The
  content is periodic across the whole padded region, so the window is seamless even if a
  decoder shifts the audio by a few milliseconds.

Loop tails (reverb, ringing notes) are rendered past the loop end and folded back onto the start,
so the first bar on repeat carries the tail of the last bar, just like a real repeat.

Budget: SFX about 285 KB, music about 1 MB. Nothing loads before the first tap.

## Design intent
Palette: a warm, toy-like miniature kitchen (spec section 5): wood, felt mallets, small bells,
ceramic, soft sizzles. Errors are gentle "bonks", never buzzers, because players hear them
dozens of times a level. Info-carrying sounds are short; the music stays well under them.

| Sound | Intent |
|---|---|
| `tap` | Every tap. A 50 ms dull wooden "tok", quiet, so it never fatigues |
| `took` / `placed` | Rising "bwip" to pick up, falling wooden "tuk" to put down: opposite gestures |
| `plated` | Ceramic clink on a soft thud |
| `trashed` / `trashed_burnt` | Air "fwump" into the bin, thud, lid rattle; burnt adds a charcoal crunch |
| `blocked` | Short muted wooden "bonk" (hands full, unreachable, ...) |
| `rejected` | Soft two-note "nuh-uh" on a felt reed, wrong dish at the hatch |
| `dash` | Quick airy whoosh (for the upcoming `dashed` event) |
| `sizzle_start` / `sizzle_loop` | Patty hits the grill "PSSHH", then a quiet seamless sizzle while it cooks |
| `fry_start` / `fry_loop` | Basket splash and bubbles, then seamless bubbling oil (fryer stations) |
| `cooked` | Golden window: bright glock "ding-ling" rising a fourth |
| `fry_done` | Wire-basket rattle, then a higher ding |
| `burnt` | Smoky "fsssh-poof" with a sad falling tone. Disappointed, not alarming |
| `chop_start` / `chopped` | Three quick knife chops; a final chop with a bright "shing" |
| `ticket_new` | Small service desk bell: an order arrives |
| `ticket_expired` | Soft muted-horn "wah-waaah": a customer walks out |
| `served_x1..x4` | Rising marimba+glock arpeggio; more notes, higher, louder and sparklier per multiplier |
| `coin` | Tip: coins tumbling into the jar |
| `perfect` | Perfect timing: fast pentatonic glock run with shimmer |
| `rush` | Rush hour starts: two-note toy whistle and tambourine |
| `count_tick` / `count_go` | Countdown woodblock + bell; GO bell chord |

| Music | Intent |
|---|---|
| `menu` | 92 BPM, C major. Felt keys, kalimba, soft bass, shaker. Relaxed, inviting |
| `play` | 116 BPM, G major. Island-strum ukulele, marimba hook, walking pluck bass, shaker and rim. Sunny street-food groove, not stressful |
| `play_combo` | Glock arpeggios + tambourine, sample-locked to `play`, faded in as the streak multiplier rises (the spec's "rising music") |
| `rush` | 140 BPM, same key and chords as `play`: octave bass, four-on-the-floor, brass stabs, ticking woodblock clock |
| `end_0..end_3` | Level-end stingers: a warm "aww" (not a fail buzzer), a friendly cadence, a bright arpeggio, a full fanfare |

Ideas not done yet: per-stop variations (Beach, Night Market, Festival) of the gameplay loop,
a generator hum for L8, fire crackle for L11, engine rumble for L12.
