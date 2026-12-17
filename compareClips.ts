import type { Clip } from "./shared.ts";
export const blind = (c: Clip) => !!c.experiment && !c.revealed;
export const same = (a: Clip, b: Clip) => a.prompt.trim() === b.prompt.trim();
export function choosePair(clips: Clip[], initial: Clip, ids: string[]) {
  const a =
    clips.find((c) => c.id === ids[0]) ??
    clips.find((c) => c.id === initial.id) ??
    clips[0];
  const rest = clips.filter((c) => c.id !== a.id);
  const b =
    rest.find((c) => c.id === ids[1]) ??
    rest.find((c) => same(a, c)) ??
    rest[0];
  return [a, b];
}
export function assign(pair: Clip[], clip: Clip, index: number) {
  return pair[1 - index].id === clip.id
    ? [pair[1], pair[0]]
    : pair.map((c, i) => (i === index ? clip : c));
}
export function searchText(c: Clip, model: string) {
  return [
    c.prompt,
    c.experimentName,
    c.resolution,
    c.aspect_ratio,
    ...(c.reactions ?? []).map((r) => r.text),
    blind(c)
      ? "blind clip " + String.fromCharCode(65 + c.slot!)
      : model + " " + c.model,
  ]
    .join(" ")
    .toLowerCase();
}
