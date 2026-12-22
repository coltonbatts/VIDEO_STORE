import { useEffect, useState, useRef } from "react";
import "./local.css";

type Engine = "wan" | "ltx";
const modelName = (e?: Engine) => (e === "wan" ? "Wan 2.2" : "LTX-2.5");
type Job = {
  engine?: Engine;
  steps?: number;
  wall?: number;
  peakGiB?: number;
  large?: boolean;
  lines?: string[];
  generation?: number;
  mode?: string;
  name: string;
  state: string;
  phase: number;
  done: number;
  total: number;
  remaining: number | null;
  elapsed: number;
  seconds: number;
};
type Take = {
  engine?: Engine;
  steps?: number;
  name: string;
  state: string;
  mode: string;
  seed: number;
  width: number;
  height: number;
  frames: number;
  wall?: number;
  mb?: number;
  peakGiB?: number;
  lines?: string[];
};
type Snapshot = {
  machine: {
    chip: string;
    ram: number;
    free: number;
    size: number;
    reason: string;
    wanReason?: string;
  };
  queue: Take[];
  busy: boolean;
  job: Job | null;
  saved: Job[];
};
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

export function useLocalCreate(
  enabled: boolean,
  api: (path: string, body?: object) => Promise<any>,
  prompt: string,
  imageMode: boolean,
  image?: string,
) {
  const [engine, setEngine] = useState<Engine>("ltx");
  const [steps, setSteps] = useState(40);
  const wan = engine === "wan";
  const [seconds, duration] = useState(3);
  const [frame, setFrame] = useState("wide");
  const canLarge = !wan && seconds <= 7;
  const large = canLarge && frame === "large";
  const wide = frame !== "square";
  const [timed, setTimed] = useState(false);
  const [script, setScript] = useState("");
  const lines =
    timed && !wan
      ? script
          .split("\n")
          .map((s) => s.replace(/^[\s\-–—•*]+/, "").trim())
          .filter(Boolean)
      : [];
  // Same limit as local.py. Each line needs four latent frames, about 1.3 s.
  const fps = seconds === 120 ? 18 : 24;
  const maxLines = Math.min(
    12,
    Math.floor((Math.round((seconds * fps) / 8) + 1) / 4),
  );
  const length = prompt.length + lines.join("").length;
  const linesError =
    !timed || wan
      ? ""
      : lines.length < 2
        ? "Add at least two timed lines."
        : lines.length > maxLines
          ? `Use up to ${maxLines} timed lines at this duration.`
          : "";
  const [seed, setSeed] = useState("");
  const [other, compare] = useState("");
  const left = useRef<HTMLVideoElement>(null),
    right = useRef<HTMLVideoElement>(null);
  async function playPair() {
    const pair = [left.current!, right.current!];
    pair.forEach((v) => {
      v.pause();
      v.currentTime = 0;
      v.muted = true;
    });
    try {
      await Promise.all(pair.map((v) => v.play()));
    } catch {
      notify("Playback blocked. Use the player controls.");
    }
  }
  const [status, set] = useState<Snapshot>();
  const [error, report] = useState("");
  const [pending, wait] = useState(false);
  const [selected, pick] = useState("");
  const [message, notify] = useState("");
  useEffect(() => {
    if (!enabled || pending) return;
    let disposed = false,
      timer: number;
    async function refresh() {
      try {
        const next = await api("local");
        if (!disposed) set(next);
      } catch {
        if (!disposed) set(undefined);
      }
      if (!disposed) timer = window.setTimeout(refresh, 5000);
    }
    refresh();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [enabled, pending]);
  async function start(action = "enqueue", name?: string) {
    wait(true);
    report("");
    try {
      set(
        await api(
          "local",
          name
            ? { action, name }
            : {
                wide,
                large,
                lines,
                engine,
                steps,
                seed: seed === "" ? undefined : Number(seed),
                prompt,
                seconds,
                image: imageMode ? image : undefined,
              },
        ),
      );
      if (action !== "cancel") {
        pick("");
        compare("");
      }
      notify("");
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  const job = status?.job;
  const reason =
    status?.machine?.reason || (wan ? status?.machine?.wanReason : "");
  const wanJob = job?.engine === "wan";
  const clip =
    status?.saved.find((j) => j.name === selected) ?? status?.saved[0];
  const url = clip ? "/api/local/" + clip.name : "";
  async function save() {
    notify("Saving…");
    try {
      const media = await fetch(url);
      if (!media.ok) throw Error("Video unavailable");
      const response = await fetch(
        "/api/archive/import?name=" + clip?.name + ".mp4",
        {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: await media.blob(),
        },
      );
      if (!response.ok) throw Error((await response.json()).error);
      notify("Saved to Store");
    } catch (e) {
      notify(String(e));
    }
  }
  const jobPanel = (
    <div className={"ltxPanel" + (job?.state === "Saved" ? " done" : "")}>
      <small>{modelName(job?.engine ?? engine)} / MLX Q8</small>
      <h2>
        {!status
          ? "Connecting to local renderer…"
          : job
            ? job.name + " · " + job.state
            : status.busy
              ? "Local renderer busy"
              : "Ready to render"}
      </h2>
      {job ? (
        <>
          <p>
            {clock(job.seconds)} clip · {clock(job.elapsed)} elapsed{" "}
            {job.state === "Rendering" &&
            job.remaining &&
            job.remaining > 0 &&
            [1, 2].includes(job.phase)
              ? " · ~" + clock(job.remaining) + " left in this pass"
              : ""}
          </p>
          {job.state !== "Saved" &&
            (wanJob
              ? ["Text encoder", "Load model", "Denoise", "Decode & export"]
              : ["Prepare", "First pass", "Refine", "Decode & export"]
            ).map((label, i) => {
              const current = i === job.phase,
                steps = current && (wanJob ? i === 2 : [1, 2].includes(i));
              return (
                <div key={label} className="ltxStage">
                  <span>{label}</span>
                  <progress
                    aria-label={label}
                    max={steps ? job.total : 1}
                    value={
                      i < job.phase
                        ? 1
                        : steps
                          ? job.done
                          : current && job.state === "Rendering"
                            ? undefined
                            : 0
                    }
                  />
                  <small>
                    {i < job.phase
                      ? "Done"
                      : steps
                        ? job.done + " / " + job.total
                        : current
                          ? job.state
                          : ""}
                  </small>
                </div>
              );
            })}
          {["Failed", "Stopped"].includes(job.state) && (
            <p>Check Dennis-LTX/{job.name}/render.log for details.</p>
          )}
        </>
      ) : (
        <p>
          {status
            ? "Describe a scene or add a first frame. You can leave this page while it renders."
            : "If this persists, check the local server and Dennis-LTX installation."}
        </p>
      )}
    </div>
  );
  return {
    controls: (
      <>
        <div className="localForm">
          <label>
            Model{" "}
            <select
              aria-label="Local model"
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value as Engine);
                if (e.target.value === "wan" && seconds > 5) duration(3);
                report("");
              }}
            >
              <option value="ltx">LTX-2.5 · Q8</option>
              <option value="wan">Wan 2.2 TI2V-5B · Q8</option>
            </select>
          </label>
          {wan && (
            <label>
              Steps{" "}
              <select
                aria-label="Wan steps"
                value={steps}
                onChange={(e) => setSteps(+e.target.value)}
              >
                <option value="40">40 · Standard</option>
                <option value="20">20 · Preview</option>
              </select>
            </label>
          )}
          <label>
            Duration{" "}
            <select
              aria-label="Local duration"
              value={seconds}
              onChange={(e) => duration(+e.target.value)}
            >
              {(wan ? [3, 4, 5] : [3, 4, 5, 7, 15, 30, 60, 120]).map((n) => (
                <option key={n} value={n}>
                  {clock(n)}
                </option>
              ))}
            </select>
          </label>
          {seconds <= 15 && (
            <label>
              Frame{" "}
              <select
                aria-label="Local frame"
                value={large ? "large" : wide ? "wide" : "square"}
                onChange={(e) => setFrame(e.target.value)}
              >
                {canLarge && (
                  <option value="large">Large widescreen · 16:9</option>
                )}
                <option value="wide">Landscape · 3:2</option>
                <option value="square">Square</option>
              </select>
            </label>
          )}
          <label>
            Seed{" "}
            <input
              type="number"
              min="0"
              max="2147483647"
              placeholder="Random"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
            />
          </label>
          {!wan && (
            <label className="timedToggle">
              <input
                type="checkbox"
                checked={timed}
                onChange={(e) => setTimed(e.target.checked)}
              />{" "}
              Timed lines
            </label>
          )}
          {!wan && timed && (
            <div className="timedLines">
              <textarea
                aria-label="Timed lines"
                aria-describedby="timed-help"
                rows={5}
                value={script}
                placeholder={
                  'Dana says flatly: "This tape is blank." Ray is silent.\nRay says gravely: "That\'s the director\'s cut." Dana is silent.'
                }
                onChange={(e) => setScript(e.target.value)}
              />
              <small id="timed-help">
                One per row, spaced evenly
                {lines.length > 1 && !linesError
                  ? `, about ${(seconds / lines.length).toFixed(1)} s each`
                  : ""}
                . Name who speaks. Keep the setting, people and props in the
                main prompt.
              </small>
            </div>
          )}
          <p>
            {large
              ? "1024 × 576"
              : seconds <= 15
                ? wide
                  ? "576 × 384"
                  : "576 × 576"
                : seconds === 30
                  ? "512 × 384"
                  : seconds === 60
                    ? "448 × 320"
                    : "384 × 256"}{" "}
            · {fps} fps · {wan ? "Silent video" : "Audio included"}
            {large && " · Slower, sharper faces"}
          </p>
        </div>
        <div className="bill">
          <button
            className="primary"
            disabled={
              !status ||
              pending ||
              !!reason ||
              !prompt.trim() ||
              length > 4000 ||
              !!linesError ||
              (imageMode && !image)
            }
            onClick={() => start()}
          >
            {pending
              ? "Submitting…"
              : status?.busy
                ? "Add to local queue · $0"
                : "Generate locally · $0"}
          </button>
          <small>
            {imageMode && !image
              ? "Choose a starting image."
              : length > 4000
                ? lines.length
                  ? "Shorten the prompt and timed lines to 4,000 characters."
                  : "Shorten the prompt to 4,000 characters."
                : linesError || "Runs on this Mac · No API credits"}
          </small>
          {error && <p role="alert">{error}</p>}
        </div>
      </>
    ),
    preview: (
      <section className="ltx">
        <div className="line">
          <h1>Local studio</h1>
          <a href="http://127.0.0.1:4318/" target="_blank" rel="noreferrer">
            LTX monitor ↗
          </a>
        </div>
        {reason && (
          <p className="notice" role="alert">
            {reason}
          </p>
        )}
        {wan && !imageMode && (
          <p className="notice" role="status">
            <strong>Experimental text mode.</strong> The matched 576 × 384 text
            trial showed severe visual artifacts. Use a starting image or select
            LTX for text.
          </p>
        )}
        {["Queued", "Rendering", "Failed", "Stopped"].includes(
          job?.state ?? "",
        ) || !clip
          ? jobPanel
          : null}
        {clip && (
          <>
            <div className="labPair">
              <video ref={left} controls src={url} preload="metadata" />
              {other && (
                <video
                  ref={right}
                  controls
                  src={"/api/local/" + other}
                  preload="metadata"
                />
              )}
            </div>
            <div className="takePick">
              <select
                aria-label="Local takes"
                value={clip.name}
                onChange={(e) => {
                  pick(e.target.value);
                  compare("");
                  notify("");
                }}
              >
                {status?.saved.map((j) => (
                  <option key={j.name} value={j.name}>
                    {modelName(j.engine)} · {j.mode} {j.name}
                  </option>
                ))}
              </select>
              {status && status.saved.length > 1 && (
                <select
                  aria-label="Compare with"
                  value={other}
                  onChange={(e) => {
                    pick(clip.name);
                    compare(e.target.value);
                  }}
                >
                  <option value="">Compare with another take…</option>
                  {status.saved
                    .filter((j) => j.name !== clip.name)
                    .map((j) => (
                      <option key={j.name} value={j.name}>
                        {modelName(j.engine)} · {j.mode} {j.name}
                      </option>
                    ))}
                </select>
              )}
            </div>
            <div className="labReadout">
              {[clip, status?.saved.find((j) => j.name === other)].map(
                (j) =>
                  j && (
                    <div key={j.name}>
                      <strong>{modelName(j.engine)}</strong>
                      <small>
                        {j.generation ?? j.wall ?? j.elapsed} s{" "}
                        {j.generation
                          ? "generation"
                          : j.wall
                            ? "wall"
                            : "elapsed"}
                        {j.peakGiB ? " · " + j.peakGiB + " GiB peak" : ""}
                      </small>
                    </div>
                  ),
              )}
            </div>
            {clip.engine &&
              clip.seconds <= 5 &&
              !clip.large &&
              !clip.lines?.length && (
                <button
                  className="matchTake"
                  disabled={
                    pending ||
                    !!status?.machine?.reason ||
                    (clip.engine === "ltx" && !!status?.machine?.wanReason)
                  }
                  onClick={() => start("counterpart", clip.name)}
                >
                  Queue same inputs on{" "}
                  {clip.engine === "wan" ? "LTX-2.5" : "Wan 2.2 · 40 steps"} ·
                  $0
                </button>
              )}
            {other && (
              <button className="quiet" onClick={playPair}>
                Restart both · muted
              </button>
            )}
            <div className="line">
              <a className="quiet" download={clip.name + ".mp4"} href={url}>
                Download MP4
              </a>
              <button
                className="primary"
                disabled={message === "Saving…"}
                onClick={save}
              >
                Save to Store
              </button>
            </div>
            <p role="status">{message}</p>
          </>
        )}
        {clip &&
        job &&
        !["Queued", "Rendering", "Failed", "Stopped"].includes(job.state)
          ? jobPanel
          : null}
        {!!status?.queue?.length && (
          <section className="labQueue">
            <strong>Queue & recent benchmarks</strong>
            {status.queue.map((t) => {
              const active = ["Queued", "Rendering"].includes(t.state);
              return (
                <div key={t.name}>
                  <span>
                    {modelName(t.engine)} ·{" "}
                    {t.engine === "wan" ? t.steps + " steps · " : ""}
                    {t.mode} · {t.name.slice(-6)} · {t.state}
                    <small>
                      {t.width} × {t.height} · {t.frames} frames · seed {t.seed}
                      {t.lines?.length
                        ? " · " + t.lines.length + " timed lines"
                        : ""}
                      {t.peakGiB ? " · " + t.peakGiB + " GiB process peak" : ""}
                      {t.wall
                        ? " · " + t.wall + " s wall · " + t.mb + " MB"
                        : ""}
                    </small>
                    {["Interrupted", "Failed"].includes(t.state) && (
                      <small>
                        Inspect render.log or error.txt in Dennis-LTX/{t.name}{" "}
                        before retrying.
                      </small>
                    )}
                  </span>
                  <button
                    disabled={pending}
                    onClick={() => start(active ? "cancel" : "retry", t.name)}
                  >
                    {active
                      ? "Cancel"
                      : t.state === "Saved"
                        ? "Repeat"
                        : "Retry"}
                  </button>
                </div>
              );
            })}
          </section>
        )}
        {status?.machine && (
          <details className="labFacts">
            <summary>
              {status.machine.chip} · {status.machine.ram} GiB unified ·{" "}
              {status.machine.free} GiB disk free
            </summary>
            <p>
              {wan ? 18.2 : status.machine.size} GiB Q8 package.{" "}
              {wan
                ? "On this M1 Max, 3 s landscape image trials took 17–18 min at 40 steps and peaked near 50 GiB. Longer or square shots may cause heavy swapping."
                : "Start with one 3 s landscape shot. Use a first frame for continuity. Longer clips increase memory demand."}
            </p>
            <small>Experimental · Offline only · One render at a time</small>
          </details>
        )}
      </section>
    ),
  };
}
