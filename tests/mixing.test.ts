import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { mixing, validMix, type Mix } from "../mixing.ts";

const preset: Mix = {
  plate: "a".repeat(64),
  screen: "b".repeat(64),
  asset: "Portal",
  motion: "Rise",
  sound: "Silent",
  seconds: 3,
  x: 50,
  y: 60,
  tilt: -45,
  size: 220,
};

test("mix settings accept Library IDs and bounded Blender controls", () => {
  assert.ok(validMix(preset));
  assert.ok(
    validMix({
      ...preset,
      asset: "Receiver",
      motion: "Still",
      sound: "Screen",
      seconds: 10,
    }),
  );
  for (const patch of [
    { plate: "/tmp/test.mp4" },
    { screen: "../clip" },
    { asset: "scene.blend" },
    { seconds: 300 },
    { x: 101 },
    { y: -1 },
    { size: 0 },
    { tilt: 1.5 },
    { motion: "run" },
    { sound: "file" },
  ]) {
    assert.ok(!validMix({ ...preset, ...patch } as Mix));
  }
});

test("stale clips and arbitrary paths never reach the renderer", async (t) => {
  const app = express();
  let calls = 0;
  app.use(
    express.json(),
    mixing(async (id) => {
      calls++;
      return id === preset.plate ? "/clip.mp4" : undefined;
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const url = "http://127.0.0.1:" + addr.port + "/";
  const post = (m: Mix) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(m),
    });
  assert.equal((await post({ ...preset, screen: "/clip.mp4" })).status, 400);
  assert.equal(calls, 0);
  assert.equal((await post(preset)).status, 409);
  assert.equal(calls, 2);
  assert.equal((await (await fetch(url)).json()).busy, false);
});

test("impossible objects take the same Library clips with bounded effects", () => {
  for (const asset of ["Mercury", "Feedback", "Atrium", "Coil"] as const) {
    for (const effect of [0, 50, 100])
      assert.ok(validMix({ ...preset, asset, effect }));
    for (const effect of [-1, 101, 2.5, NaN])
      assert.ok(!validMix({ ...preset, asset, effect }));
  }
});
