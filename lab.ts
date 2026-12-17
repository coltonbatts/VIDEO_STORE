import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { pipeline } from "node:stream/promises";
import { openHistory } from "./history.ts";
import {
  mkdirSync,
  writeFileSync,
  linkSync,
  unlinkSync,
  openSync,
  createWriteStream,
} from "node:fs";
import { randomUUID, randomInt, createHash } from "node:crypto";
import { budget, price, type Draft, type Clip, type Model } from "./shared.ts";
import offline from "./catalog.json" with { type: "json" };
const base = "https://openrouter.ai/api/v1";
type Job = Clip & { poll?: string };
const run = promisify(execFile);
const maxBytes = 256 * 1024 * 1024;
const downloadFailed = "Retry the download without generating again.";

async function verifyMovie(file: string, expected: number) {
  // Force the MP4 demuxer so a playlist or standalone image cannot pass as a movie.
  const input = [
    "-v",
    "error",
    "-protocol_whitelist",
    "file",
    "-f",
    "mov",
    "-i",
    file,
  ];
  const probe = await run(
    "ffprobe",
    [
      ...input,
      "-select_streams",
      "V:0",
      "-show_entries",
      "stream=width,height,duration,nb_frames",
      "-of",
      "json",
    ],
    { timeout: 15000, killSignal: "SIGKILL" },
  );
  const stream = JSON.parse(probe.stdout).streams?.[0];
  if (!(stream?.width > 0 && stream.height > 0)) throw Error("Missing video");

  // Decode to EOF without duplicating frames to fill gaps.
  const decoded = await run(
    "ffmpeg",
    [
      "-nostdin",
      "-xerror",
      "-err_detect",
      "explode",
      ...input,
      "-map",
      "0:V:0",
      "-fps_mode",
      "passthrough",
      "-stats_period",
      "120",
      "-progress",
      "pipe:1",
      "-f",
      "null",
      "-",
    ],
    { timeout: 120000, killSignal: "SIGKILL" },
  );
  const progress = Object.fromEntries(
    decoded.stdout
      .trim()
      .split("\n")
      .map((line) => line.split("=")),
  );
  const frames = Number(progress.frame);
  const seconds = Number(progress.out_time_us) / 1e6;
  const target = Math.max(expected, Number(stream.duration) || 0);
  if (
    decoded.stderr ||
    !(frames > 0) ||
    frames < Number(stream.nb_frames) ||
    !(seconds >= target - Math.min(0.5, target * 0.1))
  )
    throw Error("Incomplete video");
}

async function publishMovie(
  dir: string,
  job: Job,
  res: Response,
  signal: AbortSignal,
  reportedDuration: unknown,
) {
  if (
    res.status !== 200 ||
    !res.body ||
    Number(res.headers.get("content-length")) > maxBytes
  ) {
    await res.body?.cancel();
    throw Error("Invalid download");
  }
  const temp = dir + "/" + randomUUID() + ".part";
  const fd = openSync(temp, "wx", 0o600);
  try {
    await pipeline(
      Readable.fromWeb(res.body as ReadableStream<Uint8Array>),
      async function* (chunks) {
        let size = 0;
        for await (const chunk of chunks) {
          size += chunk.byteLength;
          if (size > maxBytes) throw Error("Movie too large");
          yield chunk;
        }
      },
      createWriteStream(temp, { fd }),
      { signal },
    );
    const expected =
      typeof reportedDuration === "number" &&
      Number.isFinite(reportedDuration) &&
      reportedDuration > 0
        ? reportedDuration
        : job.duration;
    await verifyMovie(temp, expected);
    const path = "/media/" + job.id + ".mp4";
    // Atomic, same filesystem, and never replace an existing original.
    linkSync(temp, dir + path);
    return path;
  } finally {
    try {
      unlinkSync(temp);
    } catch (error) {
      // A cleanup error must not undo a successful publication.
      console.warn("Could not remove temporary download", error);
    }
  }
}

export function frame(value: string) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(
    value,
  );
  if (!match) throw Error("Choose a JPEG, PNG or WebP.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 8 * 1024 * 1024 || !bytes.length)
    throw Error("Choose an image up to 8 MB.");
  return { ext: match[1], bytes };
}
export function createLab(
  dir: string,
  key: string,
  request = fetch,
  onVideoSaved?: () => void,
) {
  const db = openHistory(dir);
  mkdirSync(dir + "/media", { recursive: true });
  function save(j: Job) {
    db.prepare("INSERT OR REPLACE INTO jobs VALUES(?,?)").run(
      j.id,
      JSON.stringify(j),
    );
  }
  function all(): Job[] {
    return db
      .prepare("SELECT body FROM jobs ORDER BY rowid DESC")
      .all()
      .map((x) => JSON.parse(String(x.body)))
      .sort((a, b) => b.at - a.at);
  }
  function update(id: string, fields: Partial<Job>) {
    const j = all().find((x) => x.id === id);
    if (!j) throw Error("Unknown clip");
    save({ ...j, ...fields });
  }
  async function remote(
    url: string,
    payload?: object,
    signal = AbortSignal.timeout(60000),
  ) {
    const u = new URL(url);
    if (
      u.protocol !== "https:" ||
      !(
        u.hostname === "openrouter.ai" || u.hostname.endsWith(".openrouter.ai")
      ) ||
      !u.pathname.startsWith("/api/v1/")
    )
      throw Error("Invalid provider URL.");
    const res = await request(url, {
      signal,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      ...(payload
        ? { method: "POST", body: JSON.stringify(payload), redirect: "error" }
        : {}),
    });
    if (!res.ok) throw Error("OpenRouter HTTP " + res.status);
    return res;
  }
  let models = offline as unknown as Model[],
    fresh = false;
  async function refresh() {
    try {
      const response = await request(base + "/videos/models", {
        signal: AbortSignal.timeout(10000),
      });
      const data = (await response.json()).data;
      if (!response.ok || !Array.isArray(data) || !data.length) throw Error();
      models = data;
      fresh = true;
    } catch {
      fresh = false;
    }
    return { models, fresh };
  }
  async function balance() {
    if (!key) return budget(all());
    const info = (await (await remote(base + "/key")).json()).data;
    if (!info) throw Error("Unable to verify key.");
    return budget(all(), info);
  }
  type Line = { draft: Draft; estimate: number };
  const quotes = new Map<
    string,
    { lines: Line[]; name?: string; expires: number }
  >();
  async function check(drafts: Draft[]) {
    const d = drafts[0];
    if (
      typeof d.prompt !== "string" ||
      !d.prompt.trim() ||
      d.prompt.length > 4000
    )
      throw Error("Enter a prompt of up to 4,000 characters.");
    if (d.image) frame(d.image);
    if (key && !(await refresh()).fresh)
      throw Error("Live pricing unavailable.");
    const lines = drafts.map((draft) => {
      const m = models.find((x) => x.id === draft.model);
      const estimate = m && price(m, draft);
      if (!estimate)
        throw Error("Unsupported settings or pricing unavailable.");
      return { draft, estimate };
    });
    const estimate = Number(
      lines.reduce((sum, l) => sum + l.estimate, 0).toFixed(8),
    );
    const b = await balance();
    if (estimate > b.remaining) throw Error("Not enough monthly budget.");
    return { lines, estimate, b };
  }
  function clean(
    { model, resolution, aspect_ratio, duration, generate_audio }: Draft,
    prompt: string,
    image?: string,
  ): Draft {
    return {
      prompt,
      model,
      resolution,
      aspect_ratio,
      duration,
      generate_audio,
      image,
    };
  }
  async function issue(drafts: Draft[], name?: string) {
    const { lines, estimate, b } = await check(drafts);
    const token = randomUUID();
    for (const [id, q] of quotes) if (q.expires < Date.now()) quotes.delete(id);
    if (quotes.size >= 5) quotes.delete(quotes.keys().next().value!);
    quotes.set(token, { lines, name, expires: Date.now() + 120000 });
    return { token, estimate, b, prices: lines.map((x) => x.estimate) };
  }
  function quote(input: Draft) {
    return issue([clean(input, input.prompt, input.image)]);
  }
  async function experiment(input: {
    name: string;
    prompt: string;
    image?: string;
    runs: Draft[];
  }) {
    const { runs, prompt, image, name } = input;
    if (
      !Array.isArray(runs) ||
      runs.length < 2 ||
      runs.length > models.length ||
      new Set(runs.map((x) => x.model)).size !== runs.length
    )
      throw Error("Choose at least two distinct models.");
    return issue(
      runs.map((x) => clean(x, prompt, image)),
      String(name || "")
        .trim()
        .slice(0, 80) || prompt.slice(0, 60),
    );
  }
  let submitting = false;
  async function submit(token: string) {
    const q = quotes.get(token);
    quotes.delete(token);
    if (!q || q.expires < Date.now() || submitting)
      throw Error("Review this run again.");
    submitting = true;
    try {
      const { lines } = await check(q.lines.map((l) => l.draft));
      if (lines.some((l, i) => l.estimate !== q.lines[i].estimate))
        throw Error("Price changed. Review again.");
      if (!q.name) {
        const job = prepare(lines[0]);
        save(job);
        await send(job, lines[0], all().length);
        return job.id;
      }
      const experiment = randomUUID();
      const slots = lines.map((_, i) => i);
      const jobs = lines.map((line) =>
        prepare(line, {
          experiment,
          experimentName: q.name,
          slot: slots.splice(randomInt(slots.length), 1)[0],
        }),
      );
      const offset = all().length;
      // Commit the entire approved lineup before any generation POST.
      db.exec("BEGIN");
      try {
        for (const job of jobs) save(job);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      for (const [i, job] of jobs.entries())
        await send(job, lines[i], offset + i + 1);
      return experiment;
    } finally {
      submitting = false;
    }
  }
  function prepare(
    { draft, estimate }: Line,
    group?: Pick<Clip, "experiment" | "experimentName" | "slot">,
  ) {
    const id = randomUUID(),
      { image, ...params } = draft;
    const job: Job = {
      ...params,
      ...group,
      id,
      at: Date.now(),
      demo: !key,
      estimate,
      status: "queued",
    };
    if (image) {
      const f = frame(image);
      job.frameHash = createHash("sha256").update(f.bytes).digest("hex");
      job.image = "/media/" + id + "." + f.ext;
      writeFileSync(dir + job.image, f.bytes);
    }
    return job;
  }
  async function send({ id }: Job, { draft }: Line, sample: number) {
    if (!key) {
      update(id, {
        status: "completed",
        video: "/samples/" + (sample % 4) + ".mp4",
        cost: 0,
      });
      onVideoSaved?.();
      return;
    }
    const { image, ...params } = draft;
    const data: Record<string, unknown> = { ...params };
    if (!models.find((m) => m.id === params.model)?.generate_audio)
      delete data.generate_audio;
    if (image)
      data.frame_images = [
        {
          type: "image_url",
          frame_type: "first_frame",
          image_url: { url: image },
        },
      ];
    // From this commit until the poll URL is durable, acceptance is uncertain.
    update(id, { status: "submitting" });
    try {
      const result = await (await remote(base + "/videos", data)).json();
      if (!result.polling_url) throw Error("Missing job ID");
      update(id, { poll: result.polling_url, status: "pending" });
    } catch (e) {
      const rejected =
        /^Error: OpenRouter HTTP (400|401|402|403|404|422|429)$/.test(
          String(e),
        );
      update(
        id,
        rejected
          ? { status: "rejected", cost: 0, note: String(e) }
          : {
              status: "unknown",
              note: "Submission uncertain. Check OpenRouter activity before retrying. Estimate held.",
            },
      );
    }
  }
  function reveal(id: string) {
    if (!id) throw Error("Missing experiment");
    const jobs = all().filter((j) => j.experiment === id);
    if (!jobs.length) throw Error("Unknown experiment");
    db.exec("BEGIN");
    try {
      for (const j of jobs) save({ ...j, revealed: true });
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  for (const j of all())
    if (j.status === "queued")
      update(j.id, {
        status: "never sent",
        cost: 0,
        note: "Interrupted before submission. No charge. Review and confirm a new run to generate.",
      });
    else if (j.status === "submitting")
      update(j.id, {
        status: "unknown",
        note: "Interrupted submission. Check OpenRouter activity. Estimate held.",
      });
  const active = new Set<string>();
  async function poll(j: Job) {
    if (!key || !j.poll || active.has(j.id)) return;
    active.add(j.id);
    try {
      const result = await (await remote(j.poll)).json();
      const status = result.status;
      if (["failed", "cancelled", "expired", "completed"].includes(status)) {
        const cost = result.usage?.cost;
        const fields: Partial<Job> = {
          status,
          note: undefined,
        };
        if (typeof cost === "number" && Number.isFinite(cost) && cost >= 0)
          fields.cost = cost;
        if (status === "completed") {
          try {
            // Persist billing before network or disk work, including across interruption.
            if (fields.cost !== undefined) {
              update(j.id, { cost: fields.cost });
              delete fields.cost;
            }
            const signal = AbortSignal.timeout(60000);
            const res = await remote(
              result.unsigned_urls[0],
              undefined,
              signal,
            );
            fields.video = await publishMovie(
              dir,
              j,
              res,
              signal,
              result.duration,
            );
          } catch {
            fields.status = "download failed";
            fields.note = downloadFailed;
          }
        }
        update(j.id, fields);
        if (fields.video) onVideoSaved?.();
      } else if (j.status !== "download failed")
        update(j.id, { status: "pending", note: undefined });
    } catch {
      update(j.id, {
        note:
          j.status === "download failed"
            ? downloadFailed
            : "Could not check status. Will retry.",
      });
    } finally {
      active.delete(j.id);
    }
  }
  async function tick() {
    await Promise.all(
      all()
        .filter((j) => j.status === "pending")
        .map(poll),
    );
  }
  async function retry(id: string) {
    const j = all().find((j) => j.id === id);
    if (!key || !j?.poll || j.status !== "download failed")
      throw Error("Cannot retry download.");
    await poll(j);
  }
  function react(id: string, text: string) {
    const j = all().find((x) => x.id === id);
    if (
      !j?.video ||
      j.demo ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 4000
    )
      throw Error(
        "Write a reaction of up to 4,000 characters for a saved clip.",
      );
    const reactions = [
      ...(j.reactions ?? []),
      { id: randomUUID(), at: Date.now(), text },
    ];
    update(id, { reactions });
    return { ...j, reactions };
  }
  function settle(id: string, cost: number) {
    const j = all().find((j) => j.id === id);
    if (
      !j ||
      j.demo ||
      j.cost !== undefined ||
      ["queued", "pending", "submitting"].includes(j.status) ||
      !Number.isFinite(cost) ||
      cost < 0
    )
      throw Error("Cannot reconcile this charge.");
    update(id, {
      cost,
      note:
        j.status === "unknown"
          ? "Submission uncertain. Charge reconciled manually."
          : j.note,
    });
  }
  return {
    balance,
    quote,
    experiment,
    reveal,
    submit,
    tick,
    retry,
    refresh,
    settle,
    react,
    history: () => all().map(({ poll, ...clip }) => clip),
    favorite: (id: string, favorite: boolean) => update(id, { favorite }),
    close: () => db.close(),
  };
}
