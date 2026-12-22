import type { Clip } from "./shared.ts";
import type { Film } from "./footage.ts";
import { blind, searchText } from "./compareClips.ts";
export type Reference = {
  source: string | null;
  prompt: string | null;
  notes: string | null;
  parent: string | null;
  revision: number;
};
type Import = Reference & {
  id: string;
  name: string;
  kind: string;
  at: number;
  width: number;
  height: number;
  codec: string;
  duration: number | null;
  bytes: number;
  favorite: number;
};
export type Catalog = {
  titles: {
    asset: string;
    source: string;
    previous: string | null;
    settings: string;
  }[];
  imports: Import[];
  collections: { id: number; name: string }[];
  members: { collection: number; asset: string }[];
};
export type Take = { id: string; at: number; model: string; prompt: string; seconds: number };
export type Asset = {
  take?: Take;
  film?: Film;
  filmId?: string;
  id: string;
  name: string;
  kind: string;
  at: number;
  src: string;
  poster?: string;
  favorite: boolean;
  detail: string;
  playable: boolean;
  blindLabel?: string;
  originalId?: string;
  prompt?: string;
  model?: string;
  clip?: Clip;
  file?: Import;
};
function generated(c: Clip): Asset {
  const take = c.experiment
    ? " · " + String.fromCharCode(65 + (c.slot ?? 0))
    : "";
  return {
    id: c.id,
    name: (c.experimentName || c.prompt) + take,
    kind: "Generated",
    at: c.at,
    src: c.video!,
    poster: c.thumbnail,
    favorite: !!c.favorite,
    playable: true,
    blindLabel: blind(c) ? "Blind take" + take : undefined,
    prompt: c.prompt,
    model: blind(c) || c.demo ? undefined : c.model,
    clip: c,
    detail: blind(c) ? "Blind take" + take : c.model,
  };
}
function imported(f: Import): Asset {
  const url = "/api/archive/" + f.id;
  return {
    id: f.id,
    name: f.name,
    kind:
      f.kind === "image"
        ? "Images"
        : f.kind === "render"
          ? "Finished renders"
          : "Imported video",
    at: f.at,
    src: url + "/original",
    poster: url + "/poster",
    favorite: !!f.favorite,
    playable: f.kind === "video" || f.kind === "render",

    file: f,
    detail:
      (f.kind === "render" ? "VCR · " : "") +
      (f.source && f.source !== "Unspecified" ? f.source + " · " : "") +
      f.width +
      " × " +
      f.height +
      " · " +
      f.codec,
  };
}

export function catalogAssets(
  clips: Clip[],
  data?: Catalog,
  takes: Take[] = [],
  films: Film[] = [],
): Asset[] {
  const sources = new Map(data?.titles.map((t) => [t.asset, t.source]));
  const jobs = clips.filter((c) => c.video && !c.demo).map(generated);
  const byId = new Map(jobs.map((a) => [a.id, a]));
  const files = (data?.imports ?? []).map((f) => {
    const asset = imported(f);
    const originalId = sources.get(f.id);
    if (!originalId) return asset;
    // Title metadata belongs to the render. Never inherit the source's billing or model.
    const original = byId.get(originalId);
    return {
      ...asset,
      originalId,
      blindLabel: original?.blindLabel,
      detail: original?.blindLabel
        ? original.detail + " · " + asset.detail
        : asset.detail,
    };
  });
  const saved = new Set(files.map(f => f.name));
  const local = takes.filter(t => !saved.has(t.id + ".mp4")).map((t): Asset => ({
    id: t.id, at: t.at, name: t.prompt || t.id, take: t, favorite: false,
    playable: true, src: "/api/local/" + t.id, kind: "Generated", model: t.model,
    detail: t.model + " · Local", prompt: t.prompt,
  }));
  const existing = [...jobs, ...files, ...local];
  const fileById = new Map(files.map((a) => [a.id, a]));
  const localById = new Map(local.map((a) => [a.id, a]));
  const extra: Asset[] = [];
  for (const f of films) {
    let matched: Asset | undefined = fileById.get(f.id);
    if (!matched) {
      for (const c of f.copies) {
        const media = c.path.match(/\/data\/media\/([^/]+)\.mp4$/);
        if (media && byId.has(media[1])) {
          matched = byId.get(media[1]);
          break;
        }
        const imp = c.path.match(/\/data\/(?:imports|renders)\/([^/.]+)/);
        if (imp && fileById.has(imp[1])) {
          matched = fileById.get(imp[1]);
          break;
        }
        const take = c.path.match(/\/(take-\d{8}-\d{6}-[a-f0-9]{6})\/output\.mp4$/);
        if (take && localById.has(take[1])) {
          matched = localById.get(take[1]);
          break;
        }
      }
    }
    if (matched) {
      matched.filmId = f.id;
      continue;
    }
    const isMix = f.copies.some((c) => c.path.includes("/data/mixes/"));
    const primary =
      (isMix ? f.copies.find((c) => c.path.includes("/data/mixes/")) : undefined) ??
      f.copies[0];
    if (!primary) continue;
    extra.push({
      id: f.id,
      film: f,
      filmId: f.id,
      at: Math.max(...f.copies.map((c) => c.time)),
      name: primary.prompt || primary.title,
      kind: isMix ? "Mixes" : "Local & projects",
      src: "/api/footage/" + f.id,
      favorite: false,
      playable: true,
      prompt: primary.prompt || undefined,
      model: primary.model || undefined,
      detail: [
        isMix ? "Mix" : primary.source,
        primary.model,
        f.copies.length > 1 ? f.copies.length + " copies" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return [...existing, ...extra].sort((a, b) => b.at - a.at);
}
export function demoAsset(c: Clip, name: string, favorite: boolean): Asset {
  const asset = generated(c);
  return {
    ...asset,
    kind: "Samples & demos",
    name: asset.blindLabel ? asset.name : name,
    favorite,
  };
}
export function assetText(a: Asset, label = a.detail) {
  return [
    a.name,
    a.kind,
    a.detail,
    a.file?.prompt,
    a.file?.notes,
    a.film
      ? a.film.copies
          .map((c) => [c.path, c.source, c.title, c.prompt, c.model].join(" "))
          .join(" ")
      : "",
    a.clip ? searchText(a.clip, label) : "",
  ]
    .join(" ")
    .toLowerCase();
}
