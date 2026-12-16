import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  appendFileSync,
  mkdtempSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { createMemory } from "../memory.ts";
import type { Clip } from "../shared.ts";
test("local previews and append-only notes preserve blind labels and personal edits across restarts", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/mem-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const vault = dir + "/CommandCenter";
  mkdirSync(vault);
  writeFileSync(vault + "/AGENT-GUIDE.md", "test");
  mkdirSync(dir + "/media");
  const a: Clip = {
    demo: false,
    at: Date.now(),
    slot: 0,
    id: "abc",
    experiment: "abcdef",
    experimentName: "Test",
    prompt: "Test prompt — café.\n\nOriginal preset text.",
    model: "private model",
    video: "/media/abc.mp4",
    status: "completed",
    duration: 2,
    aspect_ratio: "16:9",
    resolution: "480p",
    estimate: 0.11,
    generate_audio: false,
  };
  const b = { ...a, slot: 1, id: "def", video: "/media/def.mp4" };
  for (const c of [a, b]) copyFileSync("public/samples/0.mp4", dir + c.video);
  const mem = createMemory(dir, vault);
  await mem.ensure({ ...a, demo: true });
  assert.deepEqual(mem.info("abc"), {});
  await mem.ensure(a);
  const sidecar = dir + "/media/abc.prompt.txt";
  assert.equal(readFileSync(sidecar, "utf8"), a.prompt);
  appendFileSync(sidecar, "\nUser addition");
  const path = vault + "/Knowledge/Creative Library";
  const file = path + "/Experiments/Test.md";
  appendFileSync(file, "\nMy own notes\n");
  await mem.ensure(b);
  a.reactions = [
    {
      id: "1",
      at: Date.now(),
      text: "Dusty summer light\n\nA quiet afternoon.",
    },
  ];
  await mem.ensure(a);
  const restart = createMemory(dir, vault);
  await restart.ensure(a);
  await restart.ensure(b);
  assert.equal(readFileSync(sidecar, "utf8"), a.prompt + "\nUser addition");
  assert.equal(readFileSync(dir + "/media/def.prompt.txt", "utf8"), b.prompt);
  const text = readFileSync(file, "utf8");
  assert.equal(text.split("Dusty summer light").length, 2);
  assert.ok(
    text.includes("My own notes") &&
      text.includes("Clip A") &&
      text.includes("Clip B"),
  );
  assert.ok(!text.includes("private model") && !text.includes("0.11"));
  assert.equal(readdirSync(path + "/Thumbnails").length, 2);
  assert.equal(
    readFileSync(path + "/Creative Library.md", "utf8").split(
      "Experiments/Test|",
    ).length,
    2,
  );
  appendFileSync(
    file,
    "\n- [[#Clip A|Clip A]] — Pastel light\n- [[#Clip B|Clip B]] — Fluorescent green\n",
  );
  assert.deepEqual(restart.cues(a), ["Pastel light"]);
  assert.deepEqual(restart.cues(b), ["Fluorescent green"]);
  assert.ok(mem.info("abc").noteUrl?.startsWith("obsidian://open?"));
  await restart.ensure({ ...b, id: "ddd", video: "/media/ddd.mp4" });
  assert.ok(restart.info("ddd").syncError);
});
