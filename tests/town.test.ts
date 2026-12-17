import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../catalog.json" with { type: "json" };
import { tapes, townStyle, townSetup } from "../town.ts";
import { price, type Model } from "../shared.ts";
const models = catalog as unknown as Model[];
test("Bellweather drafts fit the prompt field and share the 1992 preset", () => {
  assert.equal(new Set(tapes.map((t) => t.place)).size, 14);
  for (const t of tapes) {
    assert.ok(t.prompt.length + townStyle.length + 2 <= 4000);
    assert.doesNotMatch(t.prompt, /2004|MiniDV/);
  }
});
test("Bellweather solo and shared widescreen estimates use native Seedance dimensions", () => {
  const [solo] = townSetup(models, false);
  assert.equal(solo.cost, 1.223565);
  const batch = townSetup(models, true);
  assert.deepEqual(
    batch.map((x) => x.cost),
    [1.2159, 3.2, 0.8],
  );
  assert.ok(
    batch.every(
      ({ draft: d }) =>
        d.generate_audio &&
        d.duration === 8 &&
        d.resolution === "720p" &&
        d.aspect_ratio === "16:9",
    ),
  );
  const m = models.find((x) => x.id === solo.draft.model)!;
  assert.equal(price(m, solo.draft, true), null);
  assert.equal(price({ ...m, supported_aspect_ratios: [] }, solo.draft), null);
  assert.equal(
    price(
      { ...m, pricing_skus: { ...m.pricing_skus, unknown: "1" } },
      solo.draft,
    ),
    null,
  );
});

test("Seedance costs for every native shape, duration and audio setting", () => {
  const m = models.find((x) => x.id === "bytedance/seedance-2.0")!;
  const shapes = ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9"];
  for (const [resolution, rate, pixels] of [
    [
      "480p",
      7,
      [640 * 640, 752 * 560, 560 * 752, 864 * 496, 496 * 864, 992 * 432],
    ],
    [
      "720p",
      7,
      [960 * 960, 1112 * 834, 834 * 1112, 1280 * 720, 720 * 1280, 1470 * 630],
    ],
    [
      "1080p",
      7.7,
      [
        1440 * 1440,
        1664 * 1248,
        1248 * 1664,
        1920 * 1080,
        1080 * 1920,
        2206 * 946,
      ],
    ],
    [
      "4K",
      4,
      [
        2880 * 2880,
        3326 * 2494,
        2494 * 3326,
        3840 * 2160,
        2160 * 3840,
        4398 * 1886,
      ],
    ],
  ] as const) {
    for (const duration of m.supported_durations!)
      for (const generate_audio of [true, false]) {
        const base = {
          model: m.id,
          prompt: "test",
          duration,
          generate_audio,
          resolution,
        };
        for (const [i, aspect_ratio] of shapes.entries()) {
          const expected =
            (Math.ceil((pixels[i] * (24 * duration + 1)) / 1024) * rate) / 1e6;
          assert.equal(
            price(m, { ...base, aspect_ratio }),
            Number(expected.toFixed(8)),
            JSON.stringify({ ...base, aspect_ratio }),
          );
        }
        assert.equal(price(m, { ...base, aspect_ratio: "9:21" }), null);
      }
  }
  const d = townSetup(models, false)[0].draft;
  const changed = {
    ...m,
    pricing_skus: {
      video_tokens: "0.00001",
      video_tokens_without_audio: "0.000008",
    },
  };
  assert.equal(price(changed, d), 1.74795);
  assert.equal(price(changed, { ...d, generate_audio: false }), 1.39836);
  assert.equal(price(changed, { ...d, resolution: "4K" }), null);
});
