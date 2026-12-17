import React, { useEffect, useRef, useState } from "react";
import type { Treatment } from "./titles";
import { Clapperboard, Play, Save } from "lucide-react";
export function TitleEditor({
  id,
  src,
  duration,
  initial,
  saved,
}: {
  id: string;
  src: string;
  duration: number;
  initial?: Treatment;
  saved: (id: string) => Promise<void>;
}) {
  const [settings, set] = useState<Treatment>(),
    [token, preview] = useState(""),
    [stage, status] = useState(""),
    [error, report] = useState("");
  const controller = useRef<AbortController | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function change(patch: Partial<Treatment>) {
    if (!settings) return;
    preview("");
    report("");
    set({ ...settings, ...patch });
  }
  async function render(save: boolean) {
    status(save ? "Saving render…" : "Rendering with VCR and FFmpeg…");
    report("");
    const request = new AbortController();
    controller.current = request;
    try {
      const r = await fetch(
        "/api/archive/titles/" + (save ? "save" : "preview"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(save ? { token } : { id, settings }),
          signal: request.signal,
        },
      );
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      if (save) await saved(result.id);
      else preview(result.token);
    } catch (e) {
      if (!request.signal.aborted)
        report(e instanceof Error ? e.message : String(e));
      if (save) preview("");
    } finally {
      status("");
      controller.current = null;
    }
  }
  return (
    <>
      <video
        ref={player}
        controls
        autoPlay
        playsInline
        src={token ? "/api/archive/titles/preview/" + token : src}
        onError={() =>
          report("Video unavailable. Check the source or render again.")
        }
      />
      {!settings ? (
        <button
          className="ink"
          onClick={() => {
            const seconds = player.current?.duration;
            player.current?.pause();
            set(
              initial ?? {
                text: "",
                style: "Line",
                position: "Center",
                start: 0,
                end: Math.min(
                  3,
                  Math.floor(
                    (seconds && isFinite(seconds) ? seconds : duration) * 100,
                  ) / 100,
                ),
              },
            );
          }}
        >
          <Clapperboard />
          {initial ? "Edit titles" : "Add titles"}
        </button>
      ) : (
        <section className="titleEdit">
          <div className="viewerBar">
            <strong>
              {token
                ? "Rendered preview"
                : initial
                  ? "New version from original footage"
                  : "Opening title"}
            </strong>
            <button
              disabled={!!stage}
              onClick={() => {
                set(undefined);
                preview("");
                report("");
              }}
            >
              Close editor
            </button>
          </div>
          <fieldset disabled={!!stage}>
            <label>
              Title
              <input
                autoFocus
                maxLength={60}
                value={settings.text}
                placeholder="Enter a title"
                onChange={(e) => change({ text: e.target.value })}
              />
            </label>
            <label>
              Typeface
              <select
                value={settings.style}
                onChange={(e) =>
                  change({ style: e.target.value as Treatment["style"] })
                }
              >
                <option value="Line">Geist Pixel Line</option>
                <option value="Square">Geist Pixel Square</option>
              </select>
            </label>
            <label>
              Placement
              <select
                value={settings.position}
                onChange={(e) =>
                  change({ position: e.target.value as Treatment["position"] })
                }
              >
                <option>Center</option>
                <option>Lower third</option>
              </select>
            </label>
            {(["start", "end"] as const).map((k) => (
              <label key={k}>
                {k === "start" ? "In (s)" : "Out (s)"}
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={isNaN(settings[k]) ? "" : settings[k]}
                  onChange={(e) => change({ [k]: e.target.valueAsNumber })}
                />
              </label>
            ))}
          </fieldset>
          <div className="refActions">
            {stage ? (
              <>
                <span role="status">{stage}</span>
                {!token && (
                  <button onClick={() => controller.current?.abort()}>
                    Cancel
                  </button>
                )}
              </>
            ) : token ? (
              <button className="ink" onClick={() => render(true)}>
                <Save />
                Save to Store
              </button>
            ) : (
              <button
                className="ink"
                disabled={!settings.text.trim()}
                onClick={() => render(false)}
              >
                <Play />
                Render preview
              </button>
            )}
            <small>
              {token
                ? "Preview expires in 30 minutes. Saving creates a new video."
                : "Fade in and out · Preview uses the original clip."}
            </small>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
