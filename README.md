# Video Store

A private local workspace for short OpenRouter video experiments. Requires Node.js 22.13+ with built-in SQLite and npm. Tested on Node 22.22.2.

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
