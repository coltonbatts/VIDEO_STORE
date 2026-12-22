import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { localRoutes } from "../local.ts";

test("the series page links only to local clips and its route stays inside the series folder", async (t) => {
  const entries = JSON.parse(readFileSync("surreal.json", "utf8"));
  assert.equal(new Set(entries.map((e: any) => e.id)).size, entries.length);
  for (const e of entries) {
    assert.ok(e[e.first], e.id + " opens on a version it has");
    for (const src of [e.forwards, e.backwards].filter(Boolean))
      assert.match(src, /^\/api\/local\/(series\/[a-z0-9-]+\.mp4|take-\d{8}-\d{6}-[a-f0-9]{6})$/);
  }
  const server = express().use("/api/local", localRoutes()).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((done) => server.once("listening", done));
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/local/series/";
  for (const name of ["README.md", "..%2Fmodel%2Fx.mp4", "..%2f..%2fVIDEO_STORE%2fdata%2fa.mp4", "a..mp4", ".mp4"])
    assert.equal((await fetch(base + name)).status, 404, name);
});
