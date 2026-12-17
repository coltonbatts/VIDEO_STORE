import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { openHistory } from "../history.ts";
import { archive } from "../archive.ts";
import { createLab } from "../lab.ts";
import { defaults, type Model, type Clip } from "../shared.ts";
import { checkLibrary, digest } from "../library.ts";
import { presets } from "../typography.ts";
import catalog from "../catalog.json" with { type: "json" };

function sandbox(t: import("node:test").TestContext) {
  const root = mkdtempSync(join(tmpdir(), "video-rehearsal-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test("upgrade unversioned history twice and reject future formats before recovery writes", (t) => {
  const dir = sandbox(t),
    file = join(dir, "history.sqlite");
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE imports(id TEXT PRIMARY KEY,name TEXT NOT NULL,ext TEXT,kind TEXT,at INTEGER,bytes INTEGER,width INTEGER,height INTEGER,duration REAL,codec TEXT,favorite INTEGER DEFAULT 0);
 CREATE TABLE collections(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE NOT NULL);
 CREATE TABLE members(collection INTEGER REFERENCES collections(id),asset TEXT NOT NULL,PRIMARY KEY(collection,asset));
 INSERT INTO imports(id,name,kind,ext,favorite) VALUES('old','Clouds','image','png',1);
 INSERT INTO collections VALUES(1,'Locations');
 INSERT INTO members VALUES(1,'old');
 INSERT INTO jobs VALUES('take','{"id":"take","experiment":"blind","slot":1,"status":"completed"}');`);
  old.close();
  let migrated: Buffer | undefined;
  for (let i = 0; i < 2; i++) {
    const db = openHistory(dir);
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 1);
    assert.equal(
      db
        .prepare(
          "SELECT favorite FROM imports JOIN members ON imports.id=members.asset WHERE collection=1",
        )
        .get()?.favorite,
      1,
    );
    assert.equal(
      db.prepare("SELECT json_extract(body,'$.slot') slot FROM jobs").get()
        ?.slot,
      1,
    );
    for (const table of ["image_details", "titles", "title_plates"])
      assert.deepEqual(db.prepare("SELECT * FROM " + table).all(), []);
    db.close();
    if (migrated) assert.deepEqual(readFileSync(file), migrated);
    migrated = readFileSync(file);
  }
  const future = new DatabaseSync(file);
  future.exec(
    'PRAGMA user_version=99; UPDATE jobs SET body=\'{"id":"take","status":"queued"}\'',
  );
  future.close();
  const bytes = readFileSync(file);
  for (const open of [() => createLab(dir, ""), () => archive(dir)]) {
    assert.throws(open, /Unsupported.*99/);
    assert.deepEqual(readFileSync(file), bytes);
    assert.deepEqual(readdirSync(dir), ["history.sqlite"]);
  }
});

test("failed legacy shape check rolls back the entire migration", (t) => {
  const dir = sandbox(t),
    file = join(dir, "history.sqlite");
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,other TEXT)");
  old.close();
  assert.throws(() => openHistory(dir), /body/);
  const db = new DatabaseSync(file, { readOnly: true });
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 0);
  assert.deepEqual(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name),
    ["jobs"],
  );
  db.close();
});

const ff = (...args: string[]) =>
  execFileSync("ffmpeg", ["-v", "error", "-nostdin", ...args], {
    maxBuffer: 8 * 1024 * 1024,
  });
const png = (color: string) =>
  ff(
    "-f",
    "lavfi",
    "-i",
    "color=" + color + ":s=640x360,format=rgba",
    "-frames:v",
    "1",
    "-c:v",
    "png",
    "-f",
    "image2pipe",
    "-",
  );
async function generate(dir: string, frame: Buffer) {
  const model = catalog.find(
    (m) => m.id === "alibaba/wan-3.0",
  ) as unknown as Model;
  const movie = ff(
    "-f",
    "lavfi",
    "-i",
    "color=black:s=640x360:r=24:d=2",
    "-c:v",
    "libx264",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  );
  const poll = "https://openrouter.ai/api/v1/videos/offline";
  let posts = 0;
  const lab = createLab(dir, "mock", async (url, init) => {
    if (String(url).endsWith("/models"))
      return Response.json({ data: [model] });
    if (String(url).endsWith("/key"))
      return Response.json({
        data: { limit: 20, limit_reset: "monthly", limit_remaining: 20 },
      });
    if (init?.method === "POST") {
      posts++;
      return Response.json({ polling_url: poll });
    }
    if (url === poll)
      return Response.json({
        status: "completed",
        usage: { cost: 0.1 },
        unsigned_urls: [poll + "/content"],
      });
    assert.equal(url, poll + "/content");
    return new Response(new Uint8Array(movie));
  });
  try {
    const quote = await lab.quote({
      ...defaults(model),
      prompt: "Night sky",
      image: "data:image/png;base64," + frame.toString("base64"),
    });
    const id = await lab.submit(quote.token);
    await lab.tick();
    assert.equal(posts, 1);
    assert.equal(lab.history()[0].status, "completed");
    return id;
  } finally {
    lab.close();
  }
}

// Exercise the real Express routes. Only this child is stopped, and copying waits for exit.
async function serve(dir: string, work: (base: string) => Promise<void>) {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "server.ts", "--recovery", dir],
    {
      env: { ...process.env, VIDEO_LAB_KEY: "" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const exit = once(child, "exit");
  try {
    const lines = createInterface({ input: child.stdout });
    const { value } = await lines[Symbol.asyncIterator]().next();
    const base = /^Offline recovery (http:\/\/127\.0\.0\.1:\d+)$/.exec(
      value ?? "",
    )?.[1];
    assert.ok(base, "Recovery server failed to start");
    assert.notEqual(base, "http://127.0.0.1:4317");
    assert.equal((await (await fetch(base + "/api/budget")).json()).demo, true);
    assert.equal(
      (await (await fetch(base + "/api/models")).json()).fresh,
      false,
    );
    await work(base);
  } finally {
    child.kill();
    await exit;
  }
}
async function post(base: string, path: string, body: object) {
  const upload = body instanceof Buffer;
  const res = await fetch(base + "/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": upload ? "application/octet-stream" : "application/json",
    },
    body: upload ? new Uint8Array(body) : JSON.stringify(body),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}
async function title(
  base: string,
  id: string,
  text: string,
  plate?: Buffer,
  start = 0,
) {
  const { token } = await post(base, "archive/titles/preview", {
    id,
    settings: {
      text,
      position: "Center",
      style: "Line",
      start,
      end: start + 1,
      typography: plate ? presets.Editorial : undefined,
    },
    plate: plate
      ? "data:image/png;base64," + plate.toString("base64")
      : undefined,
  });
  return (await post(base, "archive/titles/save", { token })).id as string;
}
function sqlite(dir: string) {
  const db = new DatabaseSync(join(dir, "history.sqlite"), { readOnly: true });
  try {
    assert.deepEqual(
      db
        .prepare("PRAGMA integrity_check")
        .all()
        .map((r) => r.integrity_check),
      ["ok"],
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    return Object.fromEntries(
      [
        "jobs",
        "imports",
        "collections",
        "members",
        "image_details",
        "titles",
        "title_plates",
      ].map((table) => [
        table,
        db.prepare("SELECT count(*) n FROM " + table).get()!.n,
      ]),
    );
  } finally {
    db.close();
  }
}
// Copy only the durable fixture library and its posters. Never take settings or scratch renders.
const portable = ["history.sqlite", "media", "imports", "renders", "posters"];
function coldCopy(from: string, to: string) {
  mkdirSync(to);
  for (const name of portable)
    cpSync(join(from, name), join(to, name), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
}
async function verify(dir: string) {
  const counts = sqlite(dir);
  const report = await checkLibrary(dir);
  for (const [key, items] of Object.entries(report))
    if (key !== "noDigest" && key !== "verified")
      assert.deepEqual(items, [], key);
  const hashes: Record<string, string> = {};
  for (const file of readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    const key = relative(dir, path);
    if (portable.includes(key.split(sep)[0])) hashes[key] = await digest(path);
  }
  return { counts, hashes };
}

test("offline cold copy restores the library and revises clean footage", async (t) => {
  const root = sandbox(t),
    source = join(root, "source"),
    backup = join(root, "backup"),
    restored = join(root, "restored");
  const variation = png("black"),
    parent = png("navy");
  const id = await generate(source, variation);
  let first = "",
    revision = "",
    parentId = "",
    frameId = "";
  await serve(source, async (base) => {
    parentId = (await post(base, "archive/import?name=Dusk.png", parent)).id;
    frameId = (
      await post(
        base,
        "archive/import?name=Night.png&parent=" + parentId,
        variation,
      )
    ).id;
    const collection = (
      await post(base, "archive/collection", { name: "Night studies" })
    ).id;
    await post(base, "archive/member", { id, collection, on: true });
    await post(base, "reaction", { id, text: "Keep this opening." });
    first = await title(base, id, "Dusk");
    revision = await title(base, first, "Night", png("white"));
  });
  const expected = await verify(source);
  assert.equal(Object.keys(expected.hashes).length, 13);
  assert.deepEqual(expected.counts, {
    jobs: 1,
    imports: 4,
    collections: 1,
    members: 1,
    image_details: 1,
    titles: 2,
    title_plates: 1,
  });
  writeFileSync(join(source, "commandcenter.txt"), "disabled-fixture-setting");
  coldCopy(source, backup);
  assert.deepEqual(await verify(backup), expected);
  coldCopy(backup, restored);
  assert.deepEqual(readdirSync(restored).sort(), [...portable].sort());
  assert.ok(!existsSync(join(restored, "commandcenter.txt")));
  assert.deepEqual(await verify(restored), expected);
  t.diagnostic(
    JSON.stringify({
      files: Object.keys(expected.hashes).length,
      counts: expected.counts,
    }),
  );
  // A database-only check still passes after losing the generated original.
  const original = join(restored, "media", id + ".mp4");
  renameSync(original, join(root, "aside.mp4"));
  assert.deepEqual(sqlite(restored), expected.counts);
  await assert.rejects(verify(restored), /missingOriginals/);
  copyFileSync(join(backup, "media", id + ".mp4"), original);
  assert.deepEqual(await verify(restored), expected);
  await serve(restored, async (base) => {
    const [clip]: Clip[] = await (await fetch(base + "/api/history")).json();
    assert.equal(clip.id, id);
    assert.equal(clip.reactions?.[0].text, "Keep this opening.");
    assert.equal(clip.frameHash, frameId);
    assert.equal(clip.noteUrl, undefined);
    const catalog = await (await fetch(base + "/api/archive")).json();
    assert.equal(
      catalog.imports.find((r: { id: string }) => r.id === clip.frameHash)
        .parent,
      parentId,
    );
    assert.equal(catalog.members[0].asset, id);
    assert.equal(catalog.members[0].collection, catalog.collections[0].id);
    const bytes = async (path: string) => {
      const r = await fetch(base + path);
      assert.ok(r.ok, path);
      return Buffer.from(await r.arrayBuffer());
    };
    assert.deepEqual(await bytes(clip.image!), variation);
    assert.deepEqual(
      await bytes("/api/archive/" + parentId + "/original"),
      parent,
    );
    const frame = (movie: Buffer, time: string) =>
      execFileSync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-i",
          "pipe:0",
          "-ss",
          time,
          "-frames:v",
          "1",
          "-pix_fmt",
          "gray",
          "-f",
          "rawvideo",
          "-",
        ],
        { input: movie },
      );
    const clean = await bytes(clip.video!);
    assert.deepEqual(clean, readFileSync(original));
    const early = frame(clean, "0.5");
    assert.equal(early.length, 640 * 360);
    const prior = await bytes("/api/archive/" + revision + "/original");
    assert.ok(frame(prior, "0.5").some((x) => x > 120));
    const next = await title(base, revision, "Morning", undefined, 1);
    const updated = await (await fetch(base + "/api/archive")).json();
    const row = updated.titles.find((r: { asset: string }) => r.asset === next);
    assert.equal(row.source, id);
    assert.equal(row.previous, revision);
    assert.equal(
      updated.titles.find((r: { asset: string }) => r.asset === revision)
        .previous,
      first,
    );
    const revised = await bytes("/api/archive/" + next + "/original");
    assert.deepEqual(frame(revised, "0.5"), early);
    assert.ok(frame(revised, "1.5").some((x) => x > 120));
  });
  const final = await verify(restored);
  assert.equal(final.counts.titles, 3);
  for (const [path, hash] of Object.entries(expected.hashes))
    if (path !== "history.sqlite") assert.equal(final.hashes[path], hash, path);
  assert.deepEqual(await verify(backup), expected);
  assert.deepEqual(await verify(source), expected);
  t.diagnostic(
    "Source, backup and restored hashes matched. SQLite passed with the original removed, archive verification failed as expected. The new revision preserved every prior media hash.",
  );
});
