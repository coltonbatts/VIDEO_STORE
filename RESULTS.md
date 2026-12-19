# Local video lab: measured results (M1 Max, 64 GB)

Written 2026-12-19 by Claude, picking up from Codex. All numbers come from the nine takes in
`../Dennis-LTX/take-20261219-*` (each one's `lab.json` and `render.log`). Nothing was re-rendered for this note.
Comparison sheet: `results/ltx-vs-wan.png` (frames 0, 36 and 72 of each matched pair).

Machine: Mac Studio 2022, Apple M1 Max, 64 GiB unified memory, macOS 26.6.2, FFmpeg 8.1.
All takes: 576 × 384, 24 fps, 73 frames (3 s).

## Timing and memory

| Engine | Steps | Takes | Wall time | Peak footprint | Audio |
|---|---|---|---|---|---|
| LTX-2.5 (MLX, Dennis-LTX) | 11 | 6 (2 text, 4 image) | 91–102 s (mean ≈ 96 s) | 22.4–23.8 GiB | yes (AAC) |
| Wan 2.2 TI2V-5B Q8 (mlx-video) | 40 | 3 (1 text, 2 image) | 1005–1097 s (mean ≈ 1063 s) | 49.6–49.7 GiB | no |

- Wan takes about **11× as long** as LTX for the same 3 s clip, and peaks at **about 2× the memory**.
- On a 64 GiB machine, a Wan peak near 50 GiB leaves almost no headroom. Quit Premiere/AE/browsers before a Wan run.
- The peak footprint comes from `/usr/bin/time -l` and is the number that matters. The RSS column under-reports Wan (7.6 GiB).

## Side-by-side quality (three matched pairs: same prompt, seed and opening frame)

1. **Text→video, lake, seed 42:** LTX gives a clean, coherent shot. **Wan's output is broken**: smeared, glitched colour
   noise with a mangled boat. It can't be used, and it looks like an adapter or settings fault rather than the model's
   real quality (see open items).
2. **Image→video, cast still, seed 42:** both hold the composition. **LTX barely moves**: frames 0, 36 and 72 are
   nearly identical. **Wan has real performance motion** (head tilts, expression changes) with mild identity drift on
   the right-hand character.
3. **Image→video, motorboat drifting left, seed 73:** LTX is close to a still frame again. Wan adds water and camera
   motion, but the boat doesn't really drift left either. Neither follows the motion instruction well.

## Recommendation for this machine

- **LTX-2.5 is the default engine.** At about 1.5 min per 3 s take it's the only one you can iterate with, it keeps the
  image intact and it includes audio. Use it for drafts, blocking, timing and anything text-driven.
- **Use Wan 2.2 only for image→video finals where motion matters.** It earns its ~18 min per clip on character
  performance from a still. Queue one overnight or as a final pass on an LTX-approved take with the
  "same-input counterpart" button. Don't use Wan text→video until item 1 below is fixed.
- **Hybrid:** use local LTX (or a still) to find the shot, approve it, then spend Wan time on that one take. Pay for
  cloud (OpenRouter) only when you need more than 3–5 s, resolution above 576×384, or motion neither local engine delivers.

## Open items (in priority order)

1. **Wan text→video is broken.** Suspects: 576×384 is far from TI2V-5B's native ~1280×704 (likely the cause), the empty
   negative prompt, or VAE tiling seams. Next test: one Wan text take at 704×480 or the native size, 20 steps, same
   seed. This needs your go-ahead because peak memory will rise above 50 GiB.
2. **LTX motion is too weak in image mode.** Try a stronger motion prompt and more steps (11 → 20) on the cast still,
   then compare against Wan pair 2.
3. **Unbenchmarked:** 4–5 s takes, square format, and every resolution above 576×384 on both engines.
4. **Mission scope still open:** interpolation (`finish_lab.py` exists, no measured output yet), depth camera moves
   and keyframe workflows.

## Checks run 2026-12-19 (on the Mac)

`npm run build` ✓ · `npm test` 54/54 ✓ · `python3 tests/local_lab.py` 6/6 ✓.
The Python tests use macOS-only `/usr/bin/time -l` and `st_birthtime`, so they fail on Linux. That's expected,
because the lab only targets macOS.
