import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, symlink, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog } from "../footage.ts";
test("groups copies, skips links, checks identity before playback and refreshes", async (t) => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "footage-")));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const a = join(dir, "a.mp4"),
    b = join(dir, "b.mov");
  await writeFile(a, "first");
  await writeFile(b, "first");
  await symlink(a, join(dir, "link.mp4"));
  const index = catalog([
    ["test", dir],
    ["missing", join(dir, "absent")],
  ]);
  const { films, warnings } = await index.scan([{ id: "a", prompt: "scene" }]);
  assert.equal(warnings.length, 1);
  assert.equal(films.length, 1);
  assert.equal(films[0].copies.length, 2);
  assert.equal(films[0].copies.find((c) => c.path === a)?.prompt, "scene");
  const id = films[0].id;
  await writeFile(a, "changed");
  assert.equal(await index.locate(id), b);
  await rm(b);
  assert.equal(await index.locate(id), undefined);
  await writeFile(join(dir, "new.webm"), "new");
  assert.equal((await index.scan()).films.length, 2);
  assert.equal(await index.locate("../a.mp4"), undefined);
});
