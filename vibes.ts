import { coalesce } from "./sync.ts";
import { fork, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import type { Clip } from "./shared.ts";

export type Hit = {
  id: string;
  score: number;
  scene: number;
  prompt: number;
  reaction: number;
  cue: number;
};
type Reply = { ok?: boolean; ready?: boolean; results?: Hit[] };
export function createVibes(cues: (clip: Clip) => string[], enabled = true) {
  let child: ChildProcess | undefined;
  let serial = Promise.resolve();
  const indexed = new Map<string, string>();
  const failures = new Map<string, number>();
  const queue = new Map<string, Clip>();
  const revisions = new Map<string, number>();
  let offline = false;
  const installed = () =>
    enabled && [
      "clip-vit-base-patch32/onnx/vision_model_quantized.onnx",
      "clip-vit-base-patch32/onnx/text_model_quantized.onnx",
      "all-MiniLM-L6-v2/onnx/model_quantized.onnx",
    ].every((p) => existsSync("data/models/Xenova/" + p));
  function exchange(proc: ChildProcess, data?: object): Promise<Reply> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        proc.kill();
        fail();
      }, 90000);
      function done() {
        clearTimeout(timeout);
        proc.off("message", finish);
        proc.off("exit", fail);
        proc.off("error", fail);
      }
      function finish(reply: Reply) {
        done();
        resolve(reply);
      }
      function fail() {
        done();
        reject(
          Error(
            "Local search engine unavailable. Run npm run setup:vibes, then restart.",
          ),
        );
      }
      proc.once("message", finish);
      proc.once("exit", fail);
      proc.once("error", fail);
      if (data)
        proc.send(data, (err) => {
          if (err) fail();
        });
    });
  }
  function request(data: object) {
    const result = serial.then(async () => {
      if (!child) {
        if (!installed())
          throw Error("Install local models with npm run setup:vibes.");
        const proc = fork("./vibe-engine.mjs", [], {
          execArgv: [],
          env: { PATH: process.env.PATH, HOME: process.env.HOME },
        });
        child = proc;
        proc.once("exit", () => {
          if (child === proc) {
            child = undefined;
            indexed.clear();
            offline = true;
          }
        });
        await exchange(proc);
        offline = false;
      }
      return exchange(child, data);
    });
    serial = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  function eligible(c: Clip) {
    return (
      !c.demo &&
      c.status === "completed" &&
      c.video === "/media/" + c.id + ".mp4"
    );
  }
  // The worker is serial. Keep the latest revision even if a reaction arrives
  // while the previous version of the same clip is still being indexed.
  const drain = coalesce(async () => {
    for (const [id, c] of queue) {
      queue.delete(id);
      if ((failures.get(id) ?? 0) > Date.now()) continue;
      const clip = {
        id: c.id,
        duration: c.duration,
        name: c.experimentName || "",
        prompt: c.prompt,
        reactions: c.reactions?.map((r) => r.text) ?? [],
        cues: cues(c),
      };
      const key = JSON.stringify(clip);
      if (indexed.get(c.id) === key) continue;
      try {
        const result = await request({ type: "index", clip });
        if (result.ok) {
          indexed.set(c.id, key);
          failures.delete(c.id);
        } else failures.set(c.id, Date.now() + 60000);
      } catch {
        offline = true;
        queue.clear();
        return;
      }
    }
  });
  async function sync(clips: Clip[]) {
    if (!installed() || offline) return;
    for (const c of clips) {
      if (!eligible(c)) continue;
      // Accept equal revisions too: linked note cues can change independently.
      const revision = c.reactions?.length ?? 0;
      if ((revisions.get(c.id) ?? 0) > revision) continue;
      revisions.set(c.id, revision);
      queue.set(c.id, c);
    }
    await drain();
  }
  function status(clips: Clip[]) {
    const ids = clips.filter(eligible).map((c) => c.id);
    return {
      available: installed() && !offline,
      total: ids.length,
      ready: ids.filter((id) => indexed.has(id)).length,
      failed: ids.filter((id) => failures.has(id)).length,
    };
  }
  async function search(
    clips: Clip[],
    input: { query?: string; similar?: string },
  ) {
    const query = typeof input.query === "string" ? input.query.trim() : "";
    const allowed = new Set(clips.filter(eligible).map((c) => c.id));
    if (
      input.similar ? !allowed.has(input.similar) : !query || query.length > 500
    )
      throw Error(
        "Choose a saved clip or describe a scene in up to 500 characters.",
      );
    if (!status(clips).available)
      throw Error(
        "Local search unavailable. Run npm run setup:vibes and restart Video Store.",
      );
    const reply = await request({
      type: "search",
      query,
      similar: input.similar,
    });
    if (!reply.results) throw Error("Cannot search this clip yet.");
    return reply.results.filter((x) => allowed.has(x.id));
  }
  return { sync, status, search };
}
