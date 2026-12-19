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
3. **Image→video, motorboat drifting left, seed 73:** in LTX the boat does drift left, slowly (its bow moves about
   50 px across a 640 px frame, checked at frames 0, 36 and 72), with a steady shoreline. Wan adds water and
   background motion. (Corrected: an earlier version of this note said LTX barely moved here.)

## Recommendation for this machine

- **LTX-2.5 is the default engine.** At about 1.5 min per 3 s take it's the only one you can iterate with, it keeps the
  image intact and it includes audio. Use it for drafts, blocking, timing and anything text-driven.
- **Use Wan 2.2 only for image→video finals where motion matters.** It earns its ~18 min per clip on character
  performance from a still. Queue one overnight or as a final pass on an LTX-approved take with the
  "same-input counterpart" button. Don't use Wan text→video until item 1 below is fixed.
- **Hybrid:** use local LTX (or a still) to find the shot, approve it, then spend Wan time on that one take. Pay for
  cloud (OpenRouter) only when you need more than 3–5 s, resolution above 576×384, or motion neither local engine delivers.

## Open items (in priority order)

1. **Wan text→video is broken, and resolution isn't the main cause.** Tested 2026-12-19 11:23 at 704×480, 20 steps,
   seed 42, same prompt and flags (`../Dennis-LTX/claude-tests/wan-t2v-704x480/`). It took 1795 s (VAE decode 257 s)
   with a **43.3 GiB peak**, lower than 576×384 at 40 steps. The rainbow noise is gone, but there's still no coherent
   boat: the frame is washed out with horizontal banding and the shoreline pops in late (`results/wan-t2v-fix.png`).
   Image→video uses the same flags and works, so the likely culprit is text mode without an image anchor plus
   `--no-negative-prompt` at CFG 5. Wan normally ships a default negative prompt. **That prompt alone is not the fix:** Codex
   already ran the 576×384 lake take with it at 40 steps and it was still glitched. See "Wan retests" below. Native
   1280×704 remains untested.
2. **LTX image motion responds to the prompt.** The filing cabinet sketch below stayed still with a loose prompt and
   moved with an explicit one. More steps are not an option: the distilled schedule is fixed at 8+3, and a larger
   step count returns the same table. The cast still has not been retried with a stronger prompt.
3. **Unbenchmarked:** 4–5 s takes, square format, and every resolution above 576×384 on both engines.
4. **Mission scope still open:** interpolation (`finish_lab.py` exists, no measured output yet), depth camera moves
   and keyframe workflows.

## Checks run 2026-12-19 (on the Mac)

`npm run build` ✓ · `npm test` 54/54 ✓ · `python3 tests/local_lab.py` 6/6 ✓.
The Python tests use macOS-only `/usr/bin/time -l` and `st_birthtime`, so they fail on Linux. That's expected,
because the lab only targets macOS.

## Wan retests, text→video, seed 42, 73 frames

| Run | Steps | Wall time | Peak footprint | Result |
|---|---|---|---|---|
| 576×384, default negative prompt | 40 | 1111 s | 50.1 GiB | Boat readable, water and colour still glitched |
| 704×480, no negative prompt | 20 | 1796 s, overlapped another render | 43.3 GiB | Streaked water, boat cropped at the corner. Unusable |
| 1280×704, default negative prompt | 27 of 40 | Stopped at 4128 s | not recorded | **No video.** Memory guard stopped it |

The 1280×704 run averaged about 125 s per step for its first 20 steps. A second Claude session started the 704×480
run at 10:53:35 while it was still going. Steps then took about 228 s, and the guard stopped the native run at 11:19:32,
when memory pressure went critical as the 704×480 run reached its decode. So this does not show that 1280×704 is too
big for this Mac, and it does not show that it fixes the picture. Uncontended, 40 steps at 125 s is about 83 minutes
before decode. Both runs' times after 10:53 are contaminated.

## Filing cabinet sketch, local LTX, 576×384, 73 frames, 11 steps, seed 1994

| Pass | Take | Wall time | Result |
|---|---|---|---|
| Opening still (text→video, frame 0) | `take-20261219-112350-09e754` | 89.7 s | Used as the opening frame |
| Sketch, word for word | `take-20261219-112531-ef6a75` | 94.4 s | Rejected: cabinet stays down, lights stay on, audio averages −63 dB |
| Stronger motion prompt | `take-20261219-112721-7b1813` | 94.3 s | **Kept**: cabinet floats, lights cut at about 1.9 s, audio averages −19 dB |

Total 278.4 s of render time. The kept take rises well past three inches. Its audio was checked by level and
spectrogram, not by ear.
