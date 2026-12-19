import { StyleGuide } from "./StyleGuide";
import { townSetup, styleName, townStyle } from "./town.ts";
import { ClipPrompt } from "./ClipPrompt";
import { describeModel } from "./modelGuide";
import { Reaction, matches } from "./Reaction";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  EyeOff,
  Eye,
  Heart,
  FlaskConical,
  Play,
  Pause,
  Repeat2,
  Upload,
  X,
  Shuffle,
  RotateCcw,
} from "lucide-react";
import {
  defaults,
  lengths,
  sizes,
  money,
  price,
  supports,
  WARN_AT,
  type Model,
  type Draft,
  type Clip,
  type Budget,
} from "./shared";
import "./experiments.css";

export const carpet =
  "Handheld consumer camcorder footage from 2004. Inside a fluorescent-lit suburban department store, several middle-aged customers are patiently waiting in line to have their shadows measured. An employee in a burgundy polo shirt kneels on the carpet with a yellow measuring tape. Everyone behaves as though this is an entirely routine service. The camera operator slowly zooms in from behind a clothing rack. Slight autofocus hunting, natural exposure fluctuations, ordinary retail atmosphere. No dramatic lighting or cinematic composition.";
const presets: Record<string, string> = {
  [styleName]: townStyle,
  "Surreal Realism":
    "Keep the impossible detail physically present, with convincing weight, shadows and reflections. Everyone treats it as routine. Natural light, unremarkable framing, no visual effects flourishes.",
  "Found Footage":
    "Consumer camcorder, handheld at chest height. Slightly late reframing, brief autofocus hunting, clipped highlights. One continuous take by an ordinary bystander.",
  "Municipal Surrealism":
    "An aging public facility with waxed linoleum, laminated instructions and flat fluorescent light. Staff carry out an inexplicable civic procedure with practiced efficiency.",
  "Commercial Dream":
    "An earnest regional television spot for a fictional product. Practical studio lighting, saturated packaging, a slow push toward the demonstration table.",
  "Analog Memory":
    "Early home video with soft detail, warm household light and uneven auto exposure. A familiar room seen from just below eye level.",
  "Liminal Documentary":
    "An observational wide shot of an unexplained public space between uses. Hold the frame as one small detail changes. Neutral colors and available light.",
};
export function StyleInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [saved, save] = useState<Record<string, string>>(() =>
    JSON.parse(localStorage.labStyles || "{}"),
  );
  const [name, set] = useState(() =>
    value
      ? (Object.keys(presets).find((k) => (saved[k] ?? presets[k]) === value) ??
        "Custom")
      : "",
  );
  function update(v: string) {
    const next = { ...saved, [name]: v };
    localStorage.labStyles = JSON.stringify(next);
    save(next);
    onChange(v);
  }
  return (
    <div className="styles">
      <label>
        Style preset
        <select
          value={name}
          onChange={(e) => {
            const k = e.target.value;
            set(k);
            onChange(saved[k] ?? presets[k] ?? "");
          }}
        >
          <option value="">No preset</option>
          {name === "Custom" && <option>Custom</option>}
          {Object.keys(presets).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {name && (
        <>
          <textarea
            aria-label="Style instructions"
            value={value}
            onChange={(e) => update(e.target.value)}
          />
          <div className="line">
            <small>Saved here · Appended to prompt</small>
            <button className="link" onClick={() => update(presets[name])}>
              <RotateCcw />
              Reset
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export const compose = (prompt: string, style: string) =>
  [prompt.trim(), style.trim()].filter(Boolean).join("\n\n");
export type ExperimentDraft = {
  prompt: string;
  image?: string;
  name?: string;
  style?: string;
  settings?: Record<string, Partial<Draft>>;
  selection?: string[];
  ratio?: string;
};
type Props = {
  models: Model[];
  history: Clip[];
  budget?: Budget;
  fresh: boolean;
  api: (path: string, body?: object) => Promise<any>;
  reload: () => Promise<unknown>;
  read: (file: Blob) => Promise<string>;
  open: (clip: Clip, reuse: boolean) => void;
  remember: (draft: ExperimentDraft) => void;
  start: ExperimentDraft & {
    town?: { title: string; style: string };
  };
  initialGroup: string;
};
function Results({
  items,
  back,
  api,
  reload,
  open,
}: { items: Clip[]; back: () => void } & Pick<
  Props,
  "api" | "reload" | "open"
>) {
  const [shown, show] = useState(false),
    [playing, play] = useState(false),
    [error, warn] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const videos = () => Array.from(box.current!.querySelectorAll("video"));
  const first = items[0],
    blind = !shown,
    ready = items.filter((x) => x.video).length;
  function stop() {
    videos().forEach((v) => v.pause());
    play(false);
  }
  function toggle() {
    if (playing) return stop();
    play(true);
    videos().forEach((v) => {
      v.currentTime = 0;
      v.play().catch(() => {
        stop();
        warn("Could not play all clips. Try individual playback.");
      });
    });
  }
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const [lead, ...others] = videos();
      if (!lead || lead.paused) return stop();
      for (const v of others)
        if (
          v.readyState >= 3 &&
          Math.abs(v.currentTime - lead.currentTime) > 0.12
        )
          v.currentTime = lead.currentTime;
    }, 300);
    return () => clearInterval(id);
  }, [playing]);
  async function action(path: string, body: object) {
    try {
      await api(path, body);
      await reload();
      if (path === "reveal") show(true);
    } catch (e) {
      warn(String(e));
    }
  }
  return (
    <section className="exp">
      <button className="link" onClick={back}>
        <ArrowLeft />
        Experiments
      </button>
      <div className="line">
        <h1>{first.experimentName}</h1>
        <button
          onClick={() =>
            blind ? action("reveal", { id: first.experiment }) : show(false)
          }
        >
          {blind ? <Eye /> : <EyeOff />}
          {blind ? "Reveal models" : "Hide models"}
        </button>
      </div>
      <ClipPrompt prompt={first.prompt} heading="Shared prompt" />
      {first.image && (
        <details>
          <summary>Starting image</summary>
          <img src={first.image} alt="Shared starting frame" />
        </details>
      )}
      <div className="line">
        <p>
          {first.demo ? "Demo · Sample footage. " : ""}
          {blind
            ? "Blind comparison · Pick your favorites before revealing."
            : "Revealed · Clips are now in your library."}
        </p>
        <button className="primary" disabled={!ready} onClick={toggle}>
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause all" : "Play together"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="takes" ref={box}>
        {items.map((c) => {
          const label = "Clip " + String.fromCharCode(65 + c.slot!);
          return (
            <article key={c.id}>
              <div className="line">
                <h3>{label}</h3>
                <button
                  aria-label={"Favorite " + label}
                  aria-pressed={!!c.favorite}
                  disabled={!c.video}
                  onClick={() =>
                    action("favorite", { id: c.id, favorite: !c.favorite })
                  }
                >
                  <Heart fill={c.favorite ? "currentColor" : "none"} />
                </button>
              </div>
              {c.video ? (
                <video
                  controls
                  muted
                  playsInline
                  poster={c.thumbnail}
                  src={c.video}
                  onEnded={stop}
                />
              ) : (
                <div className="placeholder">
                  {c.status === "unknown"
                    ? "Submission uncertain"
                    : c.status === "never sent"
                      ? "Never sent"
                      : c.status}
                  {c.status === "download failed" && (
                    <button onClick={() => action("retry", { id: c.id })}>
                      Retry download
                    </button>
                  )}
                </div>
              )}
              {c.status === "never sent" && (
                <p>
                  No charge. A new run needs a fresh review and confirmation.
                </p>
              )}
              {c.status === "unknown" && (
                <p>
                  No job ID was saved. OpenRouter may have accepted the request.
                  {c.cost == null
                    ? " Estimate held. Check OpenRouter activity before starting another run."
                    : " Charge reconciled."}
                </p>
              )}
              <Reaction clip={c} label={label} refresh={reload} />
              {!blind && (
                <>
                  <div className="line">
                    <strong>{c.model}</strong>
                    <span>
                      {c.cost == null
                        ? "Held " + money(c.estimate)
                        : money(c.cost)}
                    </span>
                  </div>
                  <small>
                    {c.duration}s · {c.resolution} · {c.aspect_ratio} · Estimate{" "}
                    {money(c.estimate)}
                  </small>
                  <div className="line">
                    <button onClick={() => open(c, false)}>
                      View details
                      <ArrowRight />
                    </button>
                    <button onClick={() => open(c, true)}>
                      <Repeat2 />
                      Rerun in Create
                    </button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
export function Experiment({
  models,
  history,
  budget,
  fresh,
  api,
  reload,
  read,
  open,
  start,
  remember,
  initialGroup,
}: Props) {
  const batch = start.town ? townSetup(models, true) : undefined;
  const [name, setName] = useState(start.name ?? start.town?.title ?? ""),
    [prompt, text] = useState(start.prompt),
    [style, apply] = useState(start.style ?? start.town?.style ?? ""),
    [image, frame] = useState(start.image),
    [selection, pick] = useState(
      start.selection ?? batch?.map((x) => x.draft.model) ?? [
        "alibaba/wan-3.0",
        "x-ai/grok-imagine-video-1.5-lite",
      ],
    ),
    [settings, change] = useState<Record<string, Partial<Draft>>>(
      start.settings ?? (batch
        ? Object.fromEntries(
            batch.map(
              ({ draft: { model, duration, resolution, generate_audio } }) => [
                model,
                { duration, resolution, generate_audio },
              ],
            ),
          )
        : {
            "x-ai/grok-imagine-video-1.5-lite": { duration: 2 },
          }),
    ),
    [ratio, aspect] = useState(start.ratio ?? "16:9"),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [active, view] = useState(initialGroup),
    [query, search] = useState(""),
    [quote, review] = useState<{
      token: string;
      estimate: number;
      prices: number[];
      b: Budget;
    }>();
  const modal = useRef<HTMLDialogElement>(null);
  const [revision, resetStyle] = useState(0);
  // Only the editable fields survive tab changes. Quotes never travel with a draft.
  useEffect(() => {
    remember({ name, prompt, style, image, selection, settings, ratio });
  }, [remember, name, prompt, style, image, selection, settings, ratio]);
  async function useSetup(group: Clip[]) {
    wait(true);
    warn("");
    try {
      const first = group[0];
      const runs: Pick<
        Draft,
        "model" | "duration" | "resolution" | "generate_audio"
      >[] = await api("experiment-setup", { id: first.experiment });
      let source: string | undefined;
      if (first.image) {
        const res = await fetch(first.image);
        if (!res.ok) throw Error("Saved frame unavailable. Draft unchanged.");
        source = await read(await res.blob());
      }
      setName(first.experimentName ?? "");
      text(first.prompt);
      // History stores the final prompt, including the original preset text.
      apply("");
      resetStyle((n) => n + 1);
      frame(source);
      aspect(first.aspect_ratio);
      pick(runs.map((c) => c.model).sort());
      change(
        Object.fromEntries(
          runs.map(({ model, resolution, duration, generate_audio }) => [
            model,
            { resolution, duration, generate_audio },
          ]),
        ),
      );
      window.scrollTo(0, 0);
    } catch (e) {
      warn(String(e));
    } finally {
      wait(false);
    }
  }
  const final = compose(prompt, style);
  const groups = Array.from(
    new Set(history.flatMap((c) => (c.experiment ? [c.experiment] : []))),
  );
  const items = history
    .filter((c) => c.experiment === active)
    .sort((a, b) => a.slot! - b.slot!);
  const rows = models
    .filter(
      (m) => supports(m, !!image) && price(m, defaults(m), !!image) != null,
    )
    .map((m) => {
      const d = { ...defaults(m), ...settings[m.id], aspect_ratio: ratio };
      return {
        m,
        d,
        cost: price(m, d, !!image),
        selected: selection.includes(m.id),
      };
    })
    .sort(
      (a, b) =>
        (price(a.m, defaults(a.m), !!image) ?? 0) -
        (price(b.m, defaults(b.m), !!image) ?? 0),
    );
  const chosen = rows.filter((x) => x.selected);
  const unavailable = selection.filter(id => !chosen.some(x => x.m.id === id));
  const duration = chosen.length
    ? lengths(chosen[0].m).find((t) =>
        chosen.every((row) => lengths(row.m).includes(t)),
      )
    : undefined;
  const resolution = chosen.length
    ? sizes(chosen[0].m).find((r) =>
        chosen.every((row) => sizes(row.m).includes(r)),
      )
    : undefined;
  const matched = chosen.every(
    (x) =>
      x.d.duration === chosen[0].d.duration &&
      x.d.resolution === chosen[0].d.resolution,
  );
  function match() {
    if (!duration || !resolution) return;
    const next = { ...settings };
    for (const row of chosen)
      next[row.m.id] = { ...next[row.m.id], duration, resolution };
    change(next);
  }
  const total = Number(
    chosen.reduce((a, x) => a + (x.cost ?? 0), 0).toFixed(8),
  );
  const issue =
    budget?.error ||
    (!budget
      ? "Checking budget…"
      : !budget.demo && !fresh
        ? "Live pricing unavailable"
        : unavailable.length
          ? "Unavailable for " + (image ? "first frames" : "text") + " at current pricing: " + unavailable.join(", ")
          : chosen.length < 2
            ? "Choose at least two models."
            : chosen.some((x) => !x.cost)
              ? "Check aspect ratio, duration and resolution for " + chosen.filter(x => !x.cost).map(x => x.m.name).join(", ")
              : final.length > 4000
                ? "Shorten the combined prompt to 4,000 characters."
                : total > budget.remaining
                  ? "Estimate exceeds remaining budget."
                  : "");
  async function upload(f?: File) {
    if (!f) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
      f.size > 8388608
    )
      return warn("Choose a JPEG, PNG or WebP up to 8 MB.");
    frame(await read(f));
    warn("");
  }
  async function run(confirm = false) {
    wait(true);
    warn("");
    try {
      if (confirm && quote) {
        modal.current?.close();
        const id = await api("submit", { token: quote.token });
        await reload();
        view(id);
      } else {
        const q = await api("experiment", {
          name,
          prompt: final,
          image,
          runs: chosen.map((x) => x.d),
        });
        if (q.prices.some((v: number, i: number) => v !== chosen[i].cost))
          throw Error(
            "Pricing changed. Refresh the page to see the current rates.",
          );
        review(q);
        modal.current?.showModal();
      }
    } catch (e) {
      warn(String(e));
      await reload().catch(() => {});
    } finally {
      wait(false);
    }
  }
  if (items.length)
    return (
      <Results
        key={active}
        items={items}
        api={api}
        reload={reload}
        open={open}
        back={() => {
          view("");
          if (location.hash)
            window.history.replaceState(null, "", location.pathname);
        }}
      />
    );
  return (
    <section className="exp">
      <div className="line">
        <h1>Experiment</h1>
        <span className="blind">
          <EyeOff />
          Blind by default
        </span>
      </div>
      <fieldset disabled={busy} className="bench">
        <aside>
          <div className="line">
            <h2>Shared prompt</h2>
            <button
              className="link"
              onClick={() => {
                text(carpet);
                setName("The Carpet Department");
              }}
            >
              <Shuffle />
              The Carpet Department
            </button>
          </div>
          <StyleGuide history={history} value={prompt} update={text} />
          <input
            aria-label="Experiment name"
            placeholder="Experiment name (optional)"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="prompt">
            <textarea
              aria-label="Shared prompt"
              placeholder="Describe a scene for all models…"
              value={prompt}
              maxLength={4000}
              onChange={(e) => text(e.target.value)}
            />
            <small>{final.length} / 4000</small>
          </div>
          <StyleInput key={revision} value={style} onChange={apply} />
          {image ? (
            <div className="line">
              <img src={image} alt="Experiment first frame" />
              <button
                onClick={() => {
                  frame(undefined);
                  pick(
                    selection.filter((id) =>
                      models.some((m) => m.id === id && supports(m, false)),
                    ),
                  );
                }}
              >
                <X />
                Remove frame
              </button>
            </div>
          ) : (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                upload(e.dataTransfer.files[0]);
              }}
            >
              <Upload />
              Add starting image (optional)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
          )}
          <label>
            Aspect ratio
            <select value={ratio} onChange={(e) => aspect(e.target.value)}>
              {["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <small>
            Same prompt and frame for every model. Audio is set per clip.
          </small>
        </aside>
        <div className="choices">
          <div className="line">
            <h2>Models · {chosen.length} selected</h2>
            <button className="link" onClick={() => pick([])}>
              Clear selection
            </button>
          </div>
          <div className="line">
            <p>
              {chosen.length < 2
                ? "Choose models with supported pricing."
                : matched
                  ? "Duration and resolution match across selected models."
                  : "Different durations or resolutions may give away a model."}
            </p>
            {!matched && duration && resolution && (
              <button className="link" onClick={match}>
                Match all · {duration}s at {resolution}
              </button>
            )}
          </div>
          {models.length > 0 && unavailable.length > 0 && (
            <p role="status">
              {unavailable.join(", ")} unavailable for this input or pricing.{" "}
              <button className="link" onClick={() => pick(chosen.map(x => x.m.id))}>
                Remove unavailable models
              </button>
            </p>
          )}
          <div className="rows">
            {rows.map(({ m, d, cost, selected }) => {
              const info = describeModel(m, !!image);
              const update = (v: Partial<Draft>) =>
                change({ ...settings, [m.id]: { ...settings[m.id], ...v } });
              return (
                <div
                  key={m.id}
                  className={"choice " + (selected ? "chosen" : "")}
                >
                  <label>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        pick(
                          selected
                            ? selection.filter((x) => x !== m.id)
                            : [...selection, m.id],
                        )
                      }
                    />
                    <span>
                      {m.name.split(": ").pop()}
                      <small>
                        {info.provider} · {info.durationsLabel}
                        {info.hasAudio
                          ? d.generate_audio
                            ? " · Audio on"
                            : " · Audio off"
                          : " · Silent"}
                        {info.has43 ? " · 4:3" : ""}
                      </small>
                      {info.profile && (
                        <span className="choiceTag">{info.tagline}</span>
                      )}
                    </span>
                  </label>
                  <select
                    aria-label={m.id + " duration"}
                    value={d.duration}
                    onChange={(e) => update({ duration: +e.target.value })}
                  >
                    {lengths(m).map((v) => (
                      <option key={v} value={v}>
                        {v}s
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={m.id + " resolution"}
                    value={d.resolution}
                    onChange={(e) => update({ resolution: e.target.value })}
                  >
                    {sizes(m).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <strong>{cost ? money(cost) : "N/A"}</strong>
                  {selected && m.generate_audio && (
                    <label style={{ gridColumn: "1/-1" }}>
                      <input
                        type="checkbox"
                        checked={d.generate_audio}
                        aria-label={m.id + " audio"}
                        onChange={(e) =>
                          update({ generate_audio: e.target.checked })
                        }
                      />
                      Generate audio
                    </label>
                  )}
                </div>
              );
            })}
          </div>
          <div className="line summary">
            <div>
              <small>Estimated total · {chosen.length} clips</small>
              <h1>
                {chosen.some((x) => !x.cost) ? "Unavailable" : money(total)}
              </h1>
            </div>
            <button
              className="primary"
              disabled={busy || !!issue || !prompt.trim()}
              onClick={() => run()}
            >
              <FlaskConical />
              {busy ? "Working…" : "Review experiment"}
            </button>
          </div>
          {issue && <p>{issue}</p>}
          {error && <p role="alert">{error}</p>}
        </div>
      </fieldset>
      <h2>Experiment history</h2>
      {!groups.length && (
        <p>
          Your comparisons will appear here. Model names and prices stay hidden
          until you reveal them.
        </p>
      )}
      {groups.length > 0 && (
        <input
          className="memorySearch"
          type="search"
          aria-label="Search experiments"
          placeholder="Search reactions, names or prompts"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {groups.map((id) => {
        const group = history.filter((c) => c.experiment === id),
          x = group[0],
          unsent = group.filter((c) => c.status === "never sent").length,
          uncertain = group.filter((c) => c.status === "unknown").length;
        if (!group.some((c) => matches(c, query))) return null;
        return (
          <div className="historyEntry" key={id}>
            <button className="past" onClick={() => view(id)}>
              {x.revealed ? <Eye /> : <EyeOff />}
              <span>
                {x.experimentName}
                <small>
                  {new Date(x.at).toLocaleString()} ·{" "}
                  {group.filter((c) => c.video).length} of {group.length} ready
                  {unsent > 0 && ` · ${unsent} never sent`}
                  {uncertain > 0 && ` · ${uncertain} uncertain`}
                </small>
              </span>
              <ArrowRight />
            </button>
            <button
              disabled={busy}
              className="link"
              onClick={() => useSetup(group)}
            >
              <Repeat2 />
              Use setup
            </button>
          </div>
        );
      })}
      <dialog ref={modal}>
        <div className="line">
          <h2>Review experiment</h2>
          <button
            title="Close experiment review"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </div>
        {quote && (
          <>
            <p>{final}</p>
            {image && <img src={image} />}
            {chosen.map(({ d }, i) => (
              <div className="line reviewRow" key={d.model}>
                <span>
                  {d.model}
                  <small>
                    {d.duration}s · {d.resolution} · {ratio}
                  </small>
                </span>
                {money(quote.prices[i])}
              </div>
            ))}
            <h3>
              Total estimate {money(quote.estimate)} ·{" "}
              {money(quote.b.remaining)} available
            </h3>
            <p>
              {quote.b.demo
                ? "Local samples only. No credits spent."
                : "One paid request per selected model. OpenRouter receives the shared prompt and any image. Final costs may vary. Some jobs may fail independently."}
            </p>
            {quote.prices.some((x) => x > WARN_AT) && (
              <p>At least one clip exceeds {money(WARN_AT)}.</p>
            )}
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(true)}
            >
              <Check />
              {quote.b.demo
                ? "Run demo experiment"
                : "Confirm " +
                  chosen.length +
                  " paid runs · est. " +
                  money(quote.estimate)}
            </button>
          </>
        )}
      </dialog>
    </section>
  );
}
