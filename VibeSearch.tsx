import { ClipPrompt } from "./ClipPrompt";
import React, { useState, useEffect } from "react";
import {
  ArrowUpRight,
  EyeOff,
  Heart,
  ScanSearch,
  Search,
  X,
  Layers,
  HardDrive,
  FlaskConical,
} from "lucide-react";
import { matches } from "./Reaction";
import type { Clip } from "./shared";
import type { Hit } from "./vibes";
import "./vibes.css";
type Status = {
  available: boolean;
  ready: number;
  total: number;
  failed: number;
};
type Props = {
  clips: Clip[];
  favorites: boolean;
  keywords?: boolean;
  extra: (q: string) => React.ReactNode;
  api: (path: string, body?: object) => Promise<any>;
  load: () => Promise<void>;
  open: (c: Clip) => void;
  tryPrompt: (prompt: string) => void;
};
const label = (c: Clip) =>
  c.experiment
    ? c.experimentName + " · Clip " + String.fromCharCode(65 + c.slot!)
    : "Video · " +
      new Date(c.at).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
const examples = [
  "A childhood home movie",
  "Awkward local news report",
  "Green fluorescent lights",
  "A strangely ordinary shopping trip",
];
export function TryPrompt({ onClick }: { onClick: () => void }) {
  return (
    <button className="tryPrompt" onClick={onClick}>
      <FlaskConical />
      Try in Experiment
    </button>
  );
}
export function Vibes({
  clips,
  favorites,
  api,
  load,
  open,
  tryPrompt,
  extra,
  keywords = false,
}: Props) {
  const [status, setStatus] = useState<Status>(),
    [query, text] = useState(""),
    [similar, reference] = useState(""),
    [hits, results] = useState<Hit[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const q = query.trim();
  const real = clips.filter(
    (c) => c.video && !c.demo && c.status === "completed",
  );
  const byId = new Map(real.map((c) => [c.id, c]));
  const source = byId.get(similar);
  useEffect(() => {
    let active = true;
    let timer: number;
    async function check() {
      try {
        const next: Status = await api("vibes");
        if (!active) return;
        setStatus(next);
        if (next.available && next.ready < next.total)
          timer = window.setTimeout(check, 2000);
      } catch {
        if (active) warn("Cannot reach the local index. Reload Video Store.");
      }
    }
    check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [clips]);
  useEffect(() => {
    let active = true;
    // Keep existing players mounted while the index refreshes the same query.
    wait(false);
    if (keywords || (!q && !similar) || !status?.ready) return;
    wait(true);
    warn("");
    const t = window.setTimeout(
      async () => {
        try {
          const list = await api("vibes", similar ? { similar } : { query: q });
          if (active) results(list);
        } catch (e) {
          if (active) warn(String(e));
        } finally {
          if (active) wait(false);
        }
      },
      similar ? 0 : 320,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [q, similar, status?.ready, keywords]);
  const ranked = keywords
    ? real.filter((c) => matches(c, q))
    : hits
      ? hits.flatMap((h) => (byId.has(h.id) ? [byId.get(h.id)!] : []))
      : q || similar
        ? []
        : real;
  const shown = ranked.filter((c) => !favorites || c.favorite);
  const demos = keywords ? extra(q) : null;
  function change(s: string) {
    warn("");
    if (s.trim() !== q || similar) results(undefined);
    text(s);
    reference("");
  }
  async function favorite(c: Clip) {
    try {
      await api("favorite", { id: c.id, favorite: !c.favorite });
      await load();
    } catch {
      warn("Could not update favorite.");
    }
  }
  return (
    <section className="vibes">
      <p className="scopeNote">
        {keywords
          ? "Search generated clips, demo history and samples."
          : "Vibe search covers locally indexed generations."}{" "}
        For imports and renders, use Catalog.
      </p>
      <div className="vibeInput">
        <Search />
        <input
          aria-label={keywords ? "Search clips" : "Search by vibe"}
          maxLength={keywords ? 4000 : 500}
          value={query}
          onChange={(e) => change(e.target.value)}
          placeholder={
            keywords
              ? "Search exact words in prompts, reactions or titles…"
              : "Describe a feeling, a memory, or something you saw…"
          }
          onKeyDown={(e) => {
            if (e.key === "Escape") change("");
          }}
        />
        {(query || similar) && (
          <button title="Clear vibe search" onClick={() => change("")}>
            <X />
          </button>
        )}
      </div>
      {!keywords && (
        <div className="suggestions">
          {source ? (
            <button onClick={() => change("")}>
              <Layers />
              More like {label(source)} <X />
            </button>
          ) : (
            examples.map((s) => (
              <button
                className={s === query ? "on" : ""}
                key={s}
                onClick={() => change(s)}
              >
                {s}
              </button>
            ))
          )}
        </div>
      )}
      <div className="line vibeStatus">
        <span role="status">
          {busy
            ? "Searching on this Mac…"
            : hits
              ? "Closest matches · " + shown.length
              : "Saved footage · " + shown.length}
        </span>
        <span>
          <HardDrive />
          {status
            ? status.available
              ? status.ready + " of " + status.total + " indexed · Local only"
              : "Index unavailable"
            : "Checking local index…"}
        </span>
      </div>
      {!keywords && status && !status.available && (
        <p>
          Run <code>npm run setup:vibes</code> and restart Video Store to enable
          local search. Keyword search remains available.
        </p>
      )}
      {!!status?.failed && (
        <p>
          {status.failed} clip(s) could not be indexed. Check the original files
          and FFmpeg. Video Store will retry locally.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!shown.length &&
        !demos &&
        !busy &&
        !error &&
        (keywords || status?.available) && (
          <p>
            {favorites
              ? "No favorites here yet. Turn off Favorites to see all matches."
              : keywords && q
                ? "No clips match these words."
                : real.length
                  ? "Waiting for more indexed footage."
                  : "Your saved generations will appear here, including blind experiments."}
          </p>
        )}
      <div className="vibeResults">
        {shown.map((c, index) => {
          const blind = c.experiment && !c.revealed;
          return (
            <article key={c.id}>
              <video
                src={c.video}
                controls
                playsInline
                muted
                preload={index < 4 ? "metadata" : "none"}
                poster={c.thumbnail}
                aria-label={label(c)}
              />
              <div className="line">
                <h3>{label(c)}</h3>
                <button
                  aria-label={"Favorite " + label(c)}
                  aria-pressed={!!c.favorite}
                  onClick={() => favorite(c)}
                >
                  <Heart fill={c.favorite ? "currentColor" : "none"} />
                </button>
              </div>
              <small>
                {blind ? (
                  <>
                    <EyeOff />
                    Blind comparison
                  </>
                ) : (
                  c.model
                )}{" "}
                · {new Date(c.at).toLocaleDateString()}
              </small>
              <ClipPrompt prompt={c.prompt} />
              <TryPrompt onClick={() => tryPrompt(c.prompt)} />
              {c.reactions?.length ? (
                <blockquote>
                  {c.reactions[c.reactions.length - 1].text}
                </blockquote>
              ) : null}
              <div className="tools">
                {!keywords && (
                  <button
                    onClick={() => {
                      text("");
                      results(undefined);
                      reference(c.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    <ScanSearch />
                    More like this
                  </button>
                )}
                {c.noteUrl && (
                  <a href={c.noteUrl}>
                    Note
                    <ArrowUpRight />
                  </a>
                )}
                <button onClick={() => open(c)}>
                  {c.experiment ? "View run" : "Open"}
                  <ArrowUpRight />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {demos}
    </section>
  );
}
