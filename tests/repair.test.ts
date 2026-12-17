import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { createHash } from "node:crypto";
import { checkLibrary } from "../library.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { once } from "node:events";
import {
  mkdirSync,
  readdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  existsSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archive } from "../archive.ts";

test("matching reimport distinguishes missing bytes from healthy duplicates", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "store-repair-"));
  const db = new DatabaseSync(join(root, "history.sqlite"));
  db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT)");
  const app = express();
  app.use(express.json(), archive(root));
  app.use(((err, req, res, next) =>
    res
      .status(400)
      .json({ error: err.message })) as express.ErrorRequestHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    db.close();
    rmSync(root, { recursive: true, force: true });
  });
  await once(server, "listening");
  const url =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port;
  const movie = readFileSync("public/samples/0.mp4");
  const upload = async (restore = "", bytes = movie) =>
    fetch(
      url + "/import?name=sample.mp4" + (restore ? "&restore=" + restore : ""),
      { method: "POST", body: new Uint8Array(bytes) },
    );
  const { id } = await (await upload()).json();
  const path = join(root, "imports", id + ".mp4");
  assert.equal((await (await upload()).json()).duplicate, true);
  db.prepare("UPDATE imports SET favorite=1 WHERE id=?").run(id);
  db.exec("INSERT INTO collections VALUES(1,'Rushes')");
  db.prepare("INSERT INTO members VALUES(1,?)").run(id);
  const snapshot = async () => (await fetch(url)).json();
  const original = await snapshot();
  const poster = join(root, "posters", id + ".jpg");
  const regenerate = () =>
    fetch(url + "/poster", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
  assert.equal((await regenerate()).status, 400);
  unlinkSync(poster);
  renameSync(path, join(root, "backup.mp4"));
  const result = await (await upload()).json();
  assert.equal(result.missing, true);
  assert.ok(!existsSync(path));
  assert.equal((await regenerate()).status, 400);
  const orphan = join(root, "imports", "unclaimed.part");
  writeFileSync(orphan, "keep me");
  const before = await checkLibrary(root);
  assert.deepEqual(before, await checkLibrary(root));
  assert.deepEqual(before.missingOriginals, ["imports/" + id + ".mp4"]);
  assert.deepEqual(before.missingPosters, ["posters/" + id + ".jpg"]);
  assert.deepEqual(before.unregistered, ["imports/unclaimed.part"]);
  assert.equal((await upload(id, Buffer.from("different"))).status, 400);
  // Disconnect after the server has opened its temporary file.
  const partial = request(url + "/import?name=sample.mp4&restore=" + id, {
    method: "POST",
    headers: { "Content-Length": movie.length },
  });
  partial.on("error", () => {});
  partial.write(movie.subarray(0, 1024));
  const count = () => readdirSync(join(root, "imports")).length;
  for (let i = 0; i < 100 && count() === 1; i++) await delay(10);
  assert.equal(count(), 2);
  partial.destroy();
  for (let i = 0; i < 100 && count() > 1; i++) await delay(10);
  assert.equal(count(), 1);
  assert.deepEqual(await checkLibrary(root), before);
  // A conflict appears between the offer and consent. Even equal length is insufficient.
  const wrong = Buffer.from(movie);
  wrong[500] ^= 1;
  writeFileSync(path, wrong);
  assert.equal((await upload()).status, 400);
  assert.equal((await upload(id)).status, 400);
  assert.equal((await regenerate()).status, 400);
  assert.deepEqual(readFileSync(path), wrong);
  assert.deepEqual(
    (await checkLibrary(root)).digestMismatches,
    before.missingOriginals,
  );
  renameSync(path, join(root, "conflict.mp4"));
  assert.deepEqual(await (await upload(id)).json(), { id, restored: true });
  assert.equal((await (await upload(id)).json()).duplicate, true);
  assert.deepEqual(readFileSync(path), movie);
  assert.ok((await regenerate()).ok);
  const jpg = readFileSync(poster);
  assert.equal((await regenerate()).status, 400);
  assert.deepEqual(readFileSync(poster), jpg);
  const after = await checkLibrary(root);
  assert.deepEqual(after, await checkLibrary(root));
  assert.deepEqual(after, {
    ...before,
    verified: before.missingOriginals,
    missingOriginals: [],
    missingPosters: [],
  });
  assert.deepEqual(await snapshot(), original);
  assert.equal(readFileSync(orphan, "utf8"), "keep me");
  mkdirSync(join(root, "media"));
  const generated = join(root, "media/abc.mp4");
  db.prepare("INSERT INTO jobs VALUES(?,?)").run(
    "abc",
    JSON.stringify({
      video: "/media/abc.mp4",
      status: "completed",
      duration: 5,
    }),
  );
  const generatedPoster = () =>
    fetch(url + "/poster", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "abc" }),
    });
  writeFileSync(generated, "bad");
  assert.equal((await generatedPoster()).status, 400);
  assert.ok(!existsSync(join(root, "media/abc.jpg")));
  writeFileSync(generated, movie);
  assert.ok((await generatedPoster()).ok);
  assert.deepEqual(readFileSync(generated), movie);
});

test("read-only scan covers legacy frames, generated clips, renders, title artwork and references", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "store-scan-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const database = join(root, "history.sqlite");
  const db = new DatabaseSync(database);
  db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT)");
  assert.deepEqual((await checkLibrary(root)).brokenReferences, []);
  assert.deepEqual(readdirSync(root), ["history.sqlite"]);
  archive(root);
  mkdirSync(join(root, "media"));
  const job = db.prepare("INSERT INTO jobs VALUES(?,?)");
  job.run("demo", JSON.stringify({ demo: true, video: "/samples/1.mp4" }));
  job.run("pending", JSON.stringify({ status: "pending" }));
  job.run(
    "a",
    JSON.stringify({
      status: "completed",
      video: "/media/a.mp4",
      image: "/media/a.png",
      frameHash: createHash("sha256").update("frame").digest("hex"),
    }),
  );
  job.run(
    "b",
    JSON.stringify({
      status: "completed",
      video: "/media/b.mp4",
      image: "/media/b.jpeg",
    }),
  );
  for (const path of [
    "media/a.png",
    "media/a.jpg",
    "media/a.prompt.txt",
    "media/b.mp4",
    "media/b.jpeg",
    "renders/old.mp4",
    "posters/old.jpg",
  ])
    writeFileSync(join(root, path), "fixture");
  db.exec(`INSERT INTO imports(id,kind,name) VALUES ('old','render','old'),('new','render','new'),('still','image','still');
    UPDATE imports SET ext='png' WHERE id='still';
    INSERT INTO titles VALUES('old','a',NULL,'{}','',''),('new','b','old','{"typography":true}','','');
    INSERT INTO collections VALUES(1,'test');
    INSERT INTO members VALUES(1,'absent');
    INSERT INTO image_details VALUES('still','','','','still',1);`);
  const bytes = readFileSync(database);
  const first = await checkLibrary(root);
  assert.deepEqual(await checkLibrary(root), first);
  assert.deepEqual(readFileSync(database), bytes);
  assert.deepEqual(first.missingOriginals, [
    "imports/still.png",
    "media/a.mp4",
    "renders/new.mp4",
  ]);
  assert.deepEqual(first.missingPosters, [
    "media/b.jpg",
    "posters/new.jpg",
    "posters/still.jpg",
  ]);
  assert.deepEqual(first.digestMismatches, ["media/a.png"]);
  assert.deepEqual(first.noDigest, [
    "media/b.jpeg",
    "media/b.mp4",
    "renders/old.mp4",
  ]);
  assert.deepEqual(first.unregistered, []);
  assert.deepEqual(first.brokenReferences, [
    "image parent still -> still",
    "membership 1/absent",
    "missing plate new",
    "title revision new -> old",
  ]);
  db.exec(
    "INSERT INTO title_plates VALUES('new',x'01'); UPDATE titles SET source='gone' WHERE asset='new'",
  );
  unlinkSync(join(root, "media/a.png"));
  const next = await checkLibrary(root);
  assert.deepEqual(next.invalidPlates, ["new"]);
  assert.ok(next.brokenReferences.includes("title source new -> gone"));
  assert.ok(next.missingOriginals.includes("media/a.png"));
  db.close();
});
