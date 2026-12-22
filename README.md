# Video Store

A private studio for surreal short films. Cut local footage together, build impossible objects in Blender, and bring the finished shots back to the Library.

[Mixing Room](http://127.0.0.1:4317/#mixing) · [Browse footage](http://127.0.0.1:4317/#library) · [Watch mixes](http://127.0.0.1:4317/#library/mixes) · [Studio guide and first shot](mixes/README.md)

## Requirements

Requires Node.js 22.13+ with built-in SQLite and npm. Tested on Node 22.22.2. Install FFmpeg with both `ffmpeg` and `ffprobe` on PATH before running tests or generating paid clips.

## Start on your Mac

Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [Video Store](http://127.0.0.1:4317). The start command builds the interface and starts the local server. Stop with Control-C. Restart after editing code or configuration.

Without a key the app uses the public video catalog and four bundled five-second landscape animations. Demo runs save your test settings against sample footage. They neither synthesize a new video nor send your prompts or images to a provider. If the catalog is unavailable, demo mode uses the bundled December 16, 2026 snapshot.

## Enable paid clips

1. Create a separate [OpenRouter key](https://openrouter.ai/settings/keys) for Video Store. Choose a **$20 monthly** cap or a **$50 lifetime** cap. Video Store keeps its $20 monthly budget with either option. Keep Hermes on its existing key. The two keys can still draw from the same account credits.
2. Copy `.env.example` to `.env` in this folder and put the new key after `VIDEO_LAB_KEY=`. Keep the file private. Never paste your key into a prompt. Restart the app. An exported VIDEO_LAB_KEY takes precedence over the file.
3. Choose **Text to video** or **Image to video**. For images, upload a JPEG, PNG or WebP up to 8 MB. Try Wan 3.0 at 480p and two seconds. Check the current estimate and remaining budget before confirming.
4. Use **Reuse** to copy a clip's inputs, change the model and review a second run. Changing models resets output settings to short, low-resolution defaults. Choose two saved clips under **Compare** and click **Play together**. Playback stops at the end of the shorter video.

## Spending and storage

- A paid run requires a verified capped key ($20 monthly or $50 lifetime at most), live supported pricing, and sufficient remaining budget. Estimates above $0.25 show a reminder without blocking the run. Confirmation expires after two minutes. Unknown pricing and unsupported inputs are unavailable. The estimate is not a guaranteed maximum charge. Provider rules, available credit and in-flight holds can cause rejection.
- The local ledger uses UTC calendar months. With a lifetime key it uses the larger of local spending and reported key usage this month. It checks the lower of the local allowance and OpenRouter's reported key allowance, minus open holds. This can temporarily understate remaining funds. Final reported costs replace estimates.
- New provider movies stream into private temporary files with a 256 MiB limit and a 60-second download deadline. Before publishing the original, Video Store probes the video track (15 seconds) and decodes it to the end (120 seconds). It checks available frame counts and compares decoded time with the longer of the track duration and provider duration in seconds (requested duration if unreported). It allows a shortfall of 10% up to half a second. A missing tool, invalid movie or save error leaves **Retry download** available and retains the charge or hold. Publication uses a same-filesystem hard link and never overwrites an existing original.
- A timeout never triggers automatic resubmission. Known pending jobs resume on server restart with the key configured. Keep the server running to download results before remote storage expires. **Retry download** only fetches an existing result. For unresolved charges, verify the final amount in [OpenRouter activity](https://openrouter.ai/activity) before using **Reconcile charge**. An interrupted submission without a job ID cannot be automatically recovered.
- The server binds to 127.0.0.1 and has no login. Use it only on a trusted Mac. Paid runs send your prompt, settings and any starting image through OpenRouter to the provider. The API key stays server-side. Keep the entire ignored `data/` folder private and backed up. It contains the SQLite history, original inputs and downloaded MP4 files. Sample favorites use browser storage.
- [OpenRouter video API](https://openrouter.ai/docs/guides/overview/multimodal/video-generation) and [key limits](https://openrouter.ai/docs/api/reference/limits).

## Verify locally

`npm test` uses simulated provider responses and temporary databases. `npm run build` type-checks and builds the browser bundle. Neither command submits a paid request.

## Experiments

1. Open **Experiment**. Write one prompt or choose **The Carpet Department**. Optionally add a shared first frame and a style preset. The six preset texts are editable and saved in this browser. Reset restores the original preset. Review shows the exact combined prompt.
2. Choose at least two models. The starter pair uses 2 seconds at 480p. If the selected models support a common duration and resolution, **Match all** picks the shortest and lowest shared settings. Models without supported pricing stay in the Models catalog.
3. **Review experiment** shows each estimate and the total. One confirmation authorizes one independent request per model. A partial failure can still incur charges on other jobs. Check experiment history before repeating an interrupted batch.
4. Results get randomized letters that survive reloads. Play together, heart favorites and choose **Reveal models** to see model names, costs and settings. This also makes clips visible in Library and Create. Hiding names again affects only the comparison view. Blind viewing is a UI preference, not a security boundary.
5. Find previous batches under **Experiment history**. After reveal, **Rerun in Create** copies the prompt, image and settings for a separate reviewed generation.

### After an interrupted experiment

After the price and budget recheck, Video Store saves the full approved lineup and randomized letters together before sending the first generation request. Open **Experiment history** to see how far it got. Restarting never submits new work.

- **Never sent** means the app stopped before that request began. Its reservation is released.
- **Submission uncertain** means the app began submission but saved no provider job ID. The request may have been accepted, even if the response never arrived. The estimate stays held. Check OpenRouter activity before repeating it. After reveal, use **View details → Reconcile charge** only when you know the final amount.
- **Pending** jobs with a saved polling URL resume status checks with the key configured. **Completed** clips stay saved.

**Use setup** copies the whole lineup, including successful requests. Choose the models you want to run again, review a fresh quote and confirm. Older experiments retain their recorded letters. Missing entries from older interrupted batches cannot be reconstructed.

### Repeat a blind test

Under **Experiment → Experiment history**, click **Use setup** beside a run. It loads a new draft with the exact combined prompt (including any original preset wording), starting image, model selection, durations, resolutions and aspect ratio. The original results and blind labels stay intact. Review recalculates current prices. Loading the setup costs nothing.

For a variation on **The Carpet Department**, change one detail in the scene while keeping the camera, models and clip settings fixed. Watch both versions before revealing. You can favorite both if each does something interesting.

## Creative Library

Install FFmpeg locally and make sure `ffmpeg` is on your PATH. This checkout connects to CommandCenter through the ignored file `data/commandcenter.txt`, containing the absolute vault folder on one line. Remove that setting and restart to disable future exports. The vault must contain its existing AGENT-GUIDE.md.

- Completed real clips get a midpoint JPEG. On startup and after completion, Video Store exports the prompt, preview, date and playback links to **Knowledge → Creative Library**. Experiments share one note with the original blind letters. Model identities and prices stay out of the export. Preview images are copied to Obsidian. MP4s stay in the project.
- **Save reaction** appends your words to local history and the linked note. Use Experiment history or Library to search by words in your reactions or prompts. Unrevealed experiments are searchable under Experiment history. No AI services are used for this step.
- This is a one-way export. Personal edits in Obsidian stay in Obsidian. Keep the note names and hidden identifier comments intact so new reactions find their notes. Back up both the vault and the project's data folder.
- Comparison and playback links use the running local app. The original MP4 links use absolute paths on this Mac. Moving the checkout can break these links. The CommandCenter shortcut uses Obsidian’s vault name.

## Local vibe search

Open [Library → Vibe search](http://127.0.0.1:4317/#vibes) while Video Store is running. This direct link loads the library without checking an OpenRouter key or refreshing the generation catalog. Search is local, independent of generation credits, and available with no API key. The generation screens still use OpenRouter.

- On a fresh checkout, run `npm ci`, install FFmpeg, then run `npm run setup:vibes` once with internet access. The setup downloads pinned [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32) and [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) assets (about 184 MiB) to the ignored data/models folder and verifies the ONNX checksums. Start or restart with `npm run dev`.
- Describe a scene, texture or mood in English. Results are ranked neighbors. The closest available clip can still be unrelated. **More like this** uses only visual similarity. **Keywords** retains literal prompt and reaction matching.
- A separate CPU worker samples 3–7 frames per completed real video. It compares visual features to your query and combines them with text similarity from prompts, experiment names, reactions and optional clip cues. It does not analyze audio or describe continuous movement. Demo footage is excluded. Blind results use letters without showing prices or generation models.
- To add a cue in the linked Markdown note, use a line like `- [[#Clip A|Clip A]] — Reminds me of a rainy school morning`. For a standalone clip use `- [[#Clip|Clip]] — …`. Only matching lines in Video Store's own linked notes are used. Arbitrary vault text and journal entries are outside the index. Personal reactions can also be saved directly in the app.
- Keep data/vibes.sqlite private. It caches vectors and fingerprints. Queries are not persisted. The cache can be regenerated from the local library by stopping the app, moving that cache file aside and restarting. No re-generation or paid calls are needed. New clips and reaction edits are indexed in the background.

## Saved prompts

Every real generation stores its submitted prompt in local SQLite history, including any applied style text. After download Video Store also writes a matching `<clip-id>.prompt.txt` beside each `<clip-id>.mp4` in `data/media/`. Missing copies are filled in at startup. Existing text files are left alone. Back up the entire `data/` directory to keep your library, settings and original inputs together.

In **Library**, expand **Prompt** to read it or click **Copy prompt** to copy the complete text even while collapsed. This copies only the text. For an image-based run, use **Reuse** or **Use setup** to bring along the original frame and settings. Copying never starts a generation.

Choose **Try in Experiment** on a Library video to start a fresh comparison with only the saved prompt. Embedded preset wording is preserved. No starting image, model identity or source settings are copied, and the Create draft stays intact.

## Bellweather, 1992

Open **Create → Bellweather, 1992** to browse 14 scenes. Load a scene and the editable **Something Is Off — 1992** preset with current settings, or replace the draft with a text-only Seedance 2.0 setup (4:3, 720p, eight seconds, audio on). **Compare three models** preserves the Create draft and opens a blind experiment with Seedance 2.0, Veo 3.1 and Wan 3.0 at 16:9, their shared landscape format. All options stop before review.

[Seedance 2.0](https://openrouter.ai/bytedance/seedance-2.0) text estimates use [BytePlus native output dimensions](https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api) × (24 frames per second × seconds + 1 starting frame) ÷ 1024, rounded up to whole output tokens and multiplied by the applicable token rate. For example, a 480p square four-second clip uses 640 × 640 × 97 ÷ 1024 = 38,800 tokens. At $7 per million tokens that costs $0.2716. Unsupported dimensions (including 9:21) or unknown rates disable the setup. Final charges can differ.

## Compare

**Library videos** includes generated clips, imported movies and finished renders. Open a finished render in Store and choose **Compare with original** to put its clean source on the left and the revision on the right. Stills stay in Catalog. **Samples & demos** keeps bundled footage and saved demo runs separate. If playback fails, replace the affected side or check the original in Store.

Find a take by thumbnail, prompt, experiment name, model or reaction. Choose **L** or **R** on its row to replace the left or right video. **Same prompt** matches the left clip. Use the heart to filter favorites. Blind experiment takes keep their original letters and hide their models and costs until revealed in Experiment.

**Play together** starts or resumes both videos. Use the rewind button to restart or the arrows to swap sides. Your selected library pair stays selected while switching tabs inside Video Store. Reloading starts a new selection.

## Store catalog

The app opens in Store. Install FFmpeg and FFprobe on PATH for imports and media tests. Drop files onto the catalog or click **Import**. JPEG, PNG and WebP are limited to 8 MiB, H.264 MP4/MOV and VP8/VP9/AV1 WebM to 2 GiB. Decode support depends on your browser. Identical imports reuse the first copy and filename.

Open a poster to watch, read generation details, or check collections. Create a collection here to add the open asset. Creating one in the toolbar selects it for subsequent imports. Use the heart to favorite. **Use in Create** or **Use in Experiment** sends the original still to the chosen draft. Save or reset reference edits first. Replacing an existing frame requires confirmation. Neither action submits a run.

The earlier Library tools live under **Store → Vibe search** and **Keywords**, including demo history, prompt reuse and reactions. See [Architecture and roadmap](ARCHITECTURE.md) for storage and backup details.

### Check and repair the archive

Run `npm run check:library` from the project directory to inspect `data/`. To check a disposable copy and save just the JSON, use `npm run --silent check:library -- "/path/to/copied/data" > report.json`. Choose a quiet copy for consistent results. A scan during an upload can see temporary files.

The command opens the existing history database read-only. It never starts the server, contacts a provider, connects to a vault or repairs files. It checks imports, renders, media, posters, root download parts, collection links, image ancestry, title sources, revisions and embedded PNG plates. Preview caches, models and personal notes are outside its scope.

- **Confirmed problems** include missing originals or posters, SHA-256 or size mismatches, broken links and invalid title plates. Exit code 1 indicates a problem or command failure. Check stderr if no report was produced.
- **Evidence limits** appear separately. `verified` lists matching hashes. `noDigest` includes generated movies, renders and older frames without recorded hashes. `unverified` flags unreadable or ambiguous records and paths (exit 2 if there are no confirmed problems). `unregistered` lists files to investigate, including possible interrupted work. The checker never deletes them. Exit 0 can still include files without hashes or registration.
- The scan checks plate dimensions, PNG structure and chunk checksums. It does not play every movie or verify the visual contents of posters. Older titles without typography need no plate.

To restore a missing **import**, select the same bytes in **Store → Import**, then choose **Restore original**. Cancel leaves the file missing. The server checks the SHA-256 again and publishes only into an empty path. The original ID, name, time, favorite, notes, lineage and collections stay intact. If the upload is interrupted, reimport to check whether it finished. Different bytes imported normally become a separate asset. Investigate conflicts and unregistered files against a backup before moving anything.

For a missing poster, open the asset and choose **Regenerate missing poster**. Imported originals must match their digest. For renders and generated movies the repair checks available size data and decodes the video first. This cannot establish historical byte identity without a hash. Existing posters are never replaced. Run the check again after repair.

## Midjourney references

Download your stills and import them in Store. Open an image, choose **Midjourney** as Source, paste the full prompt with parameters, add notes and save. Search by prompt or notes, or choose **Midjourney** in the media filter. Source is set individually. Copy prompt preserves the original text. The image prompt stays with the still.

Open the variation and choose **Use in Experiment**. Write motion in Shared prompt. Experiment keeps its name, prompt, frame, style, model choices and settings in memory across tab changes until reload. Remove unavailable models or adjust incompatible settings before reviewing. Check the shared frame and costs in **Review experiment**. Confirm only when ready. After both videos finish, open Compare and select the blind takes by letter. Open either take in Store to follow its first frame and parent.

Drop downloaded variations into the open image viewer or choose **Import variations**. Existing duplicates keep their current links. To connect an existing still, open it and set **Variation of**. Choose **Standalone image** to detach. Click the lineage thumbnails to follow ancestors, siblings, variations and generated takes. Each reference keeps independent metadata. No Midjourney connection or automated generation is involved.

## Titles Studio

Open a generated or imported video in Store and choose **Add titles**. Enter one line (up to 60 characters), choose Feature, Editorial, Festival, Documentary, Archive or Night shift, then adjust the typeface, color, shadow, alignment and vertical placement. Size and vertical position use a percentage of frame height. Tracking is a percentage of font size. Long lines automatically shrink to fit. Set in, out and independent fade times in seconds. Zero fade makes a hard cut. Allow at least 0.4 seconds. **Render preview** runs the local renderer. Check the fade and framing, especially for long text. **Save to Store** registers the exact preview as a new MP4 under **Finished renders**. **Edit titles** starts a new version from clean footage. The lineage strip opens the footage and prior versions. Only saved versions retain settings.

Scrub the title strip or click the monitor to play. Toggle the 5% action and 10% title guides with **Safe areas**. Guides never export. Live timing approximates the rendered frames. Use Chrome on macOS for the tested fonts and tracking. Geist Pixel Line and Square use the local fonts under ~/.vcr/VCR/assets/fonts/geist_pixel.

Requires VCR with its Geist Pixel bundle, FFmpeg with libx264 and FFprobe. Set VCR_BIN to an absolute executable path to override ~/.local/bin/vcr or PATH. Tested with VCR 0.1.2. Use unrotated SDR, even dimensions up to 2,073,600 pixels, 12–60 fps and at most 30 seconds. Prefer constant frame rates. AAC-only audio streams are copied. Other audio configurations are encoded to AAC. Silent clips stay silent. Preview tokens last 30 minutes or until restart. One render runs at a time. The integration test runs when VCR_BIN is set or the default local binary exists.

## Backup and recovery

Run `npm run rehearse` for a complete offline rehearsal with disposable data, FFmpeg, FFprobe and VCR. The [recovery runbook](RECOVERY.md) covers private backups, verification and the separate offline viewer. Use this version of the code for those commands. The earlier checkpoint predates them.

## Phase 4 checkpoint on another Mac

Use Node 22.22.2, npm, Git and FFmpeg with FFprobe on PATH. Install VCR separately for title renders (see Titles Studio below). For the exact checkpoint and a new branch for your work, run

```sh
git clone https://github.com/coltonbatts/VIDEO_STORE.git
cd VIDEO_STORE
git switch -c work/titles checkpoint-phase-4
npm ci
npm run build
npm test
npm run dev
```

For ongoing development, branch from the latest master instead. Use distinct branch names for parallel changes. Push commits before switching machines.

Git carries code and bundled samples. Follow the [recovery runbook](RECOVERY.md) to transfer a private library. Keep a backup and one active writer. Independent SQLite libraries do not merge through Git. Never commit your library or API key.

## Catalog performance

Catalog shows 120 cards per page. Search, collections, favorites and media filters apply to the whole list. Change a filter to start on page one. A favorite update keeps the current page when possible.

Run `npm run benchmark` after `npm ci` with local Chrome, FFmpeg and Node 22. The benchmark builds the client and runs disposable recovery servers on random loopback ports. Allow about 90 seconds. No key, vault, external provider or private media is needed. See [performance results and limits](PERFORMANCE.md).

## Local LTX-2.5

Open [Create](http://127.0.0.1:4317/#create). Local is selected by default. Choose text or an initial image, set duration and click **Generate locally**. The renderer runs offline and continues after the tab closes. OpenRouter retains its separate review flow.

This Mac uses Homebrew Python 3, sips, caffeinate and the sibling Dennis-LTX folder with model, runtime/.venv and monitor/monitor.py. Keep these in place. The optional standalone monitor runs on port 4318. Create polls logs directly and works without that server. Rendering is disabled in recovery.

Each job keeps prompt.txt, run.sh, render.log, optional opening.png and output.mp4 under Dennis-LTX/take-*. One local job runs at a time. Short clips use 576 × 384 or 576 square at 24 fps. LTX clips up to seven seconds can also use 1024 × 576. On this M1 Max an eight-second test took about 7.5 minutes and 28 GB at that size. **Timed lines** gives each row an equal share of the clip and works with LTX only. Name the speaker in each row and keep the setting, people and props in the main prompt. Longer presets reduce resolution to fit memory, down to 384 × 256 at 18 fps for two minutes. Times shown are current-pass estimates. After completion select a take to preview, download or **Save to Store** as an import.

### Experimental local queue

Create defaults to a three-second landscape shot. Choose a fixed seed to compare runs. Compare two saved takes before importing. Restart both mutes the players and starts together, with independent controls thereafter. Use Save to Store on the primary take for persistent archive comparison and Titles. Paid OpenRouter generation stays separate. No spend or automatic fallback occurs in the local worker.

Run from VIDEO_STORE with Homebrew Python. Export existing records without launching work with `python3 bench_local.py > takes.csv`. Run `python3 tests/local_lab.py` for isolated queue tests. These examples start new local jobs or make a new output directory.

```sh
python3 bench_local.py --prompt 'A rowboat rocks on a quiet lake.' --seed 42 --runs 2 > lake.csv
python3 bench_local.py --prompt 'A rowboat rocks on a quiet lake.' --seed 42 --image opening.png > guided.csv
../Dennis-LTX/runtime/.venv/bin/python finish_lab.py take.mp4 opening.png finish-trial
```

Use a new CSV filename each time. The finishing test expects a 73-frame, 576 × 384, 24 fps source. Optional --depth accepts an aligned white-near map. The default depth gradient is tuned for foreground subjects at the sides. Changing the seed, prompt or composition creates a new comparison. Trials include FFmpeg validation in wall time. Process peak comes from macOS time -l when available and does not measure total system memory. Run records contain prompt and image locally. Use the queue to cancel even if the terminal closes.

Queue metadata lives alongside each take in lab.json. Preparing a new request checks the installed manifest's file sizes, CLI, FFmpeg, architecture, RAM, disk and pressure. The 64 GiB and 12 GiB free limits are conservative local defaults. They do not predict a guaranteed fit. Eight waiting jobs maximum. A detached worker holds a file lock, checks other LTX CLI jobs and processes FIFO. The Create status poll wakes waiting jobs after contention, reboot or pressure relief. A lost active worker becomes Interrupted after the renderer exits. Retry makes a separate folder with the same inputs. No partial is served. Check render.log, error.txt and partial.mp4 if a job fails. run.sh is an argument record only. Protect these folders as private source media. Include Dennis-LTX/take-* separately in backups. Store imports alone do not preserve queue settings.

### Wan 2.2 TI2V-5B Q8

Choose **Create → LTX / Wan → Local model**. Wan is silent and uses 24 fps, 3–5 seconds, 20 preview or 40 standard steps, CFG 5, UniPC and an empty negative prompt. Use the same-input button on a short saved take to queue its counterpart with the original prompt, seed, geometry and stored PNG. The matched Wan profile uses 40 steps. Both engines share the existing local worker, output folders and cancellation. OpenRouter is separate. Select two takes and restart both muted.

The sibling Wan-Lab directory contains the standalone Python 3.12 venv, requirements.lock, runtime (Blaizzy/mlx-video 87db56a51758fefb748a359b90a5283bb8ba4837), model (Anes1032/Wan2.2-TI2V-5B-mlx-q8 9624723c94ddf509832555c45e223a035baa7d1c) and isolated UMT5 tokenizer cache. Keep the manifest and verified.log with it. The fast preflight checks the verification record and sizes. For a fresh content check run python3 verify.py inside Wan-Lab. No online weight retrieval occurs during rendering. The original monitor on 4318 only understands LTX stages. Use Create for Wan progress.

Run the same command twice with --engine wan and --engine ltx for a CLI comparison. For example, from VIDEO_STORE run `python3 bench_local.py --engine wan --steps 40 --image opening.png --prompt 'A boat rocks gently on a lake.' --seed 42`. The generation column measures the renderer process. Wall includes validation. peakGiB and rssGiB report macOS process footprint and maximum RSS, which overlap. Legacy take rows may have missing counters.

M1 Max trials at 576 × 384 and 73 frames showed peak process footprints near 50 GiB for Wan. Start there. The 4 s, 5 s and square options are unbenchmarked and may substantially increase memory demand. The first Wan lake take used automatic VAE tiling. The current adapter requests aggressive tiling (256 px, 32 frames) following high decode pressure. Repeat on that first take uses the current tiling settings. The renderer argument record in each run.sh preserves the original flags.
