import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { randomUUID, randomInt, createHash } from "node:crypto";
import { budget, price, type Draft, type Clip, type Model } from "./shared.ts";
import offline from "./catalog.json" with { type: "json" };
const base = "https://openrouter.ai/api/v1";
type Job = Clip & { poll?: string };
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
  mkdirSync(dir + "/media", { recursive: true });
  const db = new DatabaseSync(dir + "/history.sqlite");
  db.exec("CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, body TEXT)");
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
  async function remote(url: string, payload?: object) {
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
      signal: AbortSignal.timeout(60000),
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
      if (!q.name) return await send(lines[0]);
      const experiment = randomUUID();
      // Lock submissions until every approved job has a durable reservation.
      const slots = lines.map((_, i) => i);
      for (const line of lines) {
        const slot = slots.splice(randomInt(slots.length), 1)[0];
        await send(line, { experiment, experimentName: q.name, slot });
      }
      return experiment;
    } finally {
      submitting = false;
    }
  }
  async function send(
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
      status: "submitting",
    };
    if (image) {
      const f = frame(image);
      job.frameHash = createHash("sha256").update(f.bytes).digest("hex");
      job.image = "/media/" + id + "." + f.ext;
      writeFileSync(dir + job.image, f.bytes);
    }
    if (!key) {
      save({
        ...job,
        status: "completed",
        video: "/samples/" + ((all().length + 1) % 4) + ".mp4",
        cost: 0,
      });
      onVideoSaved?.();
      return id;
    }
    save(job);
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
    return id;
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
    if (j.status === "submitting")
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
          cost:
            typeof cost === "number" && Number.isFinite(cost) && cost >= 0
              ? cost
              : j.cost,
          note: undefined,
        };
        if (status === "completed") {
          try {
            const res = await remote(result.unsigned_urls[0]);
            const bytes = Buffer.from(await res.arrayBuffer());
            if (
              !bytes.length ||
              res.headers.get("content-type")?.includes("text/")
            )
              throw Error();
            const path = "/media/" + j.id + ".mp4";
            writeFileSync(dir + "/" + j.id + ".part", bytes);
            renameSync(dir + "/" + j.id + ".part", dir + path);
            fields.video = path;
          } catch {
            fields.status = "download failed";
            fields.note = "Retry the download without generating again.";
          }
        }
        update(j.id, fields);
        if (fields.video) onVideoSaved?.();
      } else update(j.id, { status: "pending", note: undefined });
    } catch {
      update(j.id, { note: "Could not check status. Will retry." });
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
      ["pending", "submitting"].includes(j.status) ||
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
