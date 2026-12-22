import { useState, useEffect } from "react";
import type { Inventory } from "./footage";
import "./footage.css";
import { LazyFrame } from "./Thumb";
export function FootageLibrary({pick}: {pick?: (id:string)=>void} = {}) {
  const [data, set] = useState<Inventory>(),
    [query, search] = useState(""),
    [mixes, showMixes] = useState(location.hash === "#library/mixes"),
    [source, filter] = useState(""),
    [copies, duplicates] = useState(false),
    [busy, loading] = useState(true),
    [error, warn] = useState(""),
    [selected, select] = useState("");
  async function refresh() {
    loading(true);
    warn("");
    try {
      const res = await fetch("/api/footage");
      if (!res.ok) throw Error();
      set(await res.json());
    } catch {
      warn(
        "Library unavailable. Check that the main Video Store server is running.",
      );
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    function syncFolder() {
      if (location.hash.startsWith("#library")) {
        showMixes(location.hash === "#library/mixes");
        search("");
        filter("");
        duplicates(false);
        select("");
      }
    }
    void refresh();
    window.addEventListener("hashchange", syncFolder);
    return () => window.removeEventListener("hashchange", syncFolder);
  }, []);
  const films = data?.films ?? [],
    all = films.flatMap((f) => f.copies);
  const shown = films.filter(
    (f) =>
      (!copies || f.copies.length > 1) &&
      f.copies.some(
        (c) =>
          (!mixes || c.path.includes("/data/mixes/")) &&
          (!source || source === c.source) &&
          [c.path, c.prompt, c.model, c.source]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
  );
  const active = shown.find((f) => f.id === selected) ?? shown[0];
  return (
    <section className="footage">
      <div className="line">
        <h1>{mixes ? "Library / Mixes" : "Library"}</h1>
        {data && (
          <small>
            {films.length} unique videos · {all.length} files ·{" "}
            {all.length - films.length} extra copies
          </small>
        )}
        <button className="quiet" disabled={busy} onClick={refresh}>
          {busy ? "Scanning…" : "Rescan folders"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          {data.warnings.length > 0 && (
            <details>
              <summary>{data.warnings.length} files or folders skipped</summary>
              {data.warnings.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </details>
          )}
          <div className="filmFilters">
            <button
              className="quiet"
              aria-pressed={mixes}
              onClick={() => {
                showMixes(!mixes);
                search("");
                filter("");
                duplicates(false);
                select("");
                if (!pick) window.history.replaceState(null, "", mixes ? "#library" : "#library/mixes");
              }}
            >
              Mixes
            </button>
            <input
              type="search"
              aria-label="Search library"
              placeholder="Search prompts, models, projects or filenames"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Source"
              value={source}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All sources</option>
              {[...new Set(all.map((c) => c.source))].sort().map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={copies}
                onChange={(e) => duplicates(e.target.checked)}
              />{" "}
              Multiple copies
            </label>
          </div>
          {active ? (
            <div className="filmBrowser">
              <div className="filmList">
                <small>{shown.length} videos</small>
                {shown.map((f) => {
                  const c =
                    f.copies.find((c) => c.source === source) ?? f.copies[0];
                  return (
                    <button
                      key={f.id}
                      aria-pressed={active === f}
                      onClick={() => select(f.id)}
                    >
                      <LazyFrame src={"/api/footage/" + f.id} />
                      <span>
                        <b>{c.title}</b>
                        <small>
                          {c.source} · {new Date(c.time).toLocaleDateString()}{" "}
                          {f.copies.length > 1 &&
                            " · " + f.copies.length + " copies"}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <article>
                <video
                  key={active.id}
                  controls
                  playsInline
                  preload="metadata"
                  src={"/api/footage/" + active.id}
                />
                <div className="mixSend">
                  {pick ? <button onClick={()=>pick(active.id)}>Use this clip</button> : <>
                    <a href={"#mixing/plate/"+active.id}>Mix as background</a>
                    <a href={"#mixing/screen/"+active.id}>Mix on screen</a>
                  </>}
                </div>
                <h2>{active.copies[0].prompt || active.copies[0].title}</h2>
                <p>
                  {[
                    active.copies[0].model,
                    (active.bytes / 1048576).toFixed(2) + " MiB",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {active.copies.map((c) => (
                  <p key={c.path}>
                    <strong>{c.source}</strong>
                    <br />
                    <code>{c.path}</code>
                  </p>
                ))}
              </article>
            </div>
          ) : (
            <p>No matching videos.</p>
          )}
        </>
      )}
    </section>
  );
}
