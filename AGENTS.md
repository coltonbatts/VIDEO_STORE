# Video Store — notes for Codex

Read `~/Documents/Studio Ops/handoffs/video-store.md` first — it has the current state of the
working tree, the in-flight mission, and the checks. The current creative direction is in `mixes/README.md`. The earlier local lab brief is in
`~/Desktop/CommandCenter/Journal/2026-12-19.md`.

Do not reset the working tree: it contains uncommitted work (LTX-2.5 local lab, Wan 2.2 backend,
StyleGuide, benchmark harness).

Commands: `npm run dev` (http://127.0.0.1:4317, loopback), `npm test`, `npm run build`,
`python3 tests/local_lab.py`. Never POST to OpenRouter `/api/submit` or `/api/experiment`
(paid); one local render at a time. `../Dennis-LTX` and `../Wan-Lab` are sibling installs
used by absolute path — do not move them.

Commit prefixes: `[Codex]`. Commit only when Colton asks.
