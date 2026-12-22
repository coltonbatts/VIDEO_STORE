import test from "node:test";
import assert from "node:assert/strict";
import { seed26, price, defaults, type Model } from "../shared";
import prompts from "../betweenPrompts.json";
test("Between Takes 2.6 estimates use output token rates and fail closed", () => {
  const m: Model = {
    id: seed26,
    name: seed26,
    created: 0,
    supported_durations: [-1, 5],
    supported_resolutions: ["720p", "1080p", "4K"],
    supported_sizes: ["1112x834", "1440x1080", "2880x2160"],
    supported_aspect_ratios: ["4:3"],
    supported_frame_images: ["first_frame"],
    required_input_modalities: ["text"],
    supported_tasks: null,
    generate_audio: true,
    pricing_skus: {
      video_tokens: "0.0000117",
      video_tokens_1080p: "0.0000128",
      video_tokens_4k: "0.0000052",
      video_tokens_with_video_input: "0.000007",
    },
  };
  assert.equal(new Set(Object.values(prompts)).size, 5);
  for (const prompt of Object.values(prompts)) {
    const d = { ...defaults(m), prompt };
    assert.equal(price(m, d), 1.2821679);
    assert.equal(price(m, { ...d, resolution: "1080p" }), 2.3522432);
    assert.equal(price(m, { ...d, resolution: "4K" }), 3.82239);
    assert.equal(price({ ...m, supported_sizes: [] }, d), null);
    assert.equal(price({ ...m, pricing_skus: {} }, d), null);
  }
});
