import test from "node:test";
import assert from "node:assert/strict";
import { coalesce } from "../sync.ts";

test("slow scans never overlap and changes during a scan get one follow-up", async () => {
  let calls = 0;
  let running = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sync = coalesce(async () => {
    assert.equal(running, false);
    running = true;
    calls++;
    await gate;
    running = false;
  });
  const initial = sync();
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(sync(), initial);
  assert.equal(sync(), initial);
  release();
  await initial;
  assert.equal(calls, 2);
  await sync();
  assert.equal(calls, 3);
});

test("a failed scan does not lock out subsequent attempts", async () => {
  let failed = false;
  const sync = coalesce(async () => {
    if (!failed) {
      failed = true;
      throw Error("offline");
    }
  });
  await assert.rejects(sync(), /offline/);
  await sync();
});
