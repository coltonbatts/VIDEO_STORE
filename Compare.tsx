import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Heart,
  Play,
  Pause,
  Search,
  X,
  RotateCcw,
} from "lucide-react";
import { money, type Clip } from "./shared";
import { assign, choosePair, same } from "./compareClips";
import { ClipPrompt } from "./ClipPrompt";
import "./compare.css";
import {
  catalogAssets,
  demoAsset,
  assetText,
  type Asset,
  type Catalog,
} from "./assets";

type Props = {
  clips: Clip[];
  samples: Clip[];
  api: (path: string) => Promise<Catalog>;
  initial: Clip;
  favorite: (c: Clip) => boolean | undefined;
  short: (id: string) => string;
  title: (c: Clip) => string;
  ids: string[];
  remember: (ids: string[]) => void;
};
export function Compare(props: Props) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [failed, fail] = useState(false);
  const [demo, showDemo] = useState(false);
  const [demoIds, selectDemo] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    props
      .api("archive")
      .then((data) => {
        if (current) setCatalog(data);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [props.api]);
  const clips = demo
    ? [...props.clips.filter((c) => c.demo && c.video), ...props.samples].map(
        (c) => demoAsset(c, props.title(c), !!props.favorite(c)),
      )
    : catalogAssets(props.clips, catalog).filter((a) => a.playable);
  return (
    <>
      <div className="vibeModes compareScope">
        <button
          aria-pressed={!demo}
          className={!demo ? "on" : ""}
          onClick={() => showDemo(false)}
        >
          Library videos
        </button>
        <button
          aria-pressed={demo}
          className={demo ? "on" : ""}
          onClick={() => showDemo(true)}
        >
          Samples &amp; demos
        </button>
      </div>
      {!demo && failed && (
        <p role="alert">
          Imports and renders could not load. Reopen Compare to retry.
        </p>
      )}
      {!demo && !catalog && !failed ? (
        <p>Loading library…</p>
      ) : !clips.length ? (
        <p>
          Import a video in Store or choose Samples &amp; demos to try Compare.
        </p>
      ) : (
        <Players
          key={String(demo)}
          clips={clips}
          short={props.short}
          initial={props.initial}
          ids={demo ? demoIds : props.ids}
          remember={demo ? selectDemo : props.remember}
        />
      )}
    </>
  );
}
function Players({
  clips,
  initial,
  short,
  ids,
  remember,
}: Pick<Props, "initial" | "short" | "ids" | "remember"> & { clips: Asset[] }) {
  const [query, search] = useState(""),
    [model, filter] = useState(""),
    [related, match] = useState(false),
    [stars, only] = useState(false),
    [playing, play] = useState(false),
    [error, warn] = useState("");
  const [missing, setMissing] = useState(new Set<string>());
  const stage = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null);
  const pair = choosePair(clips, initial, ids);
  const [a, b] = pair;
  const videos = () =>
    Array.from(stage.current?.querySelectorAll("video") ?? []);
  function stop() {
    videos().forEach((v) => v.pause());
    play(false);
  }
  function rewind() {
    stop();
    videos().forEach((v) => (v.currentTime = 0));
  }
  function toggle() {
    if (playing) return stop();
    const players = videos();
    if (
      players.some((v) => v.ended) ||
      Math.abs(players[0].currentTime - players[1].currentTime) > 0.15
    )
      rewind();
    warn("");
    play(true);
    Promise.all(players.map((v) => v.play())).catch((e) => {
      if (e.name !== "AbortError") {
        stop();
        warn("Playback unavailable. Try another clip.");
      }
    });
  }
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const [left, right] = videos();
      if (!left || !right || left.paused || right.paused) return stop();
      if (
        left.readyState >= 3 &&
        right.readyState >= 3 &&
        Math.abs(left.currentTime - right.currentTime) > 0.1
      )
        right.currentTime = left.currentTime;
    }, 200);
    return () => clearInterval(id);
  }, [playing]);
  function setPair(next: Asset[]) {
    if (next.every((c, i) => pair[i]?.id === c.id)) return;
    rewind();
    if (!next[0].prompt) match(false);
    warn("");
    remember(next.map((c) => c.id));
  }
  function label(c: Asset) {
    if (c.blindLabel) return c.blindLabel + (c.originalId ? " · Render" : "");
    return c.model ? short(c.model) : c.name;
  }
  function caption(c: Asset) {
    return c.blindLabel || c.model ? c.name : c.prompt || c.kind;
  }
  function specs(c: Asset) {
    const duration = c.clip?.duration ?? c.file?.duration;
    return [
      duration != null ? Number(duration.toFixed(2)) + "s" : "",
      c.clip?.resolution ?? c.detail,
      c.clip?.aspect_ratio,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = clips.filter(
    (c) =>
      (!stars || c.favorite) &&
      (!related || same(a, c)) &&
      (!model ||
        (model === "blind"
          ? c.blindLabel
          : model === c.model || model === c.kind)) &&
      terms.every((t) => assetText(c, label(c)).includes(t)),
  );
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [query, model, related, stars]);
  return (
    <section className="comparison">
      <div className="screening">
        <div className="line">
          <h1>Compare</h1>
          {b && (
            <div className="compareTools">
              <button
                title="Swap sides"
                aria-label="Swap sides"
                onClick={() => setPair([b, a])}
              >
                <ArrowLeftRight />
              </button>
              <button
                title="Back to start"
                aria-label="Back to start"
                onClick={rewind}
              >
                <RotateCcw />
              </button>
              <button
                className="primary"
                disabled={pair.some((c) => missing.has(c.id))}
                onClick={toggle}
              >
                {playing ? <Pause /> : <Play />}
                {playing ? "Pause both" : "Play together"}
              </button>
            </div>
          )}
        </div>
        {!b && (
          <p>Import or generate another video to play two side by side.</p>
        )}
        <div className="screens" ref={stage}>
          {pair.map((c, i) => (
            <div key={i}>
              <h3>
                <b>{i ? "R" : "L"}</b>
                {label(c)}
              </h3>
              <video
                controls
                playsInline
                muted
                key={c.id}
                src={c.src}
                poster={c.poster}
                onEnded={stop}
                onError={() => {
                  stop();
                  setMissing((prev) => new Set(prev).add(c.id));
                }}
                onLoadedMetadata={() =>
                  setMissing((prev) => {
                    if (!prev.has(c.id)) return prev;
                    const next = new Set(prev);
                    next.delete(c.id);
                    return next;
                  })
                }
                aria-label={"Side " + (i ? "R" : "L")}
              />
              {missing.has(c.id) && (
                <p role="alert">
                  File missing or unsupported. Choose another video.
                </p>
              )}
              <div className="takeDetails">
                {specs(c)}
                {c.clip &&
                  !c.blindLabel &&
                  (c.clip.demo
                    ? " · Sample"
                    : " · " +
                      (c.clip.cost == null
                        ? "Charge pending"
                        : money(c.clip.cost)))}
              </div>
              {c.prompt && !(b && same(a, b)) && (
                <ClipPrompt key={c.id} prompt={c.prompt} />
              )}
            </div>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {a.prompt && b && same(a, b) && (
          <ClipPrompt key={a.id} heading="Shared prompt" prompt={a.prompt} />
        )}
      </div>
      <div className="clipShelf">
        <div className="line">
          <h2>Choose clips</h2>
          <small aria-live="polite">
            {results.length} of {clips.length}
          </small>
        </div>
        <p>Choose L or R to replace that side.</p>
        <div className="takeSearch">
          <Search />
          <input
            type="search"
            placeholder="Search names, prompts, reactions…"
            aria-label="Search clips"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="takeFilters">
          <select
            aria-label="Filter by type or model"
            value={model}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All videos</option>
            {["Imported video", "Finished renders"]
              .filter((kind) => clips.some((c) => c.kind === kind))
              .map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            {clips.some((c) => c.blindLabel) && (
              <option value="blind">Blind clips</option>
            )}
            {[...new Set(clips.flatMap((c) => (c.model ? [c.model] : [])))]
              .sort()
              .map((id) => (
                <option key={id} value={id}>
                  {short(id)}
                </option>
              ))}
          </select>
          <button
            disabled={!a.prompt}
            aria-pressed={related}
            title="Match the prompt on the left"
            onClick={() => match(!related)}
          >
            Same prompt
          </button>
          <button
            title="Favorites only"
            aria-label="Favorites only"
            aria-pressed={stars}
            onClick={() => only(!stars)}
          >
            <Heart fill={stars ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="takeList" ref={list}>
          {results.map((c) => (
            <div className="take" key={c.id}>
              {c.poster ? (
                <img loading="lazy" src={c.poster} alt="" />
              ) : (
                <video src={c.src} preload="metadata" muted playsInline />
              )}
              <div className="takeText">
                <strong>
                  {c.favorite ? "♥ " : ""}
                  {label(c)}
                </strong>
                <span title={caption(c)}>{caption(c)}</span>
                <small>
                  {specs(c)}{" "}
                  {c.at
                    ? " · " +
                      new Date(c.at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })
                    : ""}
                </small>
              </div>
              {["L", "R"].map((side, i) => (
                <button
                  key={side}
                  disabled={!b}
                  title={
                    pair[1 - i]?.id === c.id
                      ? "Swap sides"
                      : i
                        ? "Set right video"
                        : "Set left video"
                  }
                  aria-label={
                    "Set " +
                    side +
                    " to " +
                    label(c) +
                    " " +
                    caption(c).slice(0, 40)
                  }
                  aria-pressed={pair[i]?.id === c.id}
                  onClick={() => setPair(assign(pair, c, i))}
                >
                  {side}
                </button>
              ))}
            </div>
          ))}
          {!results.length && (
            <div className="emptyTakes">
              <p>No clips match these filters.</p>
              <button
                className="link"
                onClick={() => {
                  search("");
                  filter("");
                  only(false);
                  match(false);
                }}
              >
                <X />
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
