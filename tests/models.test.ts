import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../catalog.json" with { type: "json" };
import type { Clip, Model } from "../shared.ts";
import {
  describeModel,
  matchesGoal,
  matchesModelSearch,
  modelTrackRecord,
} from "../modelGuide.ts";

const models = catalog as unknown as Model[];
const get = (id: string) => models.find((m) => m.id === id)!;

test("model guide describes all usable catalog models with accurate pricing, capabilities, and caveats", () => {
  const usable = models
    .map((m) => describeModel(m, false))
    .filter((info) => info.usable);
  assert.equal(usable.length, 19);

  const happywan = describeModel(get("alibaba/happywan"), false);
  assert.equal(happywan.minPrice, 0.1);
  assert.equal(happywan.tier, "study");
  assert.equal(happywan.has43, true);
  assert.equal(happywan.hasAudio, true);
  assert.equal(happywan.audioPricing, "included");
  assert.equal(happywan.maxDuration, 45);
  assert.match(happywan.rateSummary, /480p \$0\.05\/s.*audio included/);

  const veoLite = describeModel(get("google/veo-3.1-lite"), false);
  assert.equal(veoLite.minPrice, 0.12);
  assert.equal(veoLite.has43, false);
  assert.equal(veoLite.audioPricing, "extra");
  assert.match(veoLite.rateSummary, /audio \$0\.05–\$0\.08\/s/);

  const veoFull = describeModel(get("google/veo-3.1"), false);
  assert.equal(veoFull.minPrice, 0.8);
  assert.equal(veoFull.tier, "hero");
  assert.equal(veoFull.has4k, true);
  assert.match(veoFull.rateSummary, /720p \$0\.20\/s.*1080p \$0\.20\/s/);

  const grokLite = describeModel(get("x-ai/grok-imagine-video-1.5-lite"), true);
  assert.equal(grokLite.minPrice, 0.03);
  assert.equal(grokLite.tier, "sketch");
  assert.match(grokLite.rateSummary, /\+\$0\.01\/image/);

  const mischief = describeModel(get("tbc/mischief-1"), false);
  assert.equal(mischief.usable, true);
  assert.equal(mischief.canText, false);
  assert.equal(mischief.canImage, true);
  assert.equal(mischief.minPrice, 0.015);
  assert.equal(mischief.modesLabel, "Image only");
});

test("model guide explains unavailable models and handles unknown future models gracefully", () => {
  const seedance = describeModel(get("bytedance/seedance-2.5"), false);
  assert.equal(seedance.usable, true);
  assert.equal(describeModel(get("bytedance/seedance-2.5"), true).usable, false);

  const avatar = describeModel(get("heygen/heygen-avatar-6"), false);
  assert.equal(avatar.usable, false);
  assert.match(avatar.unavailableReason!, /avatar/i);

  const edit = describeModel(get("runway/aleph-2"), false);
  assert.equal(edit.usable, false);
  assert.match(edit.unavailableReason!, /editor/i);

  const unknown: Model = {
    id: "future-lab/vision-9",
    name: "Future Lab: Vision 9",
    created: Math.floor(Date.now() / 1000),
    supported_resolutions: ["720p", "1080p"],
    supported_durations: [3, 6],
    supported_aspect_ratios: ["16:9", "4:3"],
    supported_frame_images: ["first_frame"],
    required_input_modalities: ["text"],
    supported_tasks: ["generate"],
    generate_audio: false,
    pricing_skus: { duration_seconds_720p: "0.04", duration_seconds_1080p: "0.08" },
  };
  const info = describeModel(unknown, false);
  assert.equal(info.usable, true);
  assert.equal(info.minPrice, 0.12);
  assert.equal(info.has43, true);
  assert.equal(info.profile, undefined);
  assert.ok(info.tagline.length > 0);
  assert.ok(info.bestFor.length > 0);
});

test("personal track record excludes demo, unfinished, and unrevealed blind experiments", () => {
  const history = [
    // Unrevealed blind experiment (even with a favorite heart!) must NEVER leak.
    {
      id: "blind-1",
      model: "alibaba/wan-3.0",
      video: "/media/blind-1.mp4",
      demo: false,
      experiment: "exp-1",
      revealed: false,
      favorite: true,
    },
    // Revealed blind experiment clip counts.
    {
      id: "rev-1",
      model: "alibaba/happywan",
      video: "/media/rev-1.mp4",
      demo: false,
      experiment: "exp-2",
      revealed: true,
      favorite: true,
    },
    // Standalone real Create clip counts.
    {
      id: "solo-1",
      model: "alibaba/happywan",
      video: "/media/solo-1.mp4",
      demo: false,
      favorite: false,
    },
    // Demo clip must not count.
    {
      id: "demo-1",
      model: "google/veo-3.1-lite",
      video: "/samples/0.mp4",
      demo: true,
      favorite: true,
    },
    // Pending / unfinished real clip without video must not count.
    {
      id: "pending-1",
      model: "runway/gen-4.5",
      demo: false,
      favorite: true,
    },
  ] as unknown as Clip[];

  const records = modelTrackRecord(history);
  assert.equal(records["alibaba/wan-3.0"], undefined);
  assert.equal(records["google/veo-3.1-lite"], undefined);
  assert.equal(records["runway/gen-4.5"], undefined);
  assert.deepEqual(records["alibaba/happywan"], { clips: 2, favorites: 1 });
});

test("goal filters and search match model strengths, framing, audio, and personal notes", () => {
  const runway = describeModel(get("runway/gen-4.5"), false);
  const happywan = describeModel(get("alibaba/happywan"), false);
  const veoFull = describeModel(get("google/veo-3.1"), false);

  assert.equal(matchesGoal(happywan, "budget"), true);
  assert.equal(matchesGoal(happywan, "analog43"), true);
  assert.equal(matchesGoal(happywan, "long"), true);
  assert.equal(matchesGoal(happywan, "uhd"), false);

  assert.equal(matchesGoal(runway, "analog43"), false);
  assert.equal(matchesGoal(runway, "audio"), false);
  assert.equal(matchesGoal(veoFull, "uhd"), true);
  assert.equal(matchesGoal(veoFull, "budget"), false);

  assert.equal(matchesModelSearch(runway, "physics camera"), true);
  assert.equal(matchesModelSearch(happywan, "4:3 audio"), true);
  assert.equal(
    matchesModelSearch(happywan, "fluorescent grain", "Great fluorescent grain"),
    true,
  );
  assert.equal(matchesModelSearch(runway, "fluorescent grain", ""), false);
});
