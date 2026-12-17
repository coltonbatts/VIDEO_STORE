import test from "node:test";
import assert from "node:assert/strict";
import { assign, choosePair, searchText } from "../compareClips.ts";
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
