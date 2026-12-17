import { renameSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { mkdtempSync, rmSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { archive } from "../archive.ts";

test("archive survives reopening, preserves history and serves original bytes", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "store-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const db = new DatabaseSync(join(root, "history.sqlite"));
  db.exec(
    "CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT); INSERT INTO jobs VALUES('take','original')",
  );
  const start = async () => {
    const app = express();
    app.use(express.json(), archive(root));
    app.use(((err, req, res, next) =>
      res.sendStatus(400)) as express.ErrorRequestHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
      server.close();
    });
    return (
      "http://127.0.0.1:" +
      (server.address() as import("node:net").AddressInfo).port
    );
  };
  let url = await start();
  const post = (path: string, body: object) =>
    fetch(url + "/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const upload = (name: string, body: Buffer) =>
    fetch(url + "/import?name=" + name, {
      method: "POST",
      body: new Uint8Array(body),
    });
  assert.equal((await upload("bad.jpg", Buffer.from("invalid"))).status, 400);
  assert.deepEqual(readdirSync(join(root, "imports")), []);
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=red:s=64x64",
    "-frames:v",
    "1",
    join(root, "image.png"),
  ]);
  const bytes = readFileSync(join(root, "image.png"));
  const { id } = await (await upload("frame.png", bytes)).json();
  assert.ok(id);
  assert.equal(
    (await (await upload("again.png", bytes)).json()).duplicate,
    true,
  );
  const reference = {
    id,
    source: "Midjourney",
    prompt: "Fog --ar 3:2",
    notes: "Keep grain",
    parent: null,
    revision: 0,
  };
  assert.ok((await post("reference", reference)).ok);
  assert.equal((await post("reference", reference)).status, 400);
  const variation = async (parent: string, color: string) => {
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=" + color + ":s=64x64",
      "-frames:v",
      "1",
      join(root, color + ".png"),
    ]);
    const response = await fetch(
      url + "/import?name=" + color + ".png&parent=" + parent,
      {
        method: "POST",
        body: new Uint8Array(readFileSync(join(root, color + ".png"))),
      },
    );
    assert.ok(response.ok);
    return (await response.json()).id;
  };
  const child = await variation(id, "green"),
    grandchild = await variation(child, "blue");
  for (const parent of [id, grandchild, "take", "missing"])
    assert.equal(
      (await post("reference", { ...reference, parent, revision: 1 })).status,
      400,
    );
  await post("favorite", { id, favorite: true });
  const { id: collection } = await (
    await post("collection", { name: "Rushes" })
  ).json();
  for (const asset of [id, "take"])
    assert.ok((await post("member", { id: asset, collection, on: true })).ok);
  url = await start();
  const data = await (await fetch(url)).json();
  assert.equal(data.members.length, 2);
  assert.equal(data.imports.length, 3);
  const find = (key: string) =>
    data.imports.find((a: { id: string }) => a.id === key);
  assert.equal(find(id).favorite, 1);
  assert.equal(find(id).prompt, reference.prompt);
  assert.equal(find(id).notes, reference.notes);
  assert.equal(find(id).source, "Midjourney");
  const original = join(root, "imports", id + ".png");
  renameSync(original, join(root, "saved.png"));
  assert.equal(
    (await (await upload("renamed.png", bytes)).json()).missing,
    true,
  );
  const restored = await upload("renamed.png&restore=" + id, bytes);
  assert.equal((await restored.json()).restored, true);
  assert.deepEqual(readFileSync(original), bytes);
  assert.deepEqual(await (await fetch(url)).json(), data);
  assert.equal(find(child).parent, id);
  assert.equal(find(grandchild).parent, child);
  assert.ok(
    (await post("reference", { ...reference, id: child, revision: 1 })).ok,
  );
  assert.equal(
    db.prepare("SELECT parent FROM image_details WHERE asset=?").get(child)
      ?.parent,
    null,
  );
  assert.equal(db.prepare("SELECT body FROM jobs").get()?.body, "original");
  const range = await fetch(url + "/" + id + "/original", {
    headers: { Range: "bytes=0-9" },
  });
  assert.equal(range.status, 206);
  assert.deepEqual(
    Buffer.from(await range.arrayBuffer()),
    bytes.subarray(0, 10),
  );
  assert.ok((await fetch(url + "/" + id + "/poster")).ok);
  db.close();
});
