import test from "node:test";
import assert from "node:assert/strict";
import { catalogAssets, assetText, type Catalog } from "../assets.ts";
import { assign, choosePair, same, searchText } from "../compareClips.ts";
import type { Clip } from "../shared.ts";
const a = { id: "first", model: "seedance", prompt: "Fog" } as Clip;
const b = { ...a, id: "second", prompt: "Rain" };
const c = {
  ...a,
  id: "third",
  experiment: "test",
  experimentName: "Laundry",
  slot: 0,
  model: "wan",
};
test("Compare prefers a matching take and preserves deliberate selections", () => {
  assert.deepEqual(choosePair([a, b, c], a, []), [a, c]);
  assert.deepEqual(choosePair([a, b, c], a, [b.id, a.id]), [b, a]);
  assert.deepEqual(assign([a, b], c, 1), [a, c]);
  assert.deepEqual(assign([a, b], b, 0), [b, a]);
});
test("Blind takes are searchable by experiment and prompt without revealing models", () => {
  const text = searchText(c, "wan");
  assert.match(text, /fog laundry/);
  assert.doesNotMatch(text, /wan/);
  assert.match(searchText({ ...c, revealed: true }, "wan"), /wan/);
});

const catalog: Catalog = {
  collections: [],
  members: [],
  titles: [{ asset: "cut", source: "movie", previous: null, settings: "{}" }],
  imports: ["image", "video", "render"].map((kind, i) => ({
    id: ["photo", "movie", "cut"][i],
    kind,
    name: ["Still", "Dawn.mov", "Daybreak"][i],
    at: i,
    width: 640,
    height: 480,
    codec: "fixture",
    duration: i ? 4 : null,
    bytes: 80,
    favorite: 0,
    source: null,
    notes: i ? null : "floral",
    prompt: null,
    parent: null,
    revision: 0,
  })),
};
test("Store and Compare share file IDs, while stills, demos and incomplete jobs stay out of playback", () => {
  const assets = catalogAssets(
    [a, { ...b, video: "/sample", demo: true }],
    catalog,
  );
  assert.equal(assets.length, 3);
  assert.match(assetText(assets[2]), /floral/);
  const movies = assets.filter((x) => x.playable);
  assert.deepEqual(
    movies.map((x) => x.id),
    ["cut", "movie"],
  );
  const [cut, movie] = movies;
  assert.equal(cut.originalId, movie.id);
  assert.equal(movie.src, "/api/archive/movie/original");
  assert.ok(movies.every((x) => !x.model && !x.prompt && !x.clip));
  assert.equal(same(cut, movie), false);
  assert.deepEqual(choosePair([], a, []), []);
  assert.deepEqual(choosePair([movie], a, ["missing"]), [movie]);
  const mixed = catalogAssets(
    [{ ...a, video: "/clip", at: 1 }],
    catalog,
  ).filter((x) => x.playable);
  assert.deepEqual(
    choosePair(mixed, cut, []).map((x) => x.id),
    ["cut", "movie"],
  );
  assert.deepEqual(
    choosePair(mixed, cut, ["movie", "cut"]).map((x) => x.id),
    ["movie", "cut"],
  );
});
test("Blind source and its title have no searchable or filterable model or charge", () => {
  const job = {
    ...c,
    video: "/take",
    cost: 3.72,
    model: "secret-engine",
    reactions: [{ id: "r", at: 1, text: "peculiar" }],
  };
  const linked = {
    ...catalog,
    titles: [{ ...catalog.titles[0], source: job.id }],
  };
  const assets = catalogAssets([job], linked);
  const original = assets.find((x) => x.id === job.id)!;
  const render = assets.find((x) => x.id === "cut")!;
  assert.match(assetText(original), /peculiar/);
  for (const x of [original, render]) {
    assert.equal(x.model, undefined);
    assert.equal(x.blindLabel, "Blind take · A");
    assert.doesNotMatch(assetText(x, "secret-engine"), /secret-engine|3\.72/);
  }
  const revealed = catalogAssets([{ ...job, revealed: true }], linked);
  assert.equal(revealed.find((x) => x.id === job.id)?.model, job.model);
  assert.equal(revealed.find((x) => x.id === "cut")?.blindLabel, undefined);
});
