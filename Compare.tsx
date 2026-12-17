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
import { assign, blind, choosePair, same, searchText } from "./compareClips";
import { ClipPrompt } from "./ClipPrompt";
import "./compare.css";

export function Compare({
  clips,
  initial,
  favorite,
  short,
  title,
  ids,
  remember,
}: {
  clips: Clip[];
  initial: Clip;
  favorite: (c: Clip) => boolean | undefined;
  short: (id: string) => string;
  title: (c: Clip) => string;
  ids: string[];
  remember: (ids: string[]) => void;
}) {
  const [query, search] = useState(""),
    [model, filter] = useState(""),
    [related, match] = useState(false),
    [stars, only] = useState(false),
    [playing, play] = useState(false),
    [error, warn] = useState("");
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
      if (left.paused || right.paused) return stop();
      if (
        left.readyState >= 3 &&
        right.readyState >= 3 &&
        Math.abs(left.currentTime - right.currentTime) > 0.1
      )
        right.currentTime = left.currentTime;
    }, 200);
    return () => clearInterval(id);
  }, [playing]);
  function setPair(next: Clip[]) {
    if (next.every((c, i) => pair[i].id === c.id)) return;
    rewind();
    warn("");
    remember(next.map((c) => c.id));
  }
  function label(c: Clip) {
    return blind(c)
      ? "Blind clip " + String.fromCharCode(65 + c.slot!)
      : c.model === "Local sample"
        ? title(c)
        : short(c.model);
  }
  function caption(c: Clip) {
    return c.experimentName || c.prompt;
  }
  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = clips.filter(
    (c) =>
      (!stars || favorite(c)) &&
      (!related || same(a, c)) &&
      (!model ||
        (model === "blind" ? blind(c) : !blind(c) && model === c.model)) &&
      terms.every((t) => searchText(c, label(c)).includes(t)),
  );
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [query, model, related, stars]);
  return (
    <section className="comparison">
      <div className="screening">
        <div className="line">
          <h1>Compare</h1>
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
            <button className="primary" onClick={toggle}>
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause both" : "Play together"}
            </button>
          </div>
        </div>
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
                src={c.video}
                poster={c.thumbnail}
                onEnded={stop}
                aria-label={"Side " + (i ? "R" : "L")}
              />
              <div className="takeDetails">
                {c.duration}s · {c.resolution} · {c.aspect_ratio}
                {blind(c)
                  ? ""
                  : c.demo
                    ? " · Sample"
                    : " · " +
                      (c.cost == null ? "Charge pending" : money(c.cost))}
              </div>
              {!same(a, b) && <ClipPrompt key={c.id} prompt={c.prompt} />}
            </div>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {same(a, b) && (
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
        <p>Choose L for the left video or R for the right.</p>
        <div className="takeSearch">
          <Search />
          <input
            type="search"
            placeholder="Search prompts, models, notes…"
            aria-label="Search clips"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="takeFilters">
          <select
            aria-label="Filter by model"
            value={model}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All models</option>
            {clips.some(blind) && <option value="blind">Blind clips</option>}
            {[...new Set(clips.filter((c) => !blind(c)).map((c) => c.model))]
              .sort()
              .map((id) => (
                <option key={id} value={id}>
                  {short(id)}
                </option>
              ))}
          </select>
          <button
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
              {c.thumbnail ? (
                <img loading="lazy" src={c.thumbnail} alt="" />
              ) : (
                <video src={c.video} preload="metadata" muted playsInline />
              )}
              <div className="takeText">
                <strong>
                  {favorite(c) ? "♥ " : ""}
                  {label(c)}
                </strong>
                <span title={caption(c)}>{caption(c)}</span>
                <small>
                  {c.duration}s · {c.resolution}{" "}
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
                  title={
                    pair[1 - i].id === c.id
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
                  aria-pressed={pair[i].id === c.id}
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
