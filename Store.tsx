import { TitleEditor } from "./TitleEditor";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { Heart, Plus, Upload, X, Search, RefreshCcw } from "lucide-react";
import { type Clip, money } from "./shared";
import { blind } from "./compareClips";
import type { Film, Inventory } from "./footage";
import "./store.css";
import { Cover, shape } from "./Thumb";
import { catalogAssets, assetText, type Take, type Asset, type Catalog, type Reference } from "./assets";
const pageSize = 120;

export function Store({
  clips,
  favorites,
  api,
  load,
  compare,
  useFrame,
  initialKind,
}: {
  clips: Clip[];
  favorites: boolean;
  api: (path: string, body?: object) => Promise<any>;
  load: () => Promise<void>;
  compare: (ids: string[]) => void;
  useFrame: (file: Blob, destination: "Create" | "Experiment") => Promise<void>;
  initialKind?: string;
}) {
  const [data, set] = useState<Catalog>(),
    [query, search] = useState(""),
    [kind, filter] = useState(initialKind || "All media"),
    [group, pick] = useState(0),
    [selected, select] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [scanning, setScanning] = useState(false),
    [missing, fail] = useState(false);
  useEffect(() => {
    if (initialKind) filter(initialKind);
  }, [initialKind]);
  const [repairs, offer] = useState<Record<string, File>>({});
  const [ratios, measure] = useState<Record<string, number>>({});
  const [posters, markPoster] = useState<Record<string, string>>({});
  const [draft, edit] = useState<Reference>(),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!draft) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [draft]);
  const variation = useRef<HTMLInputElement>(null);
  function open(id: string) {
    if (
      saving ||
      busy ||
      (draft && !window.confirm("Discard unsaved reference changes?"))
    )
      return;
    edit(undefined);
    say("");
    select(id);
  }
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const refresh = async () => set(await api("archive"));
  const report = (e: unknown) =>
    say(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    refresh().catch(report);
  }, []);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
    fail(false);
    if (selected) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selected]);
  const [takes, setTakes] = useState<Take[]>([]);
  const [films, setFilms] = useState<Film[]>([]);
  async function scanFootage() {
    setScanning(true);
    try {
      const inv: Inventory = await api("footage");
      setFilms(inv.films ?? []);
    } catch {
      // Recovery mode or unavailable footage index; Store still shows archive + history.
    } finally {
      setScanning(false);
    }
  }
  useEffect(() => {
    void scanFootage();
  }, []);
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function update() {
      try {
        const rows = await api("local/catalog");
        if (!stopped) setTakes(rows);
      } catch {
        if (!stopped) say("Local takes unavailable. Retrying…");
      }
      if (!stopped) timer = window.setTimeout(update, 15000);
    }
    void update();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, []);
  const assets = useMemo(
    () => catalogAssets(clips, data, takes, films),
    [clips, data, takes, films],
  );
  const active = assets.find((a) => a.id === selected);
  const memberships = useMemo(() => {
    const groups = new Map<number, Set<string>>();
    for (const { asset, collection } of data?.members ?? []) {
      if (!groups.has(collection)) groups.set(collection, new Set());
      groups.get(collection)!.add(asset);
    }
    return groups;
  }, [data]);
  const member = (id: string, g: number) => memberships.get(g)?.has(id);
  const term = query.trim().toLowerCase();
  const visible = useMemo(() => assets.filter(
    (a) =>
      (!favorites || a.favorite) &&
      (!group || memberships.get(group)?.has(a.id)) &&
      (kind === "All media" ||
        kind === a.kind ||
        (kind === "Midjourney" && a.file?.source === "Midjourney")) &&
      (!term || assetText(a).includes(term)),
  ), [assets, favorites, group, memberships, kind, term]);
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const pages = Math.ceil(visible.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  useEffect(() => setPage(0), [term, kind, group, favorites]);
  function navigate(next: number) {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
  }
  const pagination = pages > 1 && (
    <div className="catalogPages">
      <button disabled={!current} onClick={() => navigate(current - 1)}>Previous</button>
      <label>
        Page{" "}
        <select aria-label="Catalog page" value={current} onChange={e => navigate(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
        </select>{" "}of {pages}
      </label>
      <button disabled={current + 1 >= pages} onClick={() => navigate(current + 1)}>Next</button>
    </div>
  );
  async function star(a: Asset) {
    await api(a.clip ? "favorite" : "archive/favorite", {
      id: a.id,
      favorite: !a.favorite,
    });
    await (a.clip ? load() : refresh());
  }
  const heart = (a: Asset) => (
    <button
      aria-label={"Favorite " + a.name}
      aria-pressed={a.favorite}
      onClick={() => star(a).catch(report)}
    >
      <Heart fill={a.favorite ? "currentColor" : "none"} />
    </button>
  );
  async function toggle(id: string, collection: number) {
    await api("archive/member", {
      id,
      collection,
      on: !member(id, collection),
    });
    await refresh();
  }
  async function create() {
    const name = window.prompt("Collection name")?.trim();
    if (!name) return;
    const { id } = await api("archive/collection", { name });
    if (active && !member(active.id, id)) await toggle(active.id, id);
    else await refresh();
    if (!active) pick(id);
  }
  async function upload(file: File, parent = "", restore = "") {
    const response = await fetch(
      "/api/archive/import?name=" +
        encodeURIComponent(file.name) +
        (parent ? "&parent=" + parent : "") +
        (restore ? "&restore=" + restore : ""),
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
      },
    );
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  }
  function dismissRepair(id: string) {
    offer((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }
  async function restoreOriginal(id: string, file: File) {
    wait(true);
    try {
      const result = await upload(file, "", id);
      if (!result.restored && !result.duplicate)
        throw Error("Could not restore the original.");
      dismissRepair(id);
      fail(false);
      say(
        result.restored
          ? "Original restored. Details and collection links unchanged."
          : "Original already verified.",
      );
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  function repairOptions() {
    return Object.entries(repairs).map(([id, file]) => (
      <div key={id} className="storeInfo">
        <span>
          {file.name} matches a missing original. Restore it with these exact
          bytes?
        </span>
        <button
          className="ink"
          disabled={busy}
          onClick={() => restoreOriginal(id, file)}
        >
          Restore original
        </button>
        <button disabled={busy} onClick={() => dismissRepair(id)}>
          Cancel
        </button>
      </div>
    ));
  }
  async function rebuild(a: Asset) {
    wait(true);
    try {
      await api("archive/poster", { id: a.id });
      const src = a.file ? a.poster : "/media/" + a.id + ".jpg";
      markPoster((prev) => ({
        ...prev,
        [a.id]: src + "?rebuilt=" + Date.now(),
      }));
      say("Poster regenerated.");
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  async function add(files: File[], parent = "") {
    if (!files.length || busy) return;
    wait(true);
    const errors: string[] = [];
    let duplicates = 0,
      missingCount = 0;
    for (const [i, file] of files.entries()) {
      say("Importing " + (i + 1) + " of " + files.length + " · " + file.name);
      try {
        const result = await upload(file, parent);
        if (result.missing) {
          missingCount++;
          offer((prev) => ({ ...prev, [result.id]: file }));
          continue;
        }
        if (result.duplicate) {
          duplicates++;
          if (parent) continue;
        }
        if (group && !member(result.id, group))
          await api("archive/member", {
            id: result.id,
            collection: group,
            on: true,
          });
      } catch (e) {
        errors.push(file.name + " — " + String(e));
      }
    }
    wait(false);
    if (!parent) {
      setPage(0);
      filter("All media");
      search("");
    }
    say(
      [
        files.length - errors.length - duplicates - missingCount + " imported",
        duplicates
          ? duplicates +
            (parent
              ? " already in Store · links unchanged"
              : " already in Store")
          : "",
        ...errors,
      ]
        .filter(Boolean)
        .join(" · "),
    );
    await refresh();
  }
  async function frame(a: Asset, destination: "Create" | "Experiment") {
    wait(true);
    say("");
    try {
      const r = await fetch(a.src);
      if (!r.ok) throw Error("Source image unavailable.");
      const file = await r.blob();
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          !file.size || file.size > 8388608)
        throw Error("Choose a JPEG, PNG or WebP up to 8 MB.");
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const id = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
      if (id !== a.id) throw Error("The original file has changed. Check the library before using this frame.");
      await useFrame(file, destination);
    } finally {
      wait(false);
    }
  }
  const c = active?.clip;
  const ref = active?.kind === "Images" ? active.file : undefined;
  const fields = draft ?? ref;
  function change(patch: Partial<Reference>) {
    if (!fields) return;
    edit({ ...fields, ...patch });
    say("");
  }
  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      await api("archive/reference", {
        id: selected,
        source: draft.source ?? "Unspecified",
        prompt: draft.prompt ?? "",
        notes: draft.notes ?? "",
        parent: draft.parent,
        revision: draft.revision,
      });
      await refresh();
      edit(undefined);
      say("Reference saved");
    } finally {
      setSaving(false);
    }
  }
  const titles = data?.titles ?? [];
  const title = titles.find((t) => t.asset === selected);
  const original = assets.find(a => a.id === active?.originalId);
  const lineage: { asset: Asset; label: string }[] = [];
  if (active) {
    const index = new Map(assets.map((a) => [a.id, a]));
    const source = title ? index.get(title.source) : undefined;
    if (source) lineage.push({ asset: source, label: "Original footage" });
    let ancestor = ref?.parent ?? c?.frameHash ?? source?.clip?.frameHash;
    while (ancestor) {
      const asset = index.get(ancestor);
      if (!asset) break;
      lineage.unshift({
        asset,
        label:
          asset.id === (c ?? source?.clip)?.frameHash
            ? "First frame"
            : lineage.length
              ? "Ancestor"
              : "Parent",
      });
      ancestor = asset.file?.parent ?? undefined;
    }
    const revisions = new Map(titles.map((t) => [t.asset, t]));
    let previous = title?.previous;
    while (previous) {
      const asset = index.get(previous);
      if (!asset) break;
      lineage.push({ asset, label: "Earlier version" });
      previous = revisions.get(previous)?.previous;
    }
    for (const t of titles) {
      const asset = index.get(t.asset);
      if (asset && (t.source === selected || t.previous === selected))
        lineage.push({
          asset,
          label: t.previous === selected ? "Revision" : "Title render",
        });
    }
    if (ref)
      for (const asset of assets) {
        if (asset.file?.parent === selected)
          lineage.push({ asset, label: "Variation" });
        else if (asset.clip?.frameHash === selected)
          lineage.push({ asset, label: "Video take" });
        else if (
          ref.parent &&
          asset.file?.parent === ref.parent &&
          asset.id !== selected
        )
          lineage.push({ asset, label: "Sibling" });
      }
  }
  return (
    <div
      className="store"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        add([...e.dataTransfer.files], ref ? selected : "").catch(report);
      }}
    >
      <div className="storeTools" ref={top}>
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search catalog"
            placeholder="Search names, prompts, reactions or models"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Media type"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          {[
            "All media",
            "Generated",
            "Mixes",
            "Local & projects",
            "Images",
            "Midjourney",
            "Imported video",
            "Finished renders",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Collection"
          value={group}
          onChange={(e) => pick(+e.target.value)}
        >
          <option value={0}>All collections</option>
          {data?.collections.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <button className="quiet" onClick={() => create().catch(report)}>
          <Plus />
          New collection
        </button>
        <button
          className="quiet"
          disabled={scanning}
          onClick={() => {
            void Promise.all([refresh(), scanFootage()]).catch(report);
          }}
        >
          <RefreshCcw />
          {scanning ? "Scanning…" : "Rescan"}
        </button>
        <input
          hidden
          ref={input}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
          onChange={(e) => {
            add([...(e.target.files ?? [])]).catch(report);
            e.target.value = "";
          }}
        />
        <button
          className="ink"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload />
          Import
        </button>
      </div>
      <div className="storeInfo">
        <span>
          {data
            ? visible.length + " / " + assets.length + " assets"
            : "Loading catalog…"}
        </span>
        {pagination}
        <span role="status">{message || "Drop images or videos here"}</span>
      </div>
      {!active && repairOptions()}
      {data && !visible.length && (
        <p>
          {assets.length
            ? "No matches. Check your collection, filters and Favorites."
            : "Import a JPEG, PNG, WebP, H.264 MP4/MOV or WebM to begin."}
        </p>
      )}
      <div className="shelves">
        {visible.slice(current * pageSize, (current + 1) * pageSize).map((a) => (
          <article
            key={a.id}
            style={{ "--shape": ratios[a.id] ?? shape(a) } as React.CSSProperties}
          >
            <button
              className="cover"
              onClick={() => {
                say("");
                open(a.id);
              }}
            >
              <Cover
                asset={a}
                poster={posters[a.id] || a.poster}
                onShape={(ratio) => {
                  if (ratio > 0 && Math.abs(ratio - (ratios[a.id] ?? shape(a))) > 0.01)
                    measure((prev) => ({ ...prev, [a.id]: ratio }));
                }}
                onMissing={() => markPoster((prev) => ({ ...prev, [a.id]: "" }))}
              />
              <span className="length">
                {a.kind === "Images"
                  ? a.file?.parent
                    ? "Variation"
                    : "Still"
                  : a.film
                    ? (a.film.bytes / 1048576).toFixed(1) + " MB"
                    : (a.take?.seconds ?? a.clip?.duration ?? a.file?.duration ?? 0).toFixed(1) +
                      " s"}
              </span>
            </button>
            {!a.take && !a.film && heart(a)}
            <div>
              <button title={a.name} onClick={() => open(a.id)}>{a.name}</button>
              <small title={a.detail + " · " + new Date(a.at).toLocaleDateString()}>
                {a.detail}
              </small>
            </div>
          </article>
        ))}
      </div>
      {pagination}
      <dialog
        className={"viewer" + (ref ? " reference" : "")}
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          open("");
        }}
      >
        {active?.take || active?.film ? (
          <>
            <div className="viewerBar">
              <strong>
                {active.detail}
                {active.take ? " · " + active.id : ""}
              </strong>
              <button aria-label="Close" onClick={() => open("")}><X /></button>
            </div>
            <video style={{width:"100%", maxHeight:"60vh"}} src={active.src} controls playsInline />
            <p>{active.name}</p>
            <div className="frameActions">
              {active.filmId && (
                <>
                  <a
                    className="quiet"
                    href={"#mixing/plate/" + active.filmId}
                    onClick={() => open("")}
                  >
                    Mix as background
                  </a>
                  <a
                    className="quiet"
                    href={"#mixing/screen/" + active.filmId}
                    onClick={() => open("")}
                  >
                    Mix on screen
                  </a>
                </>
              )}
              <a
                className="quiet"
                href={active.src}
                download={(active.take ? active.id : active.name.slice(0, 60).replace(/[^\w.-]+/g, "_")) + ".mp4"}
              >
                Download
              </a>
            </div>
            {active.film && (
              <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--muted)" }}>
                <p>
                  {(active.film.bytes / 1048576).toFixed(2)} MiB ·{" "}
                  {new Date(active.at).toLocaleString()}
                </p>
                {active.film.copies.map((copy) => (
                  <p key={copy.path} style={{ wordBreak: "break-all" }}>
                    <strong>{copy.source}</strong> · <code>{copy.path}</code>
                  </p>
                ))}
              </div>
            )}
          </>
        ) : active && (
          <>
            <div className="viewerBar">
              <strong>{active.name}</strong>
              {heart(active)}
              <button aria-label="Close" onClick={() => open("")}>
                <X />
              </button>
            </div>
            <div className="refLayout">
              <div>
                {missing ? (
                  <p>File missing or playback unsupported.</p>
                ) : active.kind === "Images" ? (
                  <img
                    src={active.src}
                    alt={active.name}
                    onError={() => fail(true)}
                  />
                ) : (
                  <TitleEditor
                    key={active.id}
                    id={active.id}
                    original={
                      original?.src ?? active.src
                    }
                    src={active.src}
                    duration={c?.duration ?? active.file?.duration ?? 0}
                    initial={title ? JSON.parse(title.settings) : undefined}
                    saved={async (id) => {
                      await refresh();
                      setPage(0);
                      filter("All media");
                      search("");
                      pick(0);
                      open(id);
                    }}
                  />
                )}
                {ref && !missing && (
                  <div className="frameActions">
                    {(["Create", "Experiment"] as const).map(destination => (
                      <button
                        key={destination}
                        disabled={!!draft || busy || saving}
                        onClick={() => frame(active, destination).catch(report)}
                      >
                        Use in {destination}
                      </button>
                    ))}
                    <small>
                      {draft ? "Save or reset edits to use this still." :
                        "Use this still as the first frame. Its image prompt stays here."}
                    </small>
                  </div>
                )}
                <p>
                  {active.detail} · {new Date(active.at).toLocaleString()}{" "}
                  {active.file &&
                    " · " + (active.file.bytes / 1048576).toFixed(2) + " MB"}
                </p>
                {original?.playable && (
                  <button onClick={() => compare([original.id, active.id])}>
                    Compare with original
                  </button>
                )}
                {(posters[active.id] === "" ||
                  (!active.poster && !posters[active.id])) && (
                  <button disabled={busy} onClick={() => rebuild(active)}>
                    Regenerate missing poster
                  </button>
                )}
                {c && (
                  <>
                    <p>
                      {c.duration}s · {c.resolution} · {c.aspect_ratio} · Audio{" "}
                      {c.generate_audio ? "on" : "off"}{" "}
                      {!blind(c) &&
                        " · " +
                          (c.cost == null
                            ? "Estimate " + money(c.estimate)
                            : money(c.cost))}
                    </p>
                    <p className="storePrompt">{c.prompt}</p>
                    {c.image && (
                      <a href={c.image} target="_blank" rel="noreferrer">
                        Original frame ↗
                      </a>
                    )}
                  </>
                )}
              </div>
              {ref && fields && (
                <div className="refFields">
                  <label>
                    Source
                    <select
                      disabled={saving || busy}
                      value={fields.source ?? "Unspecified"}
                      onChange={(e) => change({ source: e.target.value })}
                    >
                      <option>Unspecified</option>
                      <option>Midjourney</option>
                      <option>Other</option>
                    </select>
                  </label>
                  <label>
                    Variation of
                    <select
                      disabled={saving || busy}
                      value={fields.parent ?? ""}
                      onChange={(e) =>
                        change({ parent: e.target.value || null })
                      }
                    >
                      <option value="">Standalone image</option>
                      {assets
                        .filter((a) => a.kind === "Images" && a.id !== selected)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} · {a.id.slice(0, 6)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Image prompt
                    <textarea
                      disabled={saving || busy}
                      maxLength={20000}
                      rows={5}
                      placeholder="Paste the original prompt and parameters"
                      value={fields.prompt ?? ""}
                      onChange={(e) => change({ prompt: e.target.value })}
                    />
                  </label>
                  <label>
                    Notes
                    <textarea
                      disabled={saving || busy}
                      maxLength={20000}
                      rows={3}
                      placeholder="What works? What would you change?"
                      value={fields.notes ?? ""}
                      onChange={(e) => change({ notes: e.target.value })}
                    />
                  </label>
                  <div className="refActions">
                    <button
                      className="ink"
                      disabled={!draft || saving}
                      onClick={() => save().catch(report)}
                    >
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                    {draft ? (
                      <button
                        disabled={saving || busy}
                        onClick={() => {
                          edit(undefined);
                          say("");
                        }}
                      >
                        Reset edits
                      </button>
                    ) : (
                      fields.prompt && (
                        <button
                          onClick={() =>
                            navigator.clipboard
                              .writeText(fields.prompt!)
                              .then(() => say("Prompt copied"))
                              .catch(report)
                          }
                        >
                          Copy prompt
                        </button>
                      )
                    )}
                  </div>
                  <div className="refActions">
                    <input
                      ref={variation}
                      hidden
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.webp,.png"
                      onChange={(e) => {
                        add(Array.from(e.target.files ?? []), selected).catch(
                          report,
                        );
                        e.target.value = "";
                      }}
                    />
                    <button
                      disabled={busy}
                      onClick={() => variation.current?.click()}
                    >
                      <Plus />
                      Import variations
                    </button>
                  </div>
                  <small>Drop stills here to add variations.</small>
                </div>
              )}
            </div>
            <div role="status">{message}</div>
            {repairOptions()}
            {!!lineage.length && (
              <div className="family">
                <strong>Lineage</strong>
                <div>
                  {lineage.map(({ asset, label }) => (
                    <button key={asset.id} onClick={() => open(asset.id)}>
                      <img loading="lazy" src={asset.poster} alt="" />
                      <small>{label}</small>
                      <span>{asset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="bins">
              <strong>Collections</strong>
              {data?.collections.map((g) => (
                <label key={g.id}>
                  <input
                    type="checkbox"
                    checked={!!member(active.id, g.id)}
                    onChange={() => toggle(active.id, g.id).catch(report)}
                  />
                  {g.name}
                </label>
              ))}
              <button onClick={() => create().catch(report)}>
                <Plus />
                New collection
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
