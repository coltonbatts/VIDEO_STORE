# Video Store • December 2026

A private archive that opens directly on the work. The interface is white, near-black and gray, so the footage carries the color. Red marks errors and amber marks spending warnings. One slim header holds the sections and budget. Show footage uncropped, use near-black for selections and main buttons, and open a larger native player on demand. style.css holds the shared tokens and controls and loads first; each section refines them in its own stylesheet. The Titles editor stays dark. public/hall.svg, the old header illustration, is unused. The Models page is the exception on color: each company gets its own panel. Names, colors and logo sizes are in brands.ts, artwork in public/brands. A company missing from brands.ts falls back to a gray panel with its catalog id. The catalog shows real media only. Blind takes keep their letter until reveal. Search excludes hidden model names and the viewer withholds cost.

## Current boundary

React and Vite use the same Express process on loopback. Store.tsx combines the existing history stream and an archive snapshot. Catalog browsing does not require provider discovery. Create and Experiment retain the review, cost and submission paths. Store and Compare use assets.ts to join history and archive snapshots by stable ID. Compare selects playable entries and keeps demos separate. Titles reference their clean source and inherit its blind label without copying model, charge or prompt. Semantic search and note export still operate on lab clips.

Follow [Recovery](RECOVERY.md) for a stopped-server copy and offline rehearsal. The lab and archive both open history through history.ts. It checks SQLite user_version read-only before opening for writes, then rechecks inside an immediate transaction. Version 0 is the original unversioned layout. Version 1 adds missing tables and the image parent index, verifies required columns and commits the version with the schema. Unsupported versions fail before job recovery or media setup. The standalone checker stays read-only and never runs migrations.

- history.sqlite jobs remains authoritative for generated UUIDs, settings, cost, reactions and favorites. data/media retains generated MP4s, prompt sidecars, source frames and midpoint JPEGs. The existing memory sync and vibes worker remain separate from imports.
- archive.ts transactionally adds imports, collections and members on startup. An import ID is its SHA-256 digest. A member references a digest or job UUID, checked on insertion. Collections share media. No job rewrite or schema conversion is needed. Older code can ignore the added tables. Keep them and their files when rolling back.
- One raw upload at a time streams into a temporary file. FFprobe checks the expected demuxer, dimensions and codec. FFmpeg decodes a poster before publication. Exclusive links publish originals under data/imports and JPEGs under data/posters before SQLite registration. The server resolves registered IDs only and supports byte ranges. Interrupted processes can leave unregistered files. Inspect before cleanup. The standalone read-only checker in library.ts has no startup or migration hooks. Matching imports restore only with explicit confirmation bound to the SHA-256 ID. Poster repairs publish by exclusive link from private staging. See the README for scan coverage and evidence limits.
- For new image runs the lab saves frameHash alongside its existing independent frame snapshot. Exact byte matches connect imports and takes in either direction. No historical backfill or similarity inference. Edited images will need explicit parent links.

## Next steps

1. Add optional source, prompt and notes to imported stills. Carry parent IDs through crop variants. Add poster repair and page large catalogs before scaling beyond the current in-memory search.
2. Prove one title over one clip. Keep VCR independent. Its README flags unsupported video layers. Follow its AGENTS prompt gate before authoring a manifest. The installed vcr render command advertises ProRes 4444. Local FFmpeg has overlay, prores_ks and libx264. Test alpha edges, color, source cadence, audio and cancellation against real output before building controls. Store immutable composition versions, source links and new renders separately.
3. Expand verified treatments into Titles, then add playlist screening and ordered, trimmed sequence references. Keep originals immutable throughout.

## Phase 2 • reference images

The additive image_details table stores the current source, prompt, notes, optional parent import ID and revision. The API checks image types, rejects circular ancestry via a recursive SQLite query and rejects stale revisions. New variation links and import rows commit together. The viewer follows explicit single-parent image relationships and exact frame hashes for video. Updating metadata never edits source bytes or job prompts. There is no metadata version history or automatic source inference. The next step is a single VCR overlay proof.

## Phase 3 • title render proof

TitleEditor.tsx requests a full resolution preview. titles.ts resolves an existing asset by ID and probes the source. It writes JSON-compatible YAML in an isolated cache directory, validates with vcr check and renders a software ProRes 4444 transparent layer. The opacity expression uses frame indices. FFmpeg retimes that layer to the source rate, offsets it to the in point and composites straight alpha over the original video. The server checks dimensions, duration, available frame counts and audio stream count before returning a preview token. Aborting the preview signals the running subprocess.

On save, exclusive links publish the MP4 in data/renders and a JPEG in data/posters. A single SQLite transaction records the render in imports with a UUID and stores its source ID, prior render ID, settings, VCR manifest and renderer metadata in titles. Revisions always resolve the clean source. Image ancestry follows the source job's frameHash and image_details chain. Preserve data/renders in backups. data/title-cache is disposable while stopped. Interrupted previews may leave cache files. VCR remains an independent executable. Next test more typography, safe areas and timing controls before expanding the editor.

## Phase 4 • Titles Studio

Store passes both the selected render and the original media URL into TitleEditor. The editor monitors the clean original. Canvas 2D draws a transparent, source-resolution PNG after font loading. CSS guides and the live opacity envelope are separate. The server checks dimensions, PNG header, treatment and timing. A fixed relative image path in a private job folder supplies the lettering to VCR. VCR applies frame-based fades. FFmpeg and the preview/save boundary are unchanged.

The additive title_plates table stores the PNG in the same transaction as each new render. Typography is part of titles.settings. Phase 3 records remain readable and use the old native text path for requests without typography. Opening an older treatment in Studio maps it to editable canvas settings. Font metrics can differ when rendering a revision. Saved movies remain intact.

## Reference handoff

Store verifies the original still against its import digest before passing its unchanged bytes to Create or Experiment. Each destination owns its own motion draft. Experiment mirrors editable fields in App memory for tab navigation. Review tokens stay inside their mounted form. The existing experiment endpoint supplies the shared image to each job, and frameHash links saved takes back to the exact variation without a new schema or provider integration.

## Catalog and background work

Store indexes collection membership by collection ID and memoizes the merged list. It paginates after filtering. The viewer and lineage still resolve stable IDs against the full catalog. History and archive endpoints still return complete snapshots.

The single server rebuilds its pending ID set from SQLite on startup and updates it after job writes. Each five-second poll looks up just those IDs. A separate history pass runs at startup, after saves and every minute to retry exports and pick up edited note cues. Overlapping requests share a follow-up pass. The serial Vibe worker keeps queued updates by clip ID. Append-only reaction counts prevent a late older snapshot from displacing a newer reaction, while equal counts still permit cue edits.

## Local laboratory

Create → local.ts → local.py → sibling Dennis-LTX. The existing loopback and JSON guards apply. Recovery mode excludes these routes. A short .create.lock serializes job transitions and a .lab-worker lease covers offline inference. Monitored legacy jobs stay read-only. Only the active worker signals its own subprocess group, on a cancellation file. FFmpeg checks audio/video decode and FFprobe verifies geometry and frame count before publication. Interrupted takes require explicit retry. Saved takes stay outside history.sqlite until a user imports the bytes through the archive route. No provider credentials or API calls are required by the Python scripts. Command-line benchmarking and the UI share queue state. The finishing suite is a separate offline CLI.

Wan is an offline adapter in wan_backend.py. It supplies an allowlisted command and private cache paths for the shared Python worker. lab.json persists engine and steps. Legacy rows default to LTX. Both backends require full decode, frame rate, geometry and frame count checks. Audio is mandatory only for LTX. Wan parses Diffusion lines from its own log, without modifying the sibling LTX monitor. Counterpart requests resolve saved source IDs locally. No arbitrary command, path, model URL or provider call is accepted.
