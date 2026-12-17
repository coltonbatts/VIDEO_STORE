import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import catalog from "../catalog.json" with { type: "json" };
import { defaults, price, budget, type Clip, type Model } from "../shared.ts";
import { createLab } from "../lab.ts";
const get = (id: string) =>
  catalog.find((x) => x.id === id) as unknown as Model;
const wan = get("alibaba/wan-3.0");
const draft = { ...defaults(wan), prompt: "Sunset" };
const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
test("supported prices include fractional cents, audio and image fees", () => {
  assert.equal(price(wan, draft), 0.1);
  const m = get("tbc/mischief-1");
  assert.equal(price(m, defaults(m)), null);
  assert.equal(price(m, defaults(m), true), 0.015);
  const grok = get("x-ai/grok-imagine-video-1.5-lite");
  assert.equal(price(grok, { ...defaults(grok), duration: 3, image }), 0.07);
  const veo = get("google/veo-3.1-lite");
  assert.equal(price(veo, defaults(veo)), 0.12);
  assert.equal(price(veo, { ...defaults(veo), generate_audio: true }), 0.2);
  assert.equal(
    price(
      { ...wan, pricing_skus: { ...wan.pricing_skus, unknown: "1" } },
      draft,
    ),
    null,
  );
  assert.equal(price(wan, { ...draft, duration: -1 }), null);
});
test("monthly rollover retains uncertain holds, skips demo and enforces key cap", () => {
  const at = Date.UTC(2026, 2, 1);
  const jobs = [
    { at: at - 1, cost: 4 },
    { at, cost: 1 },
    { at, demo: true, cost: 2 },
    { at: at - 1, estimate: 0.2 },
  ] as unknown as Clip[];
  assert.equal(budget(jobs, undefined, at).remaining, 18.8);
  const info = { limit: 20, limit_remaining: 0.21, limit_reset: "monthly" };
  assert.equal(budget(jobs, info, at).remaining, 0.01);
  assert.throws(() => budget([], { ...info, limit: 21 }));
  assert.throws(() => budget([], { ...info, limit_reset: "daily" }));
});
function suite(t: import("node:test").TestContext) {
  const dir = mkdtempSync(tmpdir() + "/videolab-");
  const state = {
    posts: [] as any[],
    notifications: 0,
    remaining: 20,
    broken: false,
    unknown: false,
    offline: false,
    model: structuredClone(wan),
    status: "completed",
  };
  const remote: typeof fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith("/models"))
      return Response.json({
        data: state.offline
          ? []
          : [state.model, get("x-ai/grok-imagine-video-1.5-lite")],
      });
    if (u.endsWith("/key"))
      return Response.json({
        data: {
          limit: 20,
          limit_reset: "monthly",
          limit_remaining: state.remaining,
        },
      });
    if (u.endsWith("/videos")) {
      state.posts.push(JSON.parse(String(init?.body)));
      if (state.unknown) throw Error("Timed out");
      return Response.json({ polling_url: u + "/abc" });
    }
    if (u.endsWith("/abc"))
      return Response.json({
        status: state.status,
        usage: { cost: 0.095 },
        unsigned_urls: [u + "/content?index=0"],
      });
    assert.ok(u.endsWith("/content?index=0"));
    return new Response(new Uint8Array([1, 2, 3]), {
      status: state.broken ? 503 : 200,
    });
  };
  const open = () =>
    createLab(dir, "mock", remote, () => state.notifications++);
  let lab = open();
  t.after(() => {
    lab.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    dir,
    state,
    lab,
    restart() {
      lab.close();
      lab = open();
      return lab;
    },
  };
}
test("confirmation is single use, pending job survives restart, image and clip persist", async (t) => {
  const { state, lab, restart, dir } = suite(t);
  const q = await lab.quote({ ...draft, image });
  assert.equal(state.posts.length, 0);
  const id = await lab.submit(q.token);
  await assert.rejects(lab.submit(q.token));
  assert.equal(state.posts.length, 1);
  assert.equal(state.posts[0].frame_images[0].image_url.url, image);
  assert.equal((await lab.balance()).held, 0.1);
  const resumed = restart();
  resumed.favorite(id, true);
  await resumed.tick();
  const c = resumed.history()[0];
  assert.equal(c.cost, 0.095);
  assert.equal(c.favorite, true);
  assert.equal(readFileSync(dir + c.video).length, 3);
  assert.equal(
    readFileSync(dir + c.image).toString("base64"),
    image.split(",")[1],
  );
  assert.equal((await resumed.balance()).remaining, 19.905);
});
test("a clip above the reminder amount can be confirmed within budget", async (t) => {
  const { lab, state } = suite(t);
  const q = await lab.quote({ ...draft, duration: 6 });
  assert.equal(q.estimate, 0.3);
  assert.equal(state.posts.length, 0);
  await lab.submit(q.token);
  assert.equal(state.posts.length, 1);
  assert.equal((await lab.balance()).remaining, 19.7);
  state.remaining = 0.59;
  await assert.rejects(lab.quote({ ...draft, duration: 6 }), /monthly budget/);
});
test("changes to price, key funds, offline data block submissions", async (t) => {
  const { lab, state } = suite(t);

  const q = await lab.quote(draft);
  state.model.pricing_skus.duration_seconds_480p = ".06";
  await assert.rejects(lab.submit(q.token));
  const next = await lab.quote(draft);
  state.remaining = 0.11;
  await assert.rejects(lab.submit(next.token));
  state.offline = true;
  state.remaining = 5;
  await assert.rejects(lab.quote(draft));
  assert.equal(state.posts.length, 0);
});
test("download retries never resubmit or reserve settled costs", async (t) => {
  const { lab, state } = suite(t);
  const id = await lab.submit((await lab.quote(draft)).token);
  state.broken = true;
  await lab.tick();
  assert.equal(lab.history()[0].status, "download failed");
  assert.equal((await lab.balance()).held, 0);
  state.broken = false;
  await lab.retry(id);
  assert.equal(lab.history()[0].status, "completed");
  assert.equal(state.posts.length, 1);
});
test("ambiguous POST is held and never automatically retried", async (t) => {
  const { lab, state, restart } = suite(t);
  state.unknown = true;
  await lab.submit((await lab.quote(draft)).token);
  const resumed = restart();
  await resumed.tick();
  assert.equal((await resumed.balance()).held, 0.1);
  const id = resumed.history()[0].id;
  assert.throws(() => resumed.settle(id, -1));
  resumed.settle(id, 0.08);
  assert.equal((await resumed.balance()).remaining, 19.92);
  assert.throws(() => resumed.settle(id, 0));
  assert.equal(state.posts.length, 1);
});

test("lifetime keys respect local and provider spending without double counting", () => {
  const key = {
    limit: 50,
    limit_reset: null,
    limit_remaining: 45,
    usage_monthly: 5,
  };
  const jobs = [
    { at: Date.now(), cost: 3 },
    { at: Date.now(), estimate: 0.25 },
  ] as unknown as Clip[];
  assert.equal(budget(jobs, key).remaining, 14.75);
  assert.equal(budget(jobs, { ...key, usage_monthly: 1 }).remaining, 16.75);
  assert.equal(budget(jobs, { ...key, limit_remaining: 1 }).remaining, 0.75);
  assert.equal(budget([], { ...key, usage_monthly: 20 }).remaining, 0);
  assert.throws(() => budget([], { ...key, usage_monthly: undefined }));
  assert.throws(() => budget([], { ...key, limit: 51 }));
  assert.throws(() => budget([], { ...key, limit: 0 }));
});
const batch = {
  name: "The Carpet Department",
  prompt: "Carpet",
  image,
  runs: [draft, defaults(get("x-ai/grok-imagine-video-1.5-lite"))],
};
test("one single-use confirmation groups two models with identical inputs and stable blind slots", async (t) => {
  const { state, lab, restart } = suite(t);
  const q = await lab.experiment(batch);
  assert.deepEqual(q.prices, [0.1, 0.03]);
  assert.equal(q.estimate, 0.13);
  assert.equal(state.posts.length, 0);
  const id = await lab.submit(q.token);
  await assert.rejects(lab.submit(q.token));
  assert.equal(state.posts.length, 2);
  for (const post of state.posts) {
    assert.equal(post.prompt, "Carpet");
    assert.equal(post.frame_images[0].image_url.url, image);
    assert.equal(post.slot, undefined);
    assert.equal(post.experiment, undefined);
  }
  assert.equal((await lab.balance()).held, 0.13);
  const clips = lab.history();
  assert.ok(clips.every((c) => c.experiment === id && !c.revealed));
  assert.deepEqual(clips.map((c) => c.slot).sort(), [0, 1]);
  lab.favorite(clips[0].id, true);
  const resumed = restart();
  await resumed.tick();
  resumed.reveal(id);
  const result = resumed.history();
  assert.ok(
    result.every(
      (c) =>
        c.revealed &&
        c.video &&
        c.slot === clips.find((x) => x.id === c.id)?.slot,
    ),
  );
  assert.ok(result.find((c) => c.id === clips[0].id)?.favorite);
  assert.equal((await resumed.balance()).remaining, 19.81);
});
test("batch budget, price drift, duplicate models, and remaining funds checked before any POST", async (t) => {
  const { state, lab } = suite(t);
  await assert.rejects(lab.experiment({ ...batch, runs: [draft, draft] }));
  const q = await lab.experiment(batch);
  state.remaining = 0.12;
  await assert.rejects(lab.submit(q.token));
  await assert.rejects(lab.experiment(batch));
  state.remaining = 20;
  const again = await lab.experiment(batch);
  state.model.pricing_skus.duration_seconds_480p = ".07";
  await assert.rejects(lab.submit(again.token));
  assert.equal(state.posts.length, 0);
});
test("personal reactions preserve exact words across restarts without provider calls", async (t) => {
  const { lab, state, restart } = suite(t);
  const id = await lab.submit((await lab.quote(draft)).token);
  assert.throws(() => lab.react(id, "too early"));
  await lab.tick();
  assert.throws(() => lab.react(id, "  "));
  lab.react(id, "Strangely familiar.\nLike a home movie.");
  lab.react(id, "I keep noticing the light.");
  assert.deepEqual(
    restart()
      .history()[0]
      .reactions?.map((r) => r.text),
    ["Strangely familiar.\nLike a home movie.", "I keep noticing the light."],
  );
  assert.equal(state.posts.length, 1);
});

test("Library notifications follow durable downloads, including retries, exactly once", async (t) => {
  const { state, lab, restart } = suite(t);
  state.status = "pending";
  const id = await lab.submit((await lab.quote(draft)).token);
  await lab.tick();
  assert.equal(state.notifications, 0);
  state.status = "completed";
  state.broken = true;
  await lab.tick();
  assert.equal(state.notifications, 0);
  state.broken = false;
  await lab.retry(id);
  assert.equal(state.notifications, 1);
  const resumed = restart();
  await resumed.tick();
  assert.equal(state.notifications, 1);
  await resumed.submit((await resumed.quote(draft)).token);
  await Promise.all([resumed.tick(), resumed.tick()]);
  assert.equal(state.notifications, 2);
});

test("Seedance 2.0 quote matches the recorded square laundromat charge and enforces funds", async (t) => {
  const { lab, state } = suite(t);
  state.model = get("bytedance/seedance-2.0");
  const input = {
    ...defaults(state.model),
    prompt: "Laundromat",
    duration: 4,
    resolution: "480p",
    aspect_ratio: "1:1",
  };
  assert.equal((await lab.quote(input)).estimate, 0.2716);
  state.remaining = 0.27;
  await assert.rejects(lab.quote(input));
  assert.equal(state.posts.length, 0);
});
