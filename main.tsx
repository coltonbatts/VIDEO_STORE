import { ClipPrompt } from "./ClipPrompt";
import { Vibes, TryPrompt } from "./VibeSearch";
import { Reaction, matches } from "./Reaction";
import React, { useState, useEffect, useRef } from "react";
import { Experiment, StyleInput, compose, carpet } from "./experiments";
import { FlaskConical } from "lucide-react";
import { createRoot } from "react-dom/client";
import {
  WandSparkles,
  Boxes,
  Columns2,
  Library,
  Settings2,
  Image,
  Type,
  ChevronDown,
  RefreshCcw,
  AudioLines,
  Download,
  Heart,
  ArrowRight,
  Play,
  Pause,
  Maximize,
  Volume2,
  VolumeX,
  Repeat2,
  Shuffle,
  X,
  Upload,
  Clock3,
  Ratio,
  Monitor,
  Film,
  ArrowUpRight,
  Check,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  defaults,
  money,
  sizes,
  lengths,
  price,
  supports,
  MONTH,
  WARN_AT,
  type Clip,
  type Draft,
  type Budget,
  type Model,
} from "./shared";
async function api(path: string, body?: object) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
const scenes = [
  "A flock of birds glides over a mountain lake at sunset, warm light rippling across the water.",
  "Blue hour over a quiet alpine valley, cool moonlight pouring through layers of mist.",
  "Emerald mountains surround a still lake, soft morning light reflected in the water.",
  "A lavender sky fades into pink above a distant ridge, gentle waves shimmer in the foreground.",
];
const samples: Clip[] = scenes.map((prompt, i) => ({
  prompt,
  id: "sample" + i,
  at: 0,
  model: "Local sample",
  demo: true,
  status: "completed",
  duration: 5,
  resolution: "1152 × 648",
  aspect_ratio: "16:9",
  generate_audio: false,
  cost: 0,
  estimate: 0,
  video: "/samples/" + i + ".mp4",
}));
const titles = ["Golden hour", "Blue valley", "Jade morning", "Violet dusk"];
const pages = ["Create", "Models", "Compare", "Library", "Experiment"];
const icons = [WandSparkles, Boxes, Columns2, Library, FlaskConical];
const title = (c: Clip) => (c.at ? c.prompt : titles[samples.indexOf(c)]);
const read = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(f);
  });
const time = (x: number) =>
  Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
function Player({ clip: c, retry }: { clip: Clip; retry: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, play] = useState(false),
    [muted, mute] = useState(true),
    [t, seek] = useState(0),
    [duration, setDuration] = useState(0),
    [bad, fail] = useState(false);
  const toggle = () => {
    const v = ref.current!;
    if (v.paused) v.play().catch(() => fail(true));
    else v.pause();
  };
  return (
    <div className="player">
      {c.video && !bad ? (
        <>
          <video
            ref={ref}
            src={c.video}
            muted={muted}
            playsInline
            onClick={toggle}
            onError={() => fail(true)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
            onPlay={() => play(true)}
            onPause={() => play(false)}
          />
          {c.demo && (
            <span className="badge">
              <Film />
              Sample footage
            </span>
          )}
          {!playing && (
            <button className="play" title="Play preview" onClick={toggle}>
              <Play fill="currentColor" />
            </button>
          )}
          <div className="controls">
            <button title={playing ? "Pause" : "Play"} onClick={toggle}>
              {playing ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </button>
            <span>
              {time(t)} / {time(duration)}
            </span>
            <input
              type="range"
              aria-label="Seek"
              min="0"
              max={duration}
              step=".01"
              value={t}
              onChange={(e) => (ref.current!.currentTime = +e.target.value)}
            />
            <button
              title={muted ? "Unmute" : "Mute"}
              onClick={() => mute(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              title="Fullscreen"
              onClick={() => ref.current?.requestFullscreen()}
            >
              <Maximize />
            </button>
          </div>
        </>
      ) : (
        <div className="center">
          <h2>{bad ? "Playback unavailable" : c.status}</h2>
          {c.note}
          {c.status === "download failed" && (
            <button onClick={retry}>Retry download</button>
          )}
        </div>
      )}
    </div>
  );
}
function Compare({ clips, initial }: { clips: Clip[]; initial: Clip }) {
  const [a, setA] = useState(initial.video ? initial : clips[0]),
    [b, setB] = useState(
      clips.find((c) => c.id !== (initial.video ? initial : clips[0]).id)!,
    );
  const box = useRef<HTMLDivElement>(null);
  const [playing, set] = useState(false);
  const videos = () => Array.from(box.current!.querySelectorAll("video"));
  function stop() {
    videos().forEach((v) => v.pause());
    set(false);
  }
  function toggle() {
    if (playing) return stop();
    set(true);
    videos().forEach((v) => {
      v.currentTime = 0;
      v.play().catch(stop);
    });
  }
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const [a, b] = videos();
      if (
        a.readyState >= 3 &&
        b.readyState >= 3 &&
        Math.abs(a.currentTime - b.currentTime) > 0.1
      )
        b.currentTime = a.currentTime;
    }, 250);
    return () => clearInterval(id);
  }, [playing]);
  return (
    <section ref={box}>
      <div className="line">
        <h1>Compare</h1>
        <button className="primary" onClick={toggle}>
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause both" : "Play together"}
        </button>
      </div>
      <div className="pair">
        {[a, b].map((c, i) => (
          <div key={i}>
            <select
              aria-label={"Clip " + (i + 1)}
              value={c.id}
              onChange={(e) => {
                stop();
                (i ? setB : setA)(clips.find((x) => x.id === e.target.value)!);
              }}
            >
              {clips.map((x, j) => (
                <option key={x.id} value={x.id}>
                  {j + 1}. {x.model} · {title(x)}
                </option>
              ))}
            </select>
            <video
              key={c.id}
              src={c.video}
              controls
              playsInline
              muted
              onEnded={stop}
            />
            <h3>
              {c.model} ·{" "}
              {c.demo
                ? "Demo"
                : c.cost == null
                  ? "Charge pending"
                  : money(c.cost)}
            </h3>
            <ClipPrompt key={c.id + "-prompt"} prompt={c.prompt} />
            <small>
              {c.duration}s · {c.resolution} · {c.aspect_ratio}
            </small>
          </div>
        ))}
      </div>
    </section>
  );
}
function App() {
  const [style, apply] = useState(""),
    [revision, reset] = useState(0);
  function clearStyle() {
    apply("");
    reset((n) => n + 1);
  }
  const [vibeMode, vibe] = useState(true);

  const [experimentPrompt, seedExperiment] = useState<string>();
  const [target, jump] = useState("");
  useEffect(() => {
    const route = () => {
      const [kind, id] = location.hash.slice(1).split("/");
      if (kind === "vibes") {
        go(3);
        vibe(true);
        return;
      }
      if (!id) return;
      if (kind === "experiment") {
        jump(id);
        go(4);
      }
      if (kind === "clip") {
        select(id);
        go(0);
      }
    };
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  const [actual, changeActual] = useState("");
  const [page, go] = useState(location.hash === "#vibes" ? 3 : 0),
    [models, list] = useState<Model[]>([]),
    [fresh, live] = useState(false),
    [history, save] = useState<Clip[]>([]),
    [budget, setBudget] = useState<Budget>(),
    [draft, edit] = useState<Draft>({
      model: "alibaba/wan-3.0",
      prompt: "",
      generate_audio: false,
      duration: 2,
      resolution: "480p",
      aspect_ratio: "16:9",
    }),
    [imageMode, mode] = useState(false),
    [focus, select] = useState(""),
    [dialog, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [quote, setQuote] = useState<{
      token: string;
      estimate: number;
      b: Budget;
    }>(),
    [filter, filterBy] = useState("All"),
    [search, find] = useState(""),
    [favorites, only] = useState(false),
    [stars, star] = useState<string[]>(
      JSON.parse(localStorage.sampleStars || "[]"),
    );
  const modal = useRef<HTMLDialogElement>(null);
  const finalPrompt = compose(draft.prompt, style);
  const clips = [
      ...history.filter((x) => !x.experiment || x.revealed),
      ...samples,
    ],
    c = clips.find((x) => x.id === focus) ?? clips[0],
    m = models.find((x) => x.id === draft.model);
  const cost = m ? price(m, draft, imageMode) : null;
  const patch = (v: Partial<Draft>) => edit({ ...draft, ...v });
  const loadSequence = useRef(0);
  const load = async () => {
    const seq = ++loadSequence.current;
    const rows: Clip[] = await api("history");
    if (seq === loadSequence.current) save(rows);
  };
  const funds = () => api("budget").then(setBudget);
  const refresh = () =>
    api("models").then((r) => {
      list(r.models);
      live(r.fresh);
    });
  const report = (e: unknown) =>
    warn(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    if (page !== 3) return;
    const stream = new EventSource("/api/library-events");
    let retry: number | undefined;
    function catchUp() {
      window.clearTimeout(retry);
      load().catch(() => {
        if (stream.readyState !== EventSource.CLOSED)
          retry = window.setTimeout(catchUp, 3000);
      });
    }
    // Opening the stream again also covers clips saved during a disconnect.
    stream.onopen = catchUp;
    stream.onmessage = catchUp;
    function visible() {
      if (!document.hidden) catchUp();
    }
    document.addEventListener("visibilitychange", visible);
    return () => {
      stream.close();
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [page]);
  useEffect(() => {
    load().catch(report);
  }, []);
  useEffect(() => {
    if (page !== 3 && !budget) Promise.all([funds(), refresh()]).catch(report);
  }, [page]);
  useEffect(() => {
    if (
      !history.some(
        (x) =>
          ["submitting", "pending"].includes(x.status) ||
          (!x.demo && x.video && !x.thumbnail && !x.syncError),
      )
    )
      return;
    const id = setTimeout(
      () =>
        Promise.all([load(), ...(page === 3 ? [] : [funds()])]).catch(report),
      4000,
    );
    return () => clearTimeout(id);
  }, [history, page]);
  useEffect(() => {
    if (dialog) modal.current?.showModal();
    else modal.current?.close();
  }, [dialog]);
  function choose(x: Model, img: boolean) {
    mode(img);
    edit({
      ...defaults(x),
      prompt: draft.prompt,
      image: img ? draft.image : undefined,
    });
    go(0);
    warn("");
  }
  function setMode(img: boolean) {
    if (img === imageMode) return;
    if (m && !supports(m, img)) {
      const next =
        models.find((x) => x.id === "alibaba/wan-3.0") ??
        models.find((x) => supports(x, img));
      if (next) return choose(next, img);
    }
    mode(img);
    patch({ image: undefined });
  }
  async function upload(f?: File) {
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 8388608
    )
      return warn("Choose a JPEG, PNG or WebP up to 8 MB.");
    patch({ image: await read(f) });
    warn("");
  }
  async function run(confirm = false) {
    wait(true);
    warn("");
    try {
      if (confirm && quote) {
        show("");
        const id = await api("submit", { token: quote.token });
        select(id);
        await Promise.all([load(), funds()]);
      } else {
        const q = await api("quote", { ...draft, prompt: finalPrompt });
        setQuote(q);
        setBudget(q.b);
        show("review");
      }
    } catch (e) {
      report(e);
      await Promise.allSettled([load(), funds()]);
    } finally {
      wait(false);
    }
  }
  async function settle() {
    wait(true);
    try {
      await api("settle", { id: c.id, cost: Number(actual) });
      await Promise.all([load(), funds()]);
    } catch (e) {
      report(e);
    } finally {
      wait(false);
      show("");
    }
  }
  async function reuse(c: Clip) {
    clearStyle();
    if (!c.at) {
      patch({ prompt: c.prompt });
      return;
    }
    const image = c.image
      ? await read(await (await fetch(c.image)).blob())
      : undefined;
    mode(!!image);
    const {
      prompt,
      model,
      duration,
      resolution,
      aspect_ratio,
      generate_audio,
    } = c;
    edit({
      prompt,
      model,
      duration,
      resolution,
      aspect_ratio,
      generate_audio,
      image,
    });
  }
  function favorite(x: Clip) {
    return x.at ? x.favorite : stars.includes(x.id);
  }
  async function heart() {
    if (c.at) {
      await api("favorite", { id: c.id, favorite: !c.favorite });
      await load();
    } else {
      const next = favorite(c)
        ? stars.filter((x) => x !== c.id)
        : [...stars, c.id];
      star(next);
      localStorage.sampleStars = JSON.stringify(next);
    }
  }
  const short = (id: string) =>
    models
      .find((x) => x.id === id)
      ?.name.split(": ")
      .pop() || id;
  function tryPrompt(prompt: string) {
    seedExperiment(prompt);
    jump("");
    warn("");
    go(4);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (page !== 4) seedExperiment(undefined);
  }, [page]);
  function grid(items: Clip[], library = false) {
    return (
      <div className="grid">
        {items.map((x) => (
          <div className="clipTile" key={x.id}>
            <button
              className={"tile " + (x === c ? "selected" : "")}
              onClick={() => {
                select(x.id);
                go(0);
                window.scrollTo(0, 0);
              }}
            >
              <div>
                {x.thumbnail ? (
                  <img loading="lazy" alt="" src={x.thumbnail} />
                ) : x.video ? (
                  <video
                    muted
                    playsInline
                    preload="metadata"
                    src={x.video + "#t=0.1"}
                  />
                ) : (
                  x.status
                )}
                <span>{x.demo ? "Demo" : x.duration + "s"}</span>
                {favorite(x) && <Heart fill="currentColor" />}
              </div>
              <strong>{title(x)}</strong>
              <small>
                {x.at
                  ? short(x.model) +
                    " · " +
                    (x.cost == null
                      ? "Held " + money(x.estimate)
                      : money(x.cost))
                  : "Sample · 5s"}
              </small>
            </button>
            {library && x.video && (
              <TryPrompt onClick={() => tryPrompt(x.prompt)} />
            )}
          </div>
        ))}
      </div>
    );
  }
  const options = models
    .map((x) => {
      const img =
        filter === "Image" ||
        (filter !== "Text" && x.required_input_modalities?.includes("image"));
      return { x, img: !!img, p: price(x, defaults(x), img) };
    })
    .filter(
      ({ x, img }) =>
        (filter === "All" || supports(x, img)) &&
        (x.id + x.name).toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => (a.p ?? Infinity) - (b.p ?? Infinity));
  const reason =
    (finalPrompt.length > 4000
      ? "Shorten the combined prompt to 4,000 characters."
      : "") ||
    budget?.error ||
    (!budget
      ? "Checking connection…"
      : !fresh && !budget.demo
        ? "Live pricing unavailable"
        : cost === null
          ? "Select a supported model"
          : cost > (budget?.remaining ?? 0)
            ? "Estimate exceeds remaining budget"
            : "");
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <i>
              <b />
              <b />
              <b />
            </i>
            Video Lab
          </div>
          <nav>
            {[0, 4, 1, 2, 3].map((i) => {
              const x = pages[i];
              const Icon = icons[i];
              return (
                <button
                  key={x}
                  className={page === i ? "active" : ""}
                  onClick={() => {
                    jump("");
                    if (location.hash)
                      window.history.replaceState(null, "", location.pathname);
                    go(i);
                    filterBy("All");
                    find("");
                  }}
                >
                  <Icon />
                  {x}
                </button>
              );
            })}
          </nav>
          {page === 3 && !budget ? (
            <div className="account">
              <small>Local library</small>
            </div>
          ) : (
            <div className="account">
              <button className="demo" onClick={() => show("setup")}>
                <span />
                {!budget
                  ? "Checking"
                  : budget.demo
                    ? "Demo mode"
                    : budget.error
                      ? "Key issue"
                      : "Live mode"}
              </button>
              <button
                className="wallet"
                onClick={() => {
                  funds().catch(report);
                  show("setup");
                }}
              >
                <span>
                  {budget?.error
                    ? "Unavailable"
                    : money(budget?.remaining ?? 0) + " left"}{" "}
                  <small>/ {money(MONTH)}</small>
                </span>
                <progress max={MONTH} value={budget?.remaining ?? 0} />
              </button>
              <button title="Settings" onClick={() => show("setup")}>
                <Settings2 />
              </button>
            </div>
          )}
        </div>
      </header>
      <main>
        {error && (
          <div className="error" role="alert">
            {error}
            <button title="Dismiss" onClick={() => warn("")}>
              <X />
            </button>
          </div>
        )}
        {page === 0 && (
          <div className="workspace">
            <aside>
              <div className="line">
                <h1>New generation</h1>
                <button
                  title="Reset"
                  onClick={() => {
                    if (m) {
                      clearStyle();
                      edit(defaults(m));
                      mode(!!m.required_input_modalities?.includes("image"));
                    }
                    warn("");
                  }}
                >
                  <RefreshCcw />
                </button>
              </div>
              <div className="tabs">
                {["Text to video", "Image to video"].map((x, i) => (
                  <button
                    key={x}
                    onClick={() => setMode(!!i)}
                    className={imageMode === !!i ? "on" : ""}
                  >
                    {i ? <Image /> : <Type />}
                    {x}
                  </button>
                ))}
              </div>
              {imageMode && (
                <label
                  className="drop"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    upload(e.dataTransfer.files[0]);
                  }}
                >
                  {draft.image ? (
                    <>
                      <img src={draft.image} />
                      Replace first frame
                    </>
                  ) : (
                    <>
                      <Upload />
                      Drop or choose a starting image
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => upload(e.target.files?.[0])}
                  />
                </label>
              )}
              <div>
                <div className="line">
                  <label htmlFor="prompt">Prompt</label>
                  <button
                    className="link"
                    onClick={() =>
                      patch({
                        prompt: [carpet, ...scenes][
                          ([carpet, ...scenes].indexOf(draft.prompt) + 1) % 5
                        ],
                      })
                    }
                  >
                    <Shuffle />
                    Try example
                  </button>
                </div>
                <div className="prompt">
                  <textarea
                    id="prompt"
                    maxLength={4000}
                    value={draft.prompt}
                    placeholder="Describe your scene, motion, and camera movement…"
                    onChange={(e) => patch({ prompt: e.target.value })}
                  />
                  <small>{finalPrompt.length} / 4000</small>
                </div>
              </div>
              <StyleInput key={revision} value={style} onChange={apply} />
              <div>
                <div className="line">
                  <label htmlFor="model">Model</label>
                  <button
                    className="link"
                    onClick={() => {
                      filterBy(imageMode ? "Image" : "Text");
                      find("");
                      go(1);
                    }}
                  >
                    Browse models
                    <ArrowUpRight />
                  </button>
                </div>
                <div className="select">
                  <Boxes />
                  <select
                    id="model"
                    value={m?.id ?? ""}
                    onChange={(e) =>
                      choose(
                        models.find((x) => x.id === e.target.value)!,
                        imageMode,
                      )
                    }
                  >
                    {!m && <option value="">Choose model</option>}
                    {models
                      .filter((x) => supports(x, imageMode))
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {short(x.id)} · {x.id.split("/")[0]}
                        </option>
                      ))}
                  </select>
                  <ChevronDown />
                </div>
              </div>
              <div className="settings">
                {m &&
                  (
                    [
                      ["Duration", "duration", lengths(m), Clock3],
                      ["Resolution", "resolution", sizes(m), Monitor],
                      [
                        "Aspect ratio",
                        "aspect_ratio",
                        m.supported_aspect_ratios ?? [],
                        Ratio,
                      ],
                    ] as const
                  ).map(([label, k, values, Icon]) => (
                    <label key={k}>
                      {label}
                      <div className="select">
                        <Icon />
                        <select
                          aria-label={label}
                          value={draft[k] ?? ""}
                          onChange={(e) =>
                            patch({
                              [k]:
                                k === "duration"
                                  ? +e.target.value
                                  : e.target.value,
                            })
                          }
                        >
                          {values.map((v) => (
                            <option key={v} value={v}>
                              {v}
                              {k === "duration" ? "s" : ""}
                            </option>
                          ))}
                        </select>
                        <ChevronDown />
                      </div>
                    </label>
                  ))}
              </div>
              <div className="line">
                <label>
                  <AudioLines />
                  Generate audio
                </label>
                <button
                  role="switch"
                  aria-label="Generate audio"
                  aria-checked={draft.generate_audio}
                  className="switch"
                  disabled={!m?.generate_audio}
                  onClick={() =>
                    patch({ generate_audio: !draft.generate_audio })
                  }
                >
                  <i />
                </button>
              </div>
              <div className="bill">
                <div className="line">
                  <span>Estimated cost</span>
                  <strong>
                    {cost === null ? "Unavailable" : money(cost)}{" "}
                    <small>/ clip</small>
                  </strong>
                </div>
                {reason && <p>{reason}</p>}
                {!reason && cost !== null && cost > WARN_AT && (
                  <p>
                    This clip is above {money(WARN_AT)}. Check the duration and
                    resolution before confirming.
                  </p>
                )}
                <button
                  className="primary"
                  disabled={
                    busy ||
                    !budget ||
                    !!reason ||
                    !draft.prompt.trim() ||
                    (imageMode && !draft.image)
                  }
                  onClick={() => run()}
                >
                  <WandSparkles />
                  {busy
                    ? "Checking…"
                    : budget?.demo
                      ? "Generate demo"
                      : "Review generation"}
                </button>
                <small>
                  {budget?.demo
                    ? fresh
                      ? "Demo uses sample footage · No credits spent"
                      : "Offline prices · Demo only · No credits spent"
                    : "Confirm each run before spending"}
                </small>
              </div>
            </aside>
            <section>
              <div className="line preview">
                <h1>Preview</h1>
                <div className="actions">
                  <button
                    title="Favorite"
                    aria-pressed={!!favorite(c)}
                    onClick={() => heart().catch(report)}
                  >
                    <Heart fill={favorite(c) ? "currentColor" : "none"} />
                  </button>
                  <button
                    title="Reuse settings"
                    onClick={() => reuse(c).catch(report)}
                  >
                    <Repeat2 />
                    Reuse
                  </button>
                  {c.video && (
                    <a title="Download" download={c.id + ".mp4"} href={c.video}>
                      <Download />
                    </a>
                  )}
                </div>
              </div>
              <Player
                key={c.id + c.status}
                clip={c}
                retry={() =>
                  api("retry", { id: c.id }).then(load).catch(report)
                }
              />
              <div className="details">
                {c.at ? (
                  <ClipPrompt key={c.id} prompt={c.prompt} />
                ) : (
                  <h3>{title(c)}</h3>
                )}
                <small>
                  {short(c.model)} · {c.duration}s · {c.resolution} ·{" "}
                  {c.aspect_ratio}
                  {c.at
                    ? " · " +
                      (c.generate_audio ? "Audio on" : "Audio off") +
                      " · " +
                      new Date(c.at).toLocaleString()
                    : ""}
                </small>
                {c.at > 0 && (
                  <p>
                    Estimate {money(c.estimate)} ·{" "}
                    {c.cost == null
                      ? "Charge pending, estimate held"
                      : "Charged " + money(c.cost)}
                    {c.demo ? " · Sample playback only" : ""}
                  </p>
                )}
                {!c.demo &&
                  c.cost == null &&
                  !["pending", "submitting"].includes(c.status) && (
                    <button
                      className="link"
                      onClick={() => {
                        changeActual("");
                        show("settle");
                      }}
                    >
                      Reconcile charge
                    </button>
                  )}
              </div>
              <Reaction
                key={c.id}
                clip={c}
                label="selected clip"
                refresh={load}
              />
              <div className="line recent">
                <h2>Recent clips</h2>
                <button
                  className="link"
                  onClick={() => {
                    only(false);
                    go(3);
                  }}
                >
                  View library
                  <ArrowRight />
                </button>
              </div>
              {grid(clips.slice(0, 4))}
            </section>
          </div>
        )}
        {page === 4 && (
          <Experiment
            key={target}
            initialGroup={target}
            start={
              experimentPrompt === undefined
                ? { prompt: finalPrompt, image: draft.image }
                : { prompt: experimentPrompt }
            }
            api={api}
            models={models}
            history={history}
            budget={budget}
            fresh={fresh}
            read={read}
            reload={() => Promise.all([load(), funds()])}
            open={(clip, copy) => {
              select(clip.id);
              go(0);
              if (copy) reuse(clip).catch(report);
            }}
          />
        )}
        {page === 1 && (
          <section>
            <div className="line">
              <h1>Models</h1>
              <button onClick={() => refresh().catch(report)}>
                <RefreshCcw />
                {fresh ? "Refresh catalog" : "Offline catalog · Retry"}
              </button>
            </div>
            <p>
              Sorted by estimated cost for the shortest clip at the lowest
              resolution. Prices exclude optional audio.
            </p>
            <div className="filters">
              <input
                placeholder="Search models"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              {["All", "Text", "Image"].map((f) => (
                <button
                  key={f}
                  className={filter === f ? "on" : ""}
                  onClick={() => filterBy(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {options.map(({ x, img, p }) => (
              <div className="model" key={x.id}>
                <div>
                  <strong>{x.name}</strong>
                  {Date.now() / 1000 - x.created < 30 * 86400 && <em>New</em>}
                  <small>
                    {x.id} · {supports(x, false) ? "Text " : ""}
                    {supports(x, true) ? "Image " : ""}
                    {p
                      ? "· " +
                        defaults(x).duration +
                        "s at " +
                        defaults(x).resolution
                      : ""}
                  </small>
                </div>
                <span>{p ? money(p) : "Unavailable"}</span>
                <button disabled={!p} onClick={() => choose(x, img)}>
                  Select
                </button>
              </div>
            ))}
            {!options.length && <p>No matching models.</p>}
          </section>
        )}
        {page === 2 && (
          <Compare clips={clips.filter((x) => x.video)} initial={c} />
        )}
        {page === 3 && (
          <section>
            <div className="line recent">
              <h1>Library</h1>
              <button
                className={favorites ? "on" : ""}
                onClick={() => only(!favorites)}
              >
                <Heart />
                Favorites
              </button>
            </div>
            <div className="vibeModes">
              {["Vibe search", "Keywords"].map((x, i) => (
                <button
                  key={x}
                  className={vibeMode === !i ? "on" : ""}
                  onClick={() => vibe(!i)}
                >
                  {x}
                </button>
              ))}
            </div>
            <Vibes
              key={String(vibeMode)}
              keywords={!vibeMode}
              tryPrompt={tryPrompt}
              extra={(q) => {
                const demos = clips.filter(
                  (x) => x.demo && matches(x, q) && (!favorites || favorite(x)),
                );
                return demos.length ? (
                  <>
                    <h2 className="recent">Demo clips</h2>
                    {grid(demos, true)}
                  </>
                ) : null;
              }}
              clips={history}
              favorites={favorites}
              api={api}
              load={load}
              open={(c) => {
                if (c.experiment) {
                  jump(c.experiment);
                  go(4);
                } else {
                  select(c.id);
                  go(0);
                }
                window.scrollTo(0, 0);
              }}
            />
          </section>
        )}
      </main>
      <dialog ref={modal} onCancel={() => show("")}>
        <div className="line">
          <h1>
            {dialog === "review"
              ? "Review generation"
              : dialog === "settle"
                ? "Reconcile charge"
                : "Budget & connection"}
          </h1>
          <button title="Close" onClick={() => show("")}>
            <X />
          </button>
        </div>
        {dialog === "settle" ? (
          <>
            <p>
              Verify the final charge for {c.model} at{" "}
              {new Date(c.at).toLocaleString()} in{" "}
              <a
                href="https://openrouter.ai/activity"
                target="_blank"
                rel="noreferrer"
              >
                OpenRouter activity
              </a>
              . Only enter zero if you confirmed there was no charge.
            </p>
            <label>
              Final cost in USD
              <input
                type="number"
                min="0"
                step="any"
                value={actual}
                onChange={(e) => changeActual(e.target.value)}
              />
            </label>
            <p>
              This replaces the local hold of {money(c.estimate)}. It does not
              change billing at OpenRouter.
            </p>
            <button
              className="primary"
              disabled={busy || !actual || Number(actual) < 0}
              onClick={settle}
            >
              Save verified cost
            </button>
          </>
        ) : dialog === "review" && quote ? (
          <>
            <p>{finalPrompt}</p>
            {draft.image && <img src={draft.image} />}
            <p>
              {draft.model} · {draft.duration}s · {draft.resolution} ·{" "}
              {draft.aspect_ratio} · Audio {draft.generate_audio ? "on" : "off"}
            </p>
            <h3>
              Estimate {money(quote.estimate)} · {money(quote.b.remaining)}{" "}
              available
            </h3>
            <p>
              {!quote.b.demo && quote.estimate > WARN_AT && (
                <strong>
                  Above {money(WARN_AT)} · About{" "}
                  {money(
                    Math.round((quote.b.remaining - quote.estimate) * 100) /
                      100,
                  )}{" "}
                  would remain.
                </strong>
              )}{" "}
              {quote.b.demo
                ? "This saves a local test with sample footage. Nothing is sent to OpenRouter."
                : "Your prompt and any starting image will be sent to OpenRouter. Final charges may differ from the estimate."}
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(true)}
            >
              <Check />
              {quote.b.demo
                ? "Run demo · $0.00"
                : "Confirm paid run · est. " + money(quote.estimate)}
            </button>
          </>
        ) : (
          <>
            <p>
              {budget?.demo
                ? "Demo mode uses local samples. Your prompts and images stay on this Mac."
                : budget?.error || "Connected to OpenRouter."}
            </p>
            <h3>
              {money(budget?.remaining ?? 0)} available ·{" "}
              {money(budget?.held ?? 0)} held
            </h3>
            <p>
              {money(MONTH)} monthly budget. Estimates above {money(WARN_AT)}{" "}
              trigger a reminder. Pending or uncertain charges stay reserved.
            </p>
            {budget?.lifetimeRemaining !== undefined ? (
              <p>
                OpenRouter key · {money(budget.lifetimeRemaining)} remaining on
                the lifetime limit. Video Lab applies its own {money(MONTH)}{" "}
                monthly budget.
              </p>
            ) : (
              (budget?.demo || budget?.error) && (
                <p>
                  Create a dedicated{" "}
                  <a
                    href="https://openrouter.ai/settings/keys"
                    target="_blank"
                    rel="noreferrer"
                  >
                    OpenRouter key
                  </a>{" "}
                  with a {money(MONTH)} monthly or $50 lifetime limit. Set
                  VIDEO_LAB_KEY in the project’s .env file and restart the app.
                  Leave it empty to use demo mode.
                </p>
              )
            )}
          </>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
