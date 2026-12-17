import type { Clip } from "./shared.ts";
export const blind = (c: Clip) => !!c.experiment && !c.revealed;
type Take = { id: string; prompt?: string; originalId?: string };
export const same = (a: Take, b: Take) =>
  !!a.prompt?.trim() && a.prompt.trim() === b.prompt?.trim();
export function choosePair<T extends Take>(
  clips: T[],
  initial: Take,
  ids: string[],
) {
  if (!clips.length) return [];
  const a =
    clips.find((c) => c.id === ids[0]) ??
    clips.find((c) => c.id === initial.id) ??
    clips[0];
  const rest = clips.filter((c) => c.id !== a.id);
  const b =
    rest.find((c) => c.id === ids[1]) ??
    rest.find((c) => c.id === a.originalId || c.originalId === a.id) ??
    rest.find((c) => same(a, c)) ??
    rest[0];
  return b ? [a, b] : [a];
}
export function assign<T extends Take>(pair: T[], clip: T, index: number) {
  return pair[1 - index]?.id === clip.id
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
