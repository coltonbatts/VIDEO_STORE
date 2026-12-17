import { checkLibrary } from "../library.ts";
import { presets } from "../typography.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import express from "express";
import { archive } from "../archive.ts";
import { composition, type Treatment } from "../titles.ts";

const settings: Treatment = {
  text: "Title: 'A' & B",
  position: "Center",
  style: "Line",
  start: 0,
  end: 1,
};
test("title timing is bounded and converted to frame indices", () => {
  const build = (patch: Partial<Treatment>) =>
    composition({ ...settings, ...patch }, 640, 360, 24, 1);
  assert.equal(build({}).environment.duration.frames, 24);
  for (const patch of [
    { start: -1 },
    { end: 1.5 },
    { text: " " },
    { start: 0.9 },
    { end: NaN },
  ])
    assert.throws(() => build(patch));
});
test(
  "VCR render keeps audio, original bytes and version lineage",
  {
    skip:
      !process.env.VCR_BIN && !existsSync(join(homedir(), ".local/bin/vcr")),
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "store-title-"));
    const db = new DatabaseSync(join(root, "history.sqlite"));
    db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,body TEXT)");
    db.prepare("INSERT INTO jobs VALUES(?,?)").run(
      "original",
      JSON.stringify({ video: "/media/original.mp4" }),
    );
    mkdirSync(join(root, "media"));
    const src = join(root, "media/original.mp4");
    const ff = (...args: string[]) =>
      execFileSync("ffmpeg", ["-v", "error", ...args]);
    ff(
      "-f",
      "lavfi",
      "-i",
      "color=black:s=640x360:r=24:d=1",
      "-f",
      "lavfi",
      "-i",
      "sine=duration=1",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      src,
    );
    const original = readFileSync(src);
    const app = express();
    app.use(express.json(), archive(root));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => {
      server.close();
      db.close();
      rmSync(root, { recursive: true, force: true });
    });
    await once(server, "listening");
    const url =
      "http://127.0.0.1:" +
      (server.address() as import("node:net").AddressInfo).port +
      "/titles/";
    async function post(route: string, body: object) {
      const r = await fetch(url + route, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error(await r.text());
      return r.json();
    }
    const plate = ff(
      "-f",
      "lavfi",
      "-i",
      "color=white:s=640x360,format=rgba",
      "-frames:v",
      "1",
      "-c:v",
      "png",
      "-f",
      "image2pipe",
      "-",
    );
    let id = "original";
    for (const text of [settings.text, "Version two"]) {
      const { token } = await post("preview", {
        id,
        ...(id === "original"
          ? { settings }
          : {
              settings: { ...settings, text, typography: presets.Editorial },
              plate: "data:image/png;base64," + plate.toString("base64"),
            }),
      });
      const preview = await fetch(url + "preview/" + token);
      const bytes = Buffer.from(await preview.arrayBuffer());
      const result = await post("save", { token });
      const row = db
        .prepare("SELECT * FROM titles WHERE asset=?")
        .get(result.id)!;
      assert.equal(row.source, "original");
      assert.equal(row.previous, id === "original" ? null : id);
      assert.equal(JSON.parse(String(row.settings)).text, text);
      if (id !== "original")
        assert.deepEqual(
          Buffer.from(
            db
              .prepare("SELECT png FROM title_plates WHERE asset=?")
              .get(result.id)!.png as Uint8Array,
          ),
          plate,
        );
      id = result.id;
      const output = join(root, "renders", id + ".mp4");
      assert.deepEqual(readFileSync(output), bytes);
      const audio = (path: string) =>
        ff("-i", path, "-map", "0:a", "-c", "copy", "-f", "hash", "-");
      assert.deepEqual(audio(src), audio(output));
      const frame = (time: string) =>
        ff(
          "-ss",
          time,
          "-i",
          output,
          "-frames:v",
          "1",
          "-pix_fmt",
          "gray",
          "-f",
          "rawvideo",
          "-",
        );
      assert.ok(frame("0.5").some((x) => x > 120));
      assert.ok(!frame("0").some((x) => x > 120));
    }
    const report = await checkLibrary(root);
    assert.deepEqual(report.invalidPlates, []);
    assert.deepEqual(report.brokenReferences, []);
    assert.deepEqual(report.missingOriginals, []);
    assert.deepEqual(report.missingPosters, ["media/original.jpg"]);
    const poster = join(root, "posters", id + ".jpg");
    renameSync(poster, join(root, "saved-poster.jpg"));
    await post("../poster", { id });
    assert.ok(readFileSync(poster).length);
    assert.deepEqual(readFileSync(src), original);
  },
);

test("studio validates typography and keeps guides out of the manifest", () => {
  for (const typography of Object.values(presets)) {
    const spec = composition(
      { ...settings, end: 2, typography },
      640,
      360,
      24,
      2,
    );
    assert.equal(spec.layers.length, 1);
    assert.equal(spec.layers[0].id, "lettering");
  }
  for (const patch of [
    { color: "red" },
    { tracking: 41 },
    { fadeIn: -1 },
    { fadeOut: 2 },
    { size: 21 },
    { y: 0 },
  ]) {
    assert.throws(() =>
      composition(
        { ...settings, typography: { ...presets.Feature, ...patch } },
        640,
        360,
        24,
        1,
      ),
    );
  }
});
