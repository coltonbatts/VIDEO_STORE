// Runs in a separate process without the server's API credentials.
import {
  env,
  AutoTokenizer,
  AutoProcessor,
  CLIPVisionModelWithProjection,
  CLIPTextModelWithProjection,
  pipeline,
  RawImage,
} from "@huggingface/transformers";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { statSync } from "node:fs";
const run = promisify(execFile);
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = resolve("data/models") + "/";
env.useFSCache = false;
// No HTTP fallback, even if a future model loader tries to download a file.
globalThis.fetch = async () => {
  throw Error("Network disabled in local search");
};
const clip = "Xenova/clip-vit-base-patch32";
const opts = {
  dtype: "q8",
  device: "cpu",
  local_files_only: true,
  session_options: { intraOpNumThreads: 3, interOpNumThreads: 1 },
};
const [processor, tokenizer, imageModel, textModel, sentence] =
  await Promise.all([
    AutoProcessor.from_pretrained(clip, opts),
    AutoTokenizer.from_pretrained(clip, opts),
    CLIPVisionModelWithProjection.from_pretrained(clip, opts),
    CLIPTextModelWithProjection.from_pretrained(clip, opts),
    pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", opts),
  ]);
const db = new DatabaseSync("data/vibes.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS vectors (id TEXT PRIMARY KEY, stamp TEXT, frames TEXT, fingerprint TEXT, words TEXT)",
);
const cache = new Map();
function unit(vec) {
  const norm = Math.hypot(...vec);
  if (!norm) throw Error("Empty embedding");
  return vec.map((n) => n / norm);
}
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
async function words(text) {
  return (
    await sentence(text, { pooling: "mean", normalize: true })
  ).tolist()[0];
}
async function visual(text) {
  const tokens = tokenizer(text, { truncation: true, max_length: 77 });
  return unit((await textModel(tokens)).text_embeds.tolist()[0]);
}
async function frames(path, seconds) {
  const vectors = [];
  const count = Math.min(7, Math.max(3, Math.ceil(seconds / 3)));
  for (let i = 0; i < count; i++) {
    const time = (seconds * (i + 0.5)) / count;
    const { stdout } = await run(
      "ffmpeg",
      [
        "-nostdin",
        "-loglevel",
        "error",
        "-ss",
        String(time),
        "-i",
        path,
        "-frames:v",
        "1",
        "-vf",
        "scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=gray",
        "-f",
        "image2pipe",
        "-vcodec",
        "png",
        "-",
      ],
      { encoding: "buffer", timeout: 15000 },
    );
    if (!stdout.length) continue;
    const image = await RawImage.fromBlob(
      new Blob([stdout], { type: "image/png" }),
    );
    const inputs = await processor(image);
    vectors.push(unit((await imageModel(inputs)).image_embeds.tolist()[0]));
  }
  if (!vectors.length) throw Error("No readable frames");
  return vectors;
}
async function index({ id, duration, prompt, name, reactions, cues = [] }) {
  if (!/^[a-f0-9-]+$/.test(id)) throw Error("Invalid clip");
  const path = resolve("data/media", id + ".mp4");
  const stat = statSync(path);
  const stamp = ["v1", stat.size, stat.mtimeMs, duration].join("-");
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([prompt, name, reactions, cues]))
    .digest("hex");
  const old = db.prepare("SELECT * FROM vectors WHERE id=?").get(id);
  const shots =
    old?.stamp === stamp
      ? JSON.parse(old.frames)
      : await frames(path, duration);
  const notes =
    old?.fingerprint === fingerprint
      ? JSON.parse(old.words)
      : await Promise.all(
          [name + " " + prompt, ...reactions, ...cues].map(words),
        );
  if (old?.stamp !== stamp || old?.fingerprint !== fingerprint)
    db.prepare("INSERT OR REPLACE INTO vectors VALUES(?,?,?,?,?)").run(
      id,
      stamp,
      JSON.stringify(shots),
      fingerprint,
      JSON.stringify(notes),
    );
  cache.set(id, { shots, notes, count: reactions.length });
}
async function search({ query, similar }) {
  if (similar && !cache.has(similar)) throw Error("Missing reference clip");
  const ref = similar ? cache.get(similar).shots : null;
  const picture = ref ? null : await visual(query);
  const meaning = ref ? null : await words(query);
  const results = [];
  for (const [id, { shots, notes, count }] of cache) {
    if (id === similar) continue;
    const scores = shots.map((s) =>
      picture ? dot(s, picture) : Math.max(...ref.map((r) => dot(s, r))),
    );
    const scene =
      (0.65 * scores.reduce((a, b) => a + b, 0)) / scores.length +
      0.35 * Math.max(...scores);
    const prompt = meaning ? dot(meaning, notes[0]) : 0;
    const reaction = meaning
      ? Math.max(0, ...notes.slice(1, 1 + count).map((v) => dot(meaning, v)))
      : 0;
    const cue = meaning
      ? Math.max(0, ...notes.slice(1 + count).map((v) => dot(meaning, v)))
      : 0;
    // CLIP and MiniLM have different cosine ranges. Combine relevance, not probabilities.
    const score = ref
      ? scene
      : scene +
        0.11 * Math.max(0, prompt) +
        Math.max(0.2 * reaction, 0.16 * cue);
    results.push({ id, score, scene, prompt, reaction, cue });
  }
  return results.sort((a, b) => b.score - a.score);
}
process.on("message", async (message) => {
  try {
    if (message.type === "index") {
      await index(message.clip);
      process.send({ ok: true });
    } else process.send({ ok: true, results: await search(message) });
  } catch (e) {
    console.error("Local search operation failed:", e.name);
    process.send({ ok: false });
  }
});
process.send({ ready: true });
process.on("disconnect", () => process.exit(0));
