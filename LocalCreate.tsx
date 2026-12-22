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
  hasStart?: boolean;
  hasEnd?: boolean;
  hasAudio?: boolean;
  audioStart?: number;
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
  hasEnd?: boolean;
  hasAudio?: boolean;
  audioStart?: number;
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

const readDataUrl = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(f);
  });

function encodeWav(buffer: AudioBuffer) {
  const ch = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const out = new ArrayBuffer(44 + ch.length * 2);
  const view = new DataView(out);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + ch.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, ch.length * 2, true);
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}

export function useLocalCreate(
  enabled: boolean,
  api: (path: string, body?: object) => Promise<any>,
  prompt: string,
  imageMode: boolean,
  image?: string,
  setStartFrame?: (dataUrl?: string) => void,
) {
  const [engine, setEngine] = useState<Engine>("ltx");
  const [steps, setSteps] = useState(40);
  const wan = engine === "wan";
  const [seconds, duration] = useState(3);
  const [frame, setFrame] = useState("wide");
  const canLarge = !wan && seconds <= 7;
  const large = canLarge && frame === "large";
  const wide = frame !== "square";
  const [endImage, setEndImage] = useState<string>();
  const [soundMode, setSoundMode] = useState(false);
  const [audioData, setAudioData] = useState<string>();
  const [audioLabel, setAudioLabel] = useState("");
  const [audioStart, setAudioStart] = useState("0");
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunks = useRef<Blob[]>([]);
  const recTimer = useRef<number | undefined>(undefined);
  const [timed, setTimed] = useState(false);
  const [script, setScript] = useState("");
  const activeSound = !wan && soundMode;
  const lines =
    timed && !wan && !activeSound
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
    !timed || wan || activeSound
      ? ""
      : lines.length < 2
        ? "Add at least two timed lines."
        : lines.length > maxLines
          ? `Use up to ${maxLines} timed lines at this duration.`
          : "";
  const soundError =
    activeSound && !audioData
      ? "Choose or record an audio track."
      : activeSound &&
          (Number.isNaN(Number(audioStart)) ||
            Number(audioStart) < 0 ||
            Number(audioStart) > 3600)
        ? "Audio start must be 0 to 3,600 s."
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
  async function uploadEnd(f?: File) {
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 8388608
    )
      return report("Choose a JPEG, PNG or WebP up to 8 MB.");
    setEndImage(await readDataUrl(f));
    report("");
  }
  async function uploadAudio(f?: File) {
    if (!f) return;
    if (!f.type.startsWith("audio/") || f.size > 12582912)
      return report("Choose an audio file (WAV, MP3, M4A, OGG, FLAC) under 12 MB.");
    setAudioData(await readDataUrl(f));
    setAudioLabel(f.name);
    setSoundMode(true);
    setTimed(false);
    report("");
  }
  async function toggleRecord() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      window.clearInterval(recTimer.current);
      return;
    }
    report("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recChunks.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recChunks.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        try {
          const blob = new Blob(recChunks.current, { type: recorder.mimeType || "audio/webm" });
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
          await ctx.close();
          const wav = encodeWav(decoded);
          setAudioData(await readDataUrl(wav));
          setAudioLabel(`Mic recording (${decoded.duration.toFixed(1)} s)`);
          setAudioStart("0");
          setSoundMode(true);
          setTimed(false);
        } catch {
          report("Could not encode mic recording. Try uploading a WAV or MP3.");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecSeconds(0);
      setRecording(true);
      recTimer.current = window.setInterval(() => setRecSeconds((n) => n + 1), 1000);
    } catch {
      report("Microphone access denied or unavailable.");
    }
  }
  async function captureFrame(target: "start" | "end", seekEnd = false) {
    const v = left.current;
    if (!v || !v.videoWidth || !v.videoHeight) {
      notify("Wait for the video to load first.");
      return;
    }
    if (seekEnd && Number.isFinite(v.duration) && v.duration > 0.1) {
      await new Promise<void>((resolve) => {
        const done = () => {
          v.removeEventListener("seeked", done);
          resolve();
        };
        v.addEventListener("seeked", done, { once: true });
        v.currentTime = Math.max(0, v.duration - 0.05);
      });
    }
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    if (target === "start") {
      setStartFrame?.(dataUrl);
      notify(seekEnd ? "Last frame loaded as starting frame" : "Current frame loaded as starting frame");
    } else {
      setEndImage(dataUrl);
      notify("Current frame loaded as ending frame");
    }
  }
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
                endImage: !wan ? endImage : undefined,
                audio: activeSound ? audioData : undefined,
                audioStart: activeSound ? Number(audioStart || 0) : 0,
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
            <div className="directorBox">
              <div className="directorHead">
                <strong>Ending frame {imageMode && image && endImage ? "· Bridge" : ""}</strong>
                <div className="directorActions">
                  {imageMode && image && endImage && setStartFrame && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevStart = image;
                        setStartFrame(endImage);
                        setEndImage(prevStart);
                      }}
                    >
                      Swap A ↔ B
                    </button>
                  )}
                  {endImage && (
                    <button type="button" onClick={() => setEndImage(undefined)}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <label
                className="endDrop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  uploadEnd(e.dataTransfer.files[0]);
                }}
              >
                {endImage ? (
                  <>
                    <img src={endImage} alt="" />
                    <span>Replace ending frame</span>
                  </>
                ) : (
                  <span>Drop or choose an ending frame to bridge two shots</span>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => uploadEnd(e.target.files?.[0])}
                />
              </label>
            </div>
          )}
          {!wan && (
            <label className="timedToggle">
              <input
                type="checkbox"
                checked={soundMode}
                onChange={(e) => {
                  setSoundMode(e.target.checked);
                  if (e.target.checked) setTimed(false);
                }}
              />{" "}
              Drive with sound (a2v)
            </label>
          )}
          {activeSound && (
            <div className="directorBox">
              <div className="directorHead">
                <strong>{audioLabel || "Audio track"}</strong>
                {audioData && (
                  <div className="directorActions">
                    <button
                      type="button"
                      onClick={() => {
                        setAudioData(undefined);
                        setAudioLabel("");
                      }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
              <div className="directorActions">
                <label>
                  Choose audio
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => uploadAudio(e.target.files?.[0])}
                  />
                </label>
                <button
                  type="button"
                  className={recording ? "recording" : ""}
                  onClick={toggleRecord}
                >
                  {recording && <span className="recDot" />}
                  {recording ? `Stop · ${clock(recSeconds)}` : "Record mic"}
                </button>
              </div>
              {audioData && (
                <div className="audioPreview">
                  <audio controls src={audioData} />
                  <label className="audioOffset">
                    Start (s)
                    <input
                      type="number"
                      min="0"
                      max="3600"
                      step="0.1"
                      value={audioStart}
                      onChange={(e) => setAudioStart(e.target.value)}
                    />
                  </label>
                </div>
              )}
              <small>
                Freezes your audio in both passes so knocks, speech or beats drive the motion.
              </small>
            </div>
          )}
          {!wan && !activeSound && (
            <label className="timedToggle">
              <input
                type="checkbox"
                checked={timed}
                onChange={(e) => setTimed(e.target.checked)}
              />{" "}
              Timed lines
            </label>
          )}
          {!wan && !activeSound && timed && (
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
            · {fps} fps ·{" "}
            {wan
              ? "Silent video"
              : activeSound
                ? "Driven by your audio"
                : "Audio included"}
            {!wan && endImage && (imageMode && image ? " · Start → End bridge" : " · Ending anchor")}
            {large && " · Slower, sharper faces"}
          </p>
        </div>
        <div className="bill">
          <button
            className="primary"
            disabled={
              !status ||
              pending ||
              recording ||
              !!reason ||
              !prompt.trim() ||
              length > 4000 ||
              !!linesError ||
              !!soundError ||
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
                : soundError || linesError || "Runs on this Mac · No API credits"}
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
              !clip.lines?.length &&
              !clip.hasEnd &&
              !clip.hasAudio && (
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
            {setStartFrame && (
              <div className="frameTools">
                <button type="button" onClick={() => captureFrame("start", true)}>
                  Chain last frame → Start
                </button>
                <button type="button" onClick={() => captureFrame("end", false)}>
                  Use current frame → End
                </button>
              </div>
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
                      {t.hasEnd ? " · end anchor" : ""}
                      {t.hasAudio
                        ? " · audio-driven" + (t.audioStart ? ` @ ${t.audioStart}s` : "")
                        : ""}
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
