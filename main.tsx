import "@fontsource-variable/inter/index.css";
import "./style.css";
import { MixingRoom } from "./MixingRoom";
import { useLocalCreate } from "./LocalCreate";
import { StyleGuide } from "./StyleGuide";
import { Compare } from "./Compare";
import { pricedSeedance, seedanceOutput } from "./shared";
import { Town } from "./TownBrowser";
import { ClipPrompt } from "./ClipPrompt";
import { ModelsGuide, ModelHint } from "./ModelsGuide";
import { modelTrackRecord } from "./modelGuide";
import { Vibes, TryPrompt } from "./VibeSearch";
import { Reaction, matches } from "./Reaction";
import React, { useState, useEffect, useRef } from "react";
import { Experiment, type ExperimentDraft, StyleInput, compose, carpet } from "./experiments";
import { FlaskConical } from "lucide-react";
import { createRoot } from "react-dom/client";
import {
  WandSparkles,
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
import "./opening.css";
import { ArrowUp, ImagePlus } from "lucide-react";
import { Store } from "./Store";
import { Between } from "./Between";
import { Surreal } from "./Surreal";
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
const pages = ["Create", "Models", "Compare", "Store", "Experiment"];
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
function App() {
  const [pairIds, rememberPair] = useState<string[]>([]);
  const [style, apply] = useState(""),
    [revision, reset] = useState(0);
  function clearStyle() {
    apply("");
    reset((n) => n + 1);
  }
  const [catalog, setCatalog] = useState(location.hash !== "#vibes");
  const [storeKind, setStoreKind] = useState(
    location.hash === "#library/mixes" ? "Mixes" : "All media",
  );
  const [surreal, setSurreal] = useState(location.hash === "#surreal");
  const [between, setBetween] = useState(location.hash === "#between-takes");
  function browse(on: boolean) {
    setCatalog(on);
    setBetween(false); setSurreal(false);
    if (["#surreal","#between-takes"].includes(location.hash))
      window.history.replaceState(null, "", location.pathname);
  }
  const [vibeMode, vibe] = useState(true);

  const [townRun, setTownRun] = useState<{ title: string; style: string }>();
  const [experimentDraft, rememberDraft] = useState<ExperimentDraft>();
  const [experimentPrompt, seedExperiment] = useState<string>();
  const [target, jump] = useState("");
  useEffect(() => {
    const route = () => {
      const [kind, id] = location.hash.slice(1).split("/");
      if (kind === "mixing") { go(7); return; }
      if (kind === "library") {
        setStoreKind(id === "mixes" ? "Mixes" : "All media");
        browse(true);
        go(3);
        return;
      }
      if (kind === "create") {
        setLocal(true);
        go(0);
        return;
      }
      if (kind === "between-takes") { setBetween(true); setSurreal(false); go(3); return; }
      if (kind === "surreal") {
        setBetween(false); setSurreal(true);
        go(3);
        return;
      }
      if (kind === "store") {
        browse(true);
        go(3);
        return;
      }
      if (kind === "vibes") {
        go(3);
        browse(false);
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
        setLocal(false); go(0);
      }
    };
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  const [actual, changeActual] = useState("");
  const [page, go] = useState(5),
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
  const [local, setLocal] = useState(true);
  const ltx = useLocalCreate(
    local && page === 0,
    api,
    finalPrompt,
    imageMode,
    draft.image,
    (nextImage) => {
      if (nextImage) {
        mode(true);
        patch({ image: nextImage });
      } else {
        patch({ image: undefined });
      }
    },
  );
  const clips = [
      ...history.filter((x) => !x.experiment || x.revealed),
      ...samples,
    ],
    c = clips.find((x) => x.id === focus) ?? clips[0],
    m = models.find((x) => x.id === draft.model);
  const nativeOutput =
    pricedSeedance(m?.id) && !imageMode
      ? seedanceOutput(draft)
      : null;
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
  useEffect(() => {
    if (between && page === 3) { refresh().catch(() => live(false)); funds().catch(() => setBudget(undefined)); }
  }, [between,page]);
  const report = (e: unknown) =>
    warn(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    if (page !== 5 && page !== 3 && page !== 2) return;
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
    if (page !== 7 && page !== 6 && page !== 3 && page !== 5 && !(local && page === 0) && (!budget || !models.length)) Promise.all([funds(), refresh()]).catch(report);
  }, [page, local]);
  useEffect(() => {
    if (
      !history.some(
        (x) =>
          ["queued", "submitting", "pending"].includes(x.status) ||
          (!x.demo && x.video && !x.thumbnail && !x.syncError),
      )
    )
      return;
    const id = setTimeout(
      () =>
        Promise.all([load(), ...(page === 3 || page === 7 ? [] : [funds()])]).catch(report),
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
    setLocal(false); go(0);
    warn("");
  }
  function setMode(img: boolean) {
    if (img === imageMode) return;
    if (m && !supports(m, img)) {
      const next =
        models.find((x) => x.id === "alibaba/wan-3.0") ??
        models.find((x) => supports(x, img));
      if (next) { const offline = local; choose(next, img); setLocal(offline); return; }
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
    if (page !== 4) {
      seedExperiment(undefined);
      setTownRun(undefined);
    }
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
                setLocal(false); go(0);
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
  const composer = useRef<HTMLTextAreaElement>(null);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    // On narrow screens the menu scrolls. Keep the current section in view.
    const nav = menu.current;
    const here = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && here)
      nav.scrollLeft =
        here.offsetLeft - nav.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
  }, [page]);
  const [offset, rotate] = useState(0);
  const recent = clips.filter(x => !x.demo && x.video && x.thumbnail && x.prompt);
  function openCreate() {
    setLocal(true); go(0);
    window.scrollTo(0, 0);
  }
  const records = modelTrackRecord(history);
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
          <button className="brand" aria-label="Video Store home" onClick={() => {
            window.history.replaceState(null, "", location.pathname);
            jump("");
            go(5);
            window.scrollTo(0, 0);
          }}>
            <img src="/icon.svg" alt="" />
            Video Store
          </button>
          <nav ref={menu}>
            {[3, 0, 4, 1, 2].map((i) => {
              const x = pages[i];
              return (
                <button
                  key={x}
                  className={page === i ? "active" : ""}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => {
                    jump("");
                    if (location.hash)
                      window.history.replaceState(null, "", location.pathname);
                    if (i === 3) {
                      setStoreKind("All media");
                      browse(true);
                    }
                    go(i);
                    filterBy("All");
                    find("");
                  }}
                >
                  {x}
                </button>
              );
            })}
            <button className={page === 7 ? "active" : ""} aria-current={page === 7 ? "page" : undefined} onClick={() => { go(7); window.history.replaceState(null,"","#mixing") }}>Mixing Room</button>
          </nav>
          {(page === 7 || page === 5 || (page === 0 && local)) ? <div className="account"><small>Local studio · $0</small></div> : page === 3 && !budget ? (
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
                  {!budget
                    ? "Budget"
                    : budget.error
                    ? "Unavailable"
                    : "$" + (Math.floor((budget?.remaining ?? 0) * 100) / 100).toFixed(2) + " left"}{" "}
                  <small>of ${MONTH}</small>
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
        {page === 7 && <MixingRoom />}
        {page === 5 && (
          <section className="opening">
            <div className="intro">
              <h1>What do you want to film?</h1>
              <div className="composer">
                <textarea ref={composer} autoFocus aria-label="Scene prompt"
                  placeholder="Describe a scene, a camera move, a mood…"
                  value={draft.prompt} onChange={e => patch({prompt: e.target.value})}
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (draft.prompt.trim()) openCreate();
                    }
                  }} />
                <div className="composeTools">
                  {draft.image ? (
                    <button onClick={() => setMode(false)} aria-label="Remove first frame">
                      <img src={draft.image} alt="" /> First frame <X />
                    </button>
                  ) : (
                    <button onClick={() => { setMode(true); openCreate(); }}>
                      <ImagePlus /> First frame
                    </button>
                  )}
                  <button onClick={() => tryPrompt(draft.prompt)}><FlaskConical /> Experiment</button>
                  <button className="nextScene" disabled={!draft.prompt.trim()} onClick={openCreate}
                    title="Continue to generation settings" aria-label="Continue to generation settings"><ArrowUp /></button>
                </div>
              </div>
            </div>
            {recent.length > 0 && <>
              <div className="shelfTitle">
                <h2>From your store</h2>
                {recent.length > 5 && <button aria-label="Shuffle scenes" onClick={() => rotate((offset + 5) % recent.length)}><Shuffle /></button>}
                <button onClick={() => {browse(true); go(3)}}>View all <ArrowRight /></button>
              </div>
              <div className="sceneShelf">
                {recent.slice(offset).concat(recent.slice(0, offset)).slice(0, 10).map(x => (
                  <button key={x.id} title={x.prompt} aria-label={"Use prompt: " + x.prompt}
                    onClick={() => { patch({prompt: x.prompt}); composer.current?.focus(); window.scrollTo(0,0); }}>
                    <img src={x.thumbnail} alt="" />
                    <span>Use prompt <ArrowUp /></span>
                  </button>
                ))}
              </div>
            </>}
          </section>
        )}
        {page === 0 && (
          <div className="workspace">
            <aside>
              <div className="line">
                <h1>New generation</h1>
                <button
                  title="Reset"
                  onClick={() => {
                    if (local) {
                      clearStyle();
                      patch({prompt: "", image: undefined});
                      mode(false);
                    } else if (m) {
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
              <div className="engines">
                <button aria-pressed={local} onClick={() => setLocal(true)}><strong>LTX / Wan</strong><small>Local · $0</small></button>
                <button aria-pressed={!local} onClick={() => setLocal(false)}><strong>OpenRouter</strong><small>Paid cloud models</small></button>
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
              <Town
                models={models}
                load={(prompt, style, setup) => {
                  if (setup) mode(false);
                  edit({ ...(setup ?? draft), prompt });
                  apply(style);
                  reset((n) => n + 1);
                  warn("");
                }}
                compare={(title, prompt, style) => {
                  setTownRun({ title, style });
                  tryPrompt(prompt);
                }}
              />
              <div>
                <div className="line">
                  <label htmlFor="prompt">Prompt</label>
                  <StyleGuide history={history} value={draft.prompt} update={prompt => patch({prompt})} />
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
              {local ? ltx.controls : <>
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
                  <Film />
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
                {m && (
                  <ModelHint
                    model={m}
                    imageMode={imageMode}
                    record={records[m.id]}
                  />
                )}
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
                        m.supported_aspect_ratios?.filter(
                          (aspect_ratio) =>
                            !pricedSeedance(m.id) ||
                            seedanceOutput({ ...draft, aspect_ratio }),
                        ) ?? [],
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
                              ...(k === "resolution" && pricedSeedance(m.id) &&
                                !seedanceOutput({ ...draft, resolution: e.target.value })
                                ? { aspect_ratio: "16:9" } : {}),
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
                {nativeOutput && cost !== null && (
                  <small>
                    Estimated output · {nativeOutput.width} ×{" "}
                    {nativeOutput.height} · {nativeOutput.frames} frames ·{" "}
                    {nativeOutput.tokens.toLocaleString()} tokens
                  </small>
                )}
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
              </>}
            </aside>
            {local ? ltx.preview : <section>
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
                  !["queued", "pending", "submitting"].includes(c.status) && (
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
                    browse(false);
                    go(3);
                  }}
                >
                  View clip library
                  <ArrowRight />
                </button>
              </div>
              {grid(clips.slice(0, 4))}
            </section>}
          </div>
        )}
        {page === 4 && (
          <Experiment
            key={target}
            initialGroup={target}
            remember={rememberDraft}
            start={
              experimentPrompt === undefined
                ? experimentDraft ?? { prompt: finalPrompt, image: draft.image }
                : { prompt: experimentPrompt, town: townRun }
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
              setLocal(false); go(0);
              if (copy) reuse(clip).catch(report);
            }}
          />
        )}
        {page === 1 && (
          <ModelsGuide
            models={models}
            history={history}
            fresh={fresh}
            filter={filter}
            search={search}
            onFilter={filterBy}
            onSearch={find}
            onRefresh={() => refresh().catch(report)}
            onSelect={(x, img) => choose(x, img)}
          />
        )}
        {page === 2 && (
          <Compare
            clips={history}
            samples={samples}
            api={api}
            initial={c}
            ids={pairIds}
            remember={rememberPair}
            favorite={favorite}
            short={short}
            title={title}
          />
        )}
        {page === 3 && (
          <section>
            <div className="storeHead">
              <h1>Store</h1>
            <div className="vibeModes">
              <button
                className={catalog && !surreal && !between ? "on" : ""}
                onClick={() => browse(true)}
              >
                Catalog
              </button>
              <button
                className={surreal ? "on" : ""}
                onClick={() => {
                  setBetween(false); setSurreal(true);
                  window.history.replaceState(null, "", "#surreal");
                }}
              >
                Surreal series
              </button>
              <button className={between?"on":""} onClick={()=>{setBetween(true);setSurreal(false);window.history.replaceState(null,"","#between-takes")}}>Between Takes</button>
              {["Vibe search", "Keywords"].map((x, i) => (
                <button
                  key={x}
                  className={!catalog && !surreal && !between && vibeMode === !i ? "on" : ""}
                  onClick={() => {
                    browse(false);
                    vibe(!i);
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
              {!surreal && !between && (
                <button
                  className="quiet"
                  aria-pressed={favorites}
                  onClick={() => only(!favorites)}
                >
                  <Heart fill={favorites ? "currentColor" : "none"} />
                  Favorites
                </button>
              )}
            </div>
            {between ? <Between remaining={budget?.remaining} models={fresh ? models : []} clips={clips} review={d => {
              apply(""); mode(false); edit(d); setLocal(false); go(0);
              window.history.replaceState(null,"",location.pathname);
              window.scrollTo(0,0);
            }} /> : surreal ? (
              <Surreal />
            ) : catalog ? (
              <Store
                initialKind={storeKind}
                compare={(ids) => {
                  rememberPair(ids);
                  go(2);
                  window.scrollTo(0, 0);
                }}
                clips={history}
                favorites={favorites}
                api={api}
                load={load}
                useFrame={async (file, destination) => {
                  const image = await read(file);
                  const experiment = destination === "Experiment";
                  const old = experiment ? experimentDraft?.image : draft.image;
                  if (old && old !== image && !window.confirm(
                    "Replace the first frame in " + destination + "? Your motion prompt will stay."
                  )) return;
                  if (experiment) {
                    rememberDraft({ ...(experimentDraft ?? { prompt: "" }), image });
                    jump("");
                    go(4);
                  } else if (local) {
                    patch({ image });
                    mode(true);
                    go(0);
                  } else {
                    const options = models.length
                      ? models
                      : ((await api("models")).models as Model[]);
                    const current = options.find(x => x.id === draft.model);
                    if (!current || price(current, draft, true) == null) {
                      const next = options.find(x => price(x, defaults(x), true) != null);
                      if (!next) throw Error("No priced first-frame model available. Create is unchanged.");
                      if (!window.confirm(
                        draft.model + " cannot use these settings with a first frame. Switch to " +
                        next.name + " and reset output settings? Your motion prompt will stay."
                      )) return;
                      edit({ ...defaults(next), prompt: draft.prompt, image });
                    } else {
                      edit({ ...draft, image });
                    }
                    list(options);
                    setQuote(undefined);
                    mode(true);
                    setLocal(false); go(0);
                  }
                  warn("");
                  window.scrollTo(0, 0);
                }}
              />
            ) : (
              <Vibes
                key={String(vibeMode)}
                keywords={!vibeMode}
                tryPrompt={tryPrompt}
                extra={(q) => {
                  const demos = clips.filter(
                    (x) =>
                      x.demo && matches(x, q) && (!favorites || favorite(x)),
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
                    setLocal(false); go(0);
                  }
                  window.scrollTo(0, 0);
                }}
              />
            )}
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
                the lifetime limit. Video Store applies its own {money(MONTH)}{" "}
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
