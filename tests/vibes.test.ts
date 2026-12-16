import test from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import {
  mkdtempSync,
  symlinkSync,
  existsSync,
  mkdirSync,
  rmSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createVibes } from "../vibes.ts";
import type { Clip } from "../shared.ts";
test("search excludes unfinished jobs and demo videos, rejects unknown reference clips", async () => {
  const engine = createVibes(() => []);
  const clip = {
    id: "abc",
    status: "completed",
    video: "/media/abc.mp4",
  } as Clip;
  const clips = [clip, { ...clip, demo: true }, { ...clip, status: "failed" }];
  assert.equal(engine.status(clips).total, 1);
  await assert.rejects(engine.search(clips, { query: " " }));
  await assert.rejects(engine.search(clips, { similar: "unknown" }));
});
test(
  "local inference ranks by paraphrase, updates saved reactions and excludes the reference clip",
  { skip: !existsSync("data/models/Xenova"), timeout: 30000 },
  async (t) => {
    const cwd = mkdtempSync(tmpdir() + "/vibes-");
    mkdirSync(cwd + "/data/media", { recursive: true });
    symlinkSync(resolve("data/models"), cwd + "/data/models");
    const proc = fork(resolve("vibe-engine.mjs"), [], {
      cwd,
      execArgv: [],
      env: { PATH: process.env.PATH, HOME: cwd },
    });
    t.after(() => {
      proc.kill();
      rmSync(cwd, { recursive: true, force: true });
    });
    assert.ok((await once(proc, "message"))[0].ready);
    async function call(data: object) {
      const answer = once(proc, "message");
      proc.send(data);
      const reply = (await answer)[0];
      assert.ok(reply.ok);
      return reply.results;
    }
    for (const id of ["aaa", "bbb"]) {
      copyFileSync("public/samples/0.mp4", cwd + "/data/media/" + id + ".mp4");
      await call({
        type: "index",
        clip: {
          id,
          name: "Same",
          prompt: "Landscape",
          duration: 5,
          reactions: [
            id === "aaa"
              ? "A crowded airport terminal"
              : "An isolated cabin in the wilderness",
          ],
        },
      });
    }
    const hits = await call({ query: "a lonely cottage deep in the forest" });
    assert.equal(hits[0].id, "bbb");
    assert.ok(Number.isFinite(hits[0].scene));
    await call({
      type: "index",
      clip: {
        id: "aaa",
        name: "Same",
        prompt: "Landscape",
        duration: 5,
        reactions: ["a lonely cottage deep in the forest"],
      },
    });
    assert.equal(
      (await call({ query: "a lonely cottage deep in the forest" }))[0].id,
      "aaa",
    );
    assert.deepEqual(
      (await call({ similar: "bbb" })).map((x: { id: string }) => x.id),
      ["aaa"],
    );
  },
);
