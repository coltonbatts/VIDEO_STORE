import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createLab } from "../lab.ts";
import { budget, type Clip } from "../shared.ts";

for (const point of ["before", "between", "accepted"]) {
  test("three-model interruption: " + point, async (t) => {
    const dir = mkdtempSync(tmpdir() + "/recovery-");
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const child = spawnSync(
      process.execPath,
      ["--import", "tsx", "tests/interrupt.ts", dir, point],
      { encoding: "utf8", timeout: 15000 },
    );
    assert.equal(child.status, 42, child.stderr);
    const db = new DatabaseSync(dir + "/history.sqlite");
    db.exec("DROP TRIGGER IF EXISTS interrupt");
    const rows: Clip[] = db
      .prepare("SELECT body FROM jobs")
      .all()
      .map((r) => JSON.parse(String(r.body)));
    db.close();
    const slots = (jobs: Clip[]) =>
      jobs.map((c) => [c.slot, c.id, c.experiment, c.model]).sort();
    assert.deepEqual(rows.map((c) => c.slot).sort(), [0, 1, 2]);
    assert.equal(new Set(rows.map((c) => c.experiment)).size, 1);
    assert.equal(new Set(rows.map((c) => c.model)).size, 3);
    assert.ok(rows.every((c) => c.experiment && !c.revealed));
    assert.equal(budget(rows).held, 0.24);
    assert.deepEqual(
      rows.map((c) => c.status).sort(),
      {
        before: ["queued", "queued", "queued"],
        between: ["pending", "queued", "queued"],
        accepted: ["pending", "queued", "submitting"],
      }[point],
    );
    const posts = existsSync(dir + "/posts")
      ? readFileSync(dir + "/posts", "utf8")
          .trim()
          .split("\n")
      : [];
    assert.deepEqual(
      posts,
      ["alibaba/wan-3.0", "x-ai/grok-imagine-video-1.5-lite"].slice(
        0,
        point === "before" ? 0 : point === "between" ? 1 : 2,
      ),
    );
    let polls = 0,
      extraPosts = 0;
    const open = () =>
      createLab(dir, "mock", async (url, init) => {
        if (init?.method === "POST") extraPosts++;
        if (String(url).endsWith("/abc")) {
          polls++;
          return Response.json({
            status: "completed",
            usage: { cost: 0.09 },
            unsigned_urls: [url + "/content"],
          });
        }
        if (String(url).endsWith("/content"))
          return new Response(
            new Uint8Array(readFileSync("public/samples/0.mp4")),
          );
        throw Error("Unexpected request");
      });
    const known = point !== "before";
    const uncertain = point === "accepted";
    const held = uncertain ? 0.02 : 0;
    for (let restart = 0; restart < 2; restart++) {
      const lab = open();
      try {
        const jobs = lab.history();
        assert.deepEqual(slots(jobs), slots(rows));
        assert.equal(
          jobs.filter((c) => c.status === "never sent" && c.cost === 0).length,
          3 - posts.length,
        );
        assert.equal(
          jobs.filter((c) => c.status === "unknown").length,
          Number(uncertain),
        );
        assert.equal(
          jobs.filter((c) => c.status === "pending").length,
          Number(known && !restart),
        );
        assert.equal(budget(jobs).held, held + (known && !restart ? 0.1 : 0));
        await assert.rejects(lab.submit(readFileSync(dir + "/token", "utf8")));
        await lab.tick();
        const after = lab.history();
        assert.equal(
          after.filter((c) => c.status === "completed" && c.video).length,
          Number(known),
        );
        assert.equal(budget(after).held, held);
        assert.equal(
          budget(after).remaining,
          known ? (uncertain ? 19.89 : 19.91) : 20,
        );
        assert.equal(polls, Number(known));
        assert.equal(extraPosts, 0);
        if (uncertain && restart) {
          lab.settle(after.find((c) => c.status === "unknown")!.id, 0.01);
          assert.equal(budget(lab.history()).remaining, 19.9);
        }
      } finally {
        lab.close();
      }
    }
  });
}

test("legacy partial experiments retain original slots and metadata", () => {
  const dir = mkdtempSync(tmpdir() + "/legacy-");
  try {
    const db = new DatabaseSync(dir + "/history.sqlite");
    db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT)");
    const old = {
      id: "old",
      experiment: "legacy",
      slot: 2,
      status: "completed",
      cost: 0.1,
      at: Date.now(),
      video: "/media/old.mp4",
      favorite: true,
      revealed: true,
      model: "legacy model",
    };
    db.prepare("INSERT INTO jobs VALUES(?,?)").run(old.id, JSON.stringify(old));
    db.close();
    for (let i = 0; i < 2; i++) {
      const lab = createLab(dir, "");
      assert.deepEqual(lab.history(), [old]);
      lab.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
