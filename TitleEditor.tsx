import React, { useState, useRef, useEffect } from "react";
import {
  Clapperboard,
  Play,
  Pause,
  Save,
  Scan,
  X,
  Volume2,
  VolumeX,
} from "lucide-react";
import { presets, faces, type Typography } from "./typography";
import type { Treatment } from "./titles";
import "./studio.css";
type Props = {
  id: string;
  src: string;
  original: string;
  duration: number;
  initial?: Treatment;
  saved: (id: string) => Promise<void>;
};
type Design = Treatment & { typography: Typography };

export function TitleEditor(props: Props) {
  const player = useRef<HTMLVideoElement>(null);
  const [length, open] = useState(0);
  return (
    <>
      <video ref={player} src={props.src} controls autoPlay playsInline />
      <button
        className="ink"
        onClick={() => {
          const v = player.current!;
          v.pause();
          open(Number.isFinite(v.duration) ? v.duration : props.duration);
        }}
      >
        <Clapperboard />
        {props.initial ? "Edit titles" : "Add titles"}
      </button>
      {length > 0 && (
        <Studio {...props} duration={length} close={() => open(0)} />
      )}
    </>
  );
}
function fit(p: Typography, duration: number) {
  const scale = Math.min(1, duration / (p.fadeIn + p.fadeOut || 1));
  return {
    ...p,
    fadeIn: Math.floor(scale * p.fadeIn * 100 + 0.0001) / 100,
    fadeOut: Math.floor(scale * p.fadeOut * 100 + 0.0001) / 100,
  };
}
function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
function Studio({
  id,
  original,
  initial,
  duration,
  close,
  saved,
}: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    abort = useRef<AbortController | null>(null);
  const [s, set] = useState<Design>(() => {
    const base = initial ?? {
      text: "",
      style: "Line" as const,
      position: "Center" as const,
      start: 0,
      end: Math.min(3, Math.floor(duration * 100) / 100),
    };
    const lower = base.position === "Lower third";
    const p = initial
      ? {
          ...presets.Feature,
          face: base.style,
          size: lower ? 6.8 : 10.5,
          y: lower ? 81 : 50,
          tracking: 0,
          fadeIn: 0.4,
          fadeOut: 0.4,
        }
      : presets.Feature;
    return {
      ...base,
      typography: initial?.typography ?? fit(p, base.end - base.start),
    };
  });
  const p = s.typography;
  const [time, tick] = useState(0),
    [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [guides, guide] = useState(true),
    [dimensions, measure] = useState([0, 0]),
    [token, preview] = useState(""),
    [stage, status] = useState(""),
    [error, report] = useState(""),
    [ready, mark] = useState(false),
    [scale, resize] = useState(1),
    [dirty, touch] = useState(false);
  const [w, h] = dimensions;
  const invalid = !(
    [p.fadeIn, p.fadeOut].every((n) => n >= 0 && n <= 5) &&
    s.start >= 0 &&
    s.end <= duration + 0.05 &&
    s.end - s.start >= 0.39 &&
    p.fadeIn + p.fadeOut <= s.end - s.start + 0.00001
  );
  useEffect(() => {
    dialog.current!.showModal();
    return () => abort.current?.abort();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const protect = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  function leave() {
    if (stage) return;
    if (!dirty || window.confirm("Discard this unsaved title version?"))
      close();
  }
  function seek(t: number) {
    if (player.current && Number.isFinite(t)) {
      t = Math.max(0, Math.min(duration, t));
      player.current.currentTime = t;
      tick(t);
    }
  }
  function change(patch: Partial<Design>) {
    touch(true);
    preview("");
    report("");
    mark(false);
    const next = { ...s, ...patch };
    set(next);
    if (token) play(false);
    if (!playing && Number.isFinite(next.start + next.end))
      seek((next.start + next.end) / 2);
  }
  const style = (patch: Partial<Typography>) =>
    change({ typography: { ...p, ...patch } });
  useEffect(() => {
    if (!w || !h || token) return;
    let stale = false;
    async function draw() {
      const c = canvas.current!;
      if (w * h > 2073600) throw Error("Choose a video up to 2.07 megapixels.");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      const font = (size: number) =>
        (p.face === "Italic" ? "italic " : "") +
        (p.face === "Bold" ? 800 : 400) +
        " " +
        size +
        "px " +
        faces[p.face];
      const text = s.text || "Title";
      const size = (h * p.size) / 100;
      await document.fonts.load(font(size), text);
      if (stale) return;
      function setup(px: number) {
        ctx.font = font(px);
        if (!("letterSpacing" in ctx) && p.tracking)
          throw Error("Use Chrome for letter spacing.");
        ctx.letterSpacing = (px * p.tracking) / 100 + "px";
        return ctx.measureText(text);
      }
      const ratio = Math.min(1, (w * 0.79) / Math.max(1, setup(size).width));
      resize(ratio);
      const m = setup(size * ratio);
      ctx.fillStyle = p.color;
      const left =
        p.align === "left"
          ? w * 0.105
          : p.align === "right"
            ? w * 0.895 - m.width
            : (w - m.width) / 2;
      const baseline =
        (h * p.y) / 100 +
        (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      if (p.shadow) {
        ctx.shadowColor = "#000b";
        ctx.shadowBlur = size * ratio * 0.07;
        ctx.shadowOffsetY = Math.max(1, size * ratio * 0.045);
      }
      ctx.fillText(text, left, baseline);
      mark(true);
    }
    draw().catch((e) => {
      if (!stale) report(String(e));
    });
    return () => {
      stale = true;
    };
  }, [s, w, h, token]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function update() {
      tick(player.current?.currentTime ?? 0);
      frame = requestAnimationFrame(update);
    }
    update();
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  async function render() {
    const controller = new AbortController();
    abort.current = controller;
    status(token ? "Saving…" : "Rendering with VCR…");
    report("");
    try {
      const r = await fetch(
        "/api/archive/titles/" + (token ? "save" : "preview"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            token
              ? { token }
              : { id, settings: s, plate: canvas.current!.toDataURL() },
          ),
          signal: controller.signal,
        },
      );
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      if (token) await saved(result.id);
      else preview(result.token);
    } catch (e) {
      if (!controller.signal.aborted)
        report(e instanceof Error ? e.message : String(e));
      if (token) preview("");
    } finally {
      status("");
      abort.current = null;
    }
  }
  const alpha =
    time < s.start || time >= s.end
      ? 0
      : (p.fadeIn ? smooth((time - s.start) / p.fadeIn) : 1) *
        (p.fadeOut ? smooth((s.end - time) / p.fadeOut) : 1);
  function toggle() {
    const v = player.current!;
    if (v.paused) void v.play();
    else v.pause();
  }
  const number = (
    key: "start" | "end" | "fadeIn" | "fadeOut",
    label: string,
  ) => {
    const value = key === "start" || key === "end" ? s[key] : p[key];
    return (
      <label>
        {label}
        <input
          type="number"
          step=".05"
          min="0"
          max={key.startsWith("fade") ? 5 : duration}
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (key === "start" || key === "end") change({ [key]: n });
            else style({ [key]: n });
          }}
        />
      </label>
    );
  };
  return (
    <dialog
      ref={dialog}
      className="studio"
      aria-label="Titles Studio"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onKeyDown={(e) => {
        if (
          e.code === "Space" &&
          !(e.target as Element).matches("input,button,select")
        ) {
          e.preventDefault();
          toggle();
        }
      }}
    >
      <div className="studioTop">
        <Clapperboard />
        <strong>Titles Studio</strong>
        <small>{token ? "VCR render" : "Live layout"}</small>
        <div style={{ flex: 1 }} />
        {stage ? (
          <>
            <span role="status">{stage}</span>
            {!token && (
              <button onClick={() => abort.current?.abort()}>Cancel</button>
            )}
          </>
        ) : (
          <button
            className="publish"
            disabled={!token && (!ready || !s.text.trim() || invalid)}
            onClick={render}
          >
            {token ? (
              <>
                <Save />
                Save to Store
              </>
            ) : (
              <>
                <Play />
                Render preview
              </>
            )}
          </button>
        )}
        <button aria-label="Close studio" disabled={!!stage} onClick={leave}>
          <X />
        </button>
      </div>
      <div className="studioBody">
        <div className="monitor">
          <div className="scope">
            <small>
              {w} × {h}
            </small>
            <button aria-pressed={guides} onClick={() => guide(!guides)}>
              <Scan />
              Safe areas
            </button>
          </div>
          <div className="screen">
            <div
              className="film"
              style={{
                aspectRatio: w && h ? w + "/" + h : "16/9",
                width: "min(100%, " + (w && h ? (w / h) * 100 : 177) + "cqh)",
              }}
            >
              <video
                ref={player}
                playsInline
                muted={muted}
                src={token ? "/api/archive/titles/preview/" + token : original}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  measure([v.videoWidth, v.videoHeight]);
                  if (token) {
                    seek(Math.max(0, s.start - 0.3));
                    void v.play().catch(() => {});
                  } else seek((s.start + s.end) / 2);
                }}
                onPlay={() => play(true)}
                onPause={() => play(false)}
                onEnded={() => {
                  play(false);
                  tick(duration);
                }}
                onError={() =>
                  report(
                    "Playback unavailable. Check the original or render again.",
                  )
                }
                onClick={toggle}
              />
              <canvas ref={canvas} style={{ opacity: token ? 0 : alpha }} />
              {guides && <div className="guide" />}
            </div>
          </div>
          <div className="transport">
            <button aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <output>
              {time.toFixed(2)} / {duration.toFixed(2)} s
            </output>
            <button
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => mute(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
          <div className="timeline">
            {!invalid && (
              <div
                style={{
                  left: (s.start / duration) * 100 + "%",
                  width: ((s.end - s.start) / duration) * 100 + "%",
                  background: `linear-gradient(90deg,#77777f,#e4e4e8 ${(100 * p.fadeIn) / (s.end - s.start)}%,#e4e4e8 ${100 - (100 * p.fadeOut) / (s.end - s.start)}%,#77777f)`,
                }}
              >
                {s.text || "Title"}
              </div>
            )}
            <input
              aria-label="Scrub footage"
              type="range"
              min="0"
              max={duration}
              step=".001"
              value={time}
              onChange={(e) => seek(+e.target.value)}
            />
          </div>
          <small>
            {error ||
              (invalid
                ? "Keep the title inside the clip, at least 0.4 s long, with room for both fades."
                : token
                  ? "Full-resolution preview · Save within 30 minutes"
                  : guides
                    ? "5% action safe · 10% title safe · Guides are preview only"
                    : "Live timing is approximate · Render to review")}
          </small>
        </div>
        <fieldset disabled={!!stage} className="inspector">
          <label>
            Title
            <input
              autoFocus
              type="text"
              value={s.text}
              maxLength={60}
              placeholder="Enter your title"
              onChange={(e) => change({ text: e.target.value })}
            />
          </label>
          <h3>Presets</h3>
          <div className="looks">
            {Object.entries(presets).map(([name, preset]) => (
              <button
                key={name}
                style={{
                  fontFamily: faces[preset.face],
                  color: preset.color,
                  fontStyle: preset.face === "Italic" ? "italic" : "normal",
                  fontWeight: preset.face === "Bold" ? 800 : 400,
                }}
                onClick={() =>
                  style(fit(preset, Math.max(0, s.end - s.start) || duration))
                }
              >
                {name}
              </button>
            ))}
          </div>
          <h3>Typography</h3>
          <div className="pair">
            <select
              aria-label="Typeface"
              value={p.face}
              onChange={(e) =>
                style({ face: e.target.value as Typography["face"] })
              }
            >
              {Object.keys(faces).map((k) => (
                <option key={k} value={k}>
                  {
                    {
                      Book: "Georgia",
                      Italic: "Georgia Italic",
                      Modern: "Inter",
                      Bold: "Inter ExtraBold",
                      Mono: "Menlo",
                      Line: "Geist Pixel Line",
                      Square: "Geist Pixel Square",
                    }[k]
                  }
                </option>
              ))}
            </select>
            <label className="color">
              <input
                aria-label="Text color"
                type="color"
                value={p.color}
                onChange={(e) => style({ color: e.target.value })}
              />
              {p.color}
            </label>
          </div>
          {(["size", "tracking", "y"] as const).map((k, i) => (
            <label key={k} className="adjust">
              {["Size", "Tracking", "Vertical"][i]}
              <input
                type="range"
                min={[2, -5, 5][i]}
                max={[20, 40, 95][i]}
                step={k === "size" ? 0.1 : 1}
                value={p[k]}
                onChange={(e) => style({ [k]: +e.target.value })}
              />
              <output>{p[k]}%</output>
            </label>
          ))}
          {scale < 0.999 && (
            <small>Fitted to {Math.round(scale * 100)}% of selected size</small>
          )}
          <div className="pair">
            <select
              aria-label="Alignment"
              value={p.align}
              onChange={(e) =>
                style({ align: e.target.value as Typography["align"] })
              }
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
            <label className="color">
              <input
                type="checkbox"
                checked={p.shadow}
                onChange={(e) => style({ shadow: e.target.checked })}
              />
              Shadow
            </label>
          </div>
          <h3>Timing · seconds</h3>
          <div className="timings">
            {number("start", "In")}
            {number("end", "Out")}
            {number("fadeIn", "Fade in")}
            {number("fadeOut", "Fade out")}
          </div>
        </fieldset>
      </div>
    </dialog>
  );
}
