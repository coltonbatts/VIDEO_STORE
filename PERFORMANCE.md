# Video Store performance · Foundation 07

The reference run used Node 22.22.2 and Playwright 1.59.1 with local Chrome at 1280 × 800. The baseline was the working tree after prompts 05 and 06, before prompt 07. Run `npm run benchmark` to measure the current checkout.

## Method

Each size is one quarter generated jobs, one quarter images with notes, one quarter imported videos and one quarter title renders. Every item has one membership and half have a second. The benchmark uses real SQLite rows and small, identical poster files. It does not decode movies or run inference.

- Fixture mode replays the two JSON snapshots in Chrome. The app shell, event stream and posters still use loopback. Server mode includes the Express and SQLite reads.
- Ready measures navigation to the full result count and first loaded poster. Collection selects the half-size group. Search enters “hall” in one input event, leaving one tenth of the full catalog. Interaction times include two animation frames. Each number is the median of three trials.
- Favorite measures seven individual HTTP writes to a generated job, excluding a subsequent browser refresh. Idle CPU is the median of three five-second server-only intervals after startup. macOS ps reports in 10 ms increments. A zero means below resolution. These short intervals exclude the new one-minute reconciliation pass.
- The browser also checks page order, focus, filter resets, hidden identity and the selected viewer across a favorite write. Synthetic timing varies with machine load and frame scheduling.

## Median milliseconds, before → after

| Assets | Mode | Ready | Collection | Search |
|---:|---|---:|---:|---:|
| 100 | fixture | 51 → 51 | 29 → 31 | 33 → 33 |
| 100 | server | 49 → 50 | 33 → 29 | 33 → 33 |
| 1,000 | fixture | 136 → 66 | 32 → 29 | 28 → 33 |
| 1,000 | server | 126 → 67 | 40 → 27 | 29 → 33 |
| 10,000 | fixture | 1138 → 138 | 937 → 25 | 840 → 33 |
| 10,000 | server | 1081 → 107 | 926 → 23 | 820 → 32 |

| Assets | Favorite | Idle CPU per 5 seconds |
|---:|---:|---:|
| 100 | 2.65 → 2.32 | 0 → 0 |
| 1,000 | 2.73 → 2.64 | 10 → 0 |
| 10,000 | 5.2 → 2.52 | 70 → 10 |

## What changed

With indexed memberships and memoized filtering alone, the 10,000-item server run took 168 ms to switch collections, but still took 1,125 ms to open and 71 ms to search. Paging at 120 cards bounds rendering and keeps the full catalog searchable.

The app still sends all metadata, filters text in memory and scans history for reconciliation and budget calculations. Compare and the image parent selector can still build large lists. The recovery benchmark disables the vault and local AI worker, so it cannot predict cue file I/O or inference throughput.
