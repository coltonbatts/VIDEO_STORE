# Video Store recovery

## Rehearse offline

Use Node 22.22.2 with dependencies already installed, FFmpeg with libx264, FFprobe and VCR with the Geist Pixel fonts. Run `npm run rehearse`. It creates temporary libraries, mocks generation, starts isolated app processes and removes the fixtures on exit. It takes no library argument. Expect three passing tests, including the cold copy, migration checks and a deliberately missing movie.

## What to keep

- **Authoritative** — `history.sqlite` holds the ledger, blind slots, reactions, memberships, reference metadata, title lineage, settings, manifests and PNG plates. Keep `media/` including original frames and prompt sidecars, `imports/` and `renders/`. Preserve filenames and relative paths. Keep `posters/` and generated JPEGs for convenience.
- **Rebuildable** — Posters and thumbnails can be regenerated from usable originals. Exclude `title-cache/`, `vibes.sqlite*` and `models/`. Preserve unknown files separately for review.
- **Machine-specific** — Leave out `.env`, keys, `commandcenter.txt`, vault files and local executable paths. Browser presets and preferences live outside the library. Treat backups as private.

## Recover to a fresh path

1. Finish writes and stop the source server before copying. Keep one untouched backup. Copy the files above as a unit, including any SQLite journal or WAL companions. Use independent files, never links. Restore to a new directory outside the checkout. Do not merge databases or point the viewer at your only backup.
2. Before opening the copy, compare relative filenames, SHA-256 hashes and table counts with the stopped source. On both databases run `sqlite3 -readonly "/path/to/history.sqlite" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'`. Expect only `ok`. Run `npm run check:library -- "/path/to/restored"` and review all findings. SQLite alone cannot detect a missing movie. Files without stored digests need the source hashes for comparison.
3. Run `npm run build`, then `npm run recovery -- "/path/to/restored"`. Open the printed loopback URL. This mode ignores credentials, provider access, vault settings and the search worker. **The copy is writable.** Startup can upgrade schema, recover job states and rebuild previews. If a newer schema is refused, use a compatible release. Never reset the version.
4. Play an original and a render, follow the frame to its parent, check reactions and collections, and save a test revision. Confirm its source is the clean original. Stop the viewer with Control-C. Recheck the copy and compare original media hashes. Discard test edits by starting again from the untouched backup. Reconnect services only after a separate decision.

## Interrupted movie publication

A verified download now leaves a temporary SHA-256 digest in its job before the MP4 is linked into the library. If the server stops between that link and the final database write, restart normally with the key configured. Pending jobs check the existing file first. An exact match completes locally, even if the provider download has expired. For a job already marked **download failed**, use **Retry download**.

Older jobs without a saved digest require a fresh verified download for comparison. A different file or a symlink is never adopted or overwritten. If the provider copy has expired and the job has no digest, preserve the MP4 and database together and check the unregistered files report. A new generation is a separate paid request.
