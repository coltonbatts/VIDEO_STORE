import { objects, assets } from "./objects";
import { ObjectPreview } from "./ObjectPreview";
import { useState, useEffect, useRef } from "react";
import {
  Play,
  Pause,
  ArrowLeftRight,
  Tv,
  Frame,
  Waves,
  Building2,
  Layers,
  Orbit,
  Film,
  Download,
  X,
  Clapperboard,
} from "lucide-react";
import type { Film as Clip } from "./footage";
import type { Mix, Progress } from "./mixing";
import { FootageLibrary } from "./FootageLibrary";
import "./mixing.css";

const symbols = {
  Receiver: Tv,
  Portal: Frame,
  Mercury: Waves,
  Feedback: Layers,
  Atrium: Building2,
  Coil: Orbit,
};

const defaults: Mix = {
  plate: "",
  screen: "",
  asset: "Receiver",
  motion: "Float",
  x: 56,
  y: 36,
  size: 110,
  tilt: 0,
  effect: 50,
  sound: "Background",
  seconds: 3,
};
const slots = ["plate", "screen"] as const;
const key = "video-store.mix.1";
const media = (id: string) => "/api/footage/" + id;
function draft(): Mix {
  let m = { ...defaults };
  try {
    Object.assign(m, JSON.parse(localStorage.getItem(key) || "{}"));
  } catch {}
  const [, slot, id] = location.hash.split("/");
  if ((slot === "plate" || slot === "screen") && id) m[slot] = id;
  return m;
}
async function request(path: string, data?: unknown) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const body = await r.json();
  if (!r.ok) throw Error(body.message || "Local studio unavailable");
  return body;
}
export function MixingRoom() {
  const [m, set] = useState(draft),
    [films, library] = useState<Clip[]>([]),
    [job, status] = useState<Progress>(),
    [error, warn] = useState(""),
    [slot, choose] = useState<"screen" | "plate">(),
    [playing, play] = useState(false),
    [result, review] = useState(""),
    [sending, send] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    bg = useRef<HTMLVideoElement>(null),
    screen = useRef<HTMLVideoElement>(null),
    started = useRef(false);
  function edit(change: Partial<Mix>) {
    set((old) => ({ ...old, ...change }));
    review("");
    status((previous) =>
      previous && !previous.busy ? { ...previous, message: "" } : previous,
    );
    warn("");
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(m));
    } catch {}
  }, [m]);
  async function scan(output?: string) {
    const list: Clip[] = (await request("footage")).films;
    library(list);
    const match = (suffix: string) =>
      list.find((f) => f.copies.some((c) => c.path.endsWith(suffix)))?.id || "";
    set((old) => ({
      ...old,
      plate: old.plate || match("/2-parking-lot-hole.mp4"),
      screen: old.screen || match("/1-cabinet-tips.mp4"),
    }));
    if (output) {
      const id = match(output);
      if (id) {
        play(false);
        review(id);
      } else warn("Mix saved. Rescan Library to play it.");
    }
  }
  useEffect(() => {
    window.history.replaceState(null, "", "#mixing");
    scan().catch(() => warn("Could not scan the Library."));
    let gone = false,
      timer: number;
    async function poll() {
      try {
        const p: Progress = await request("mixing");
        if (gone) return;
        if (p.busy || started.current) status(p);
        else status((previous) => previous ?? { ...p, message: "" });
        if (p.busy) started.current = true;
        else if (started.current) {
          started.current = false;
          if (p.result) await scan(p.result);
        }
      } catch {
        warn("Cannot reach the local renderer. Check the Video Store server.");
      }
      if (!gone) timer = window.setTimeout(poll, 1100);
    }
    void poll();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    for (const v of [bg.current, screen.current]) {
      if (!v) continue;
      if (playing)
        v.play().catch((e) => {
          if (e.name !== "AbortError") {
            play(false);
            warn("Preview unavailable for this format. Try a local render.");
          }
        });
      else v.pause();
    }
  }, [playing, m.plate, m.screen, result]);
  async function render() {
    send(true);
    warn("");
    play(false);
    review("");
    try {
      const p = await request("mixing", m);
      status(p);
      started.current = true;
    } catch (e) {
      warn(String(e));
    } finally {
      send(false);
    }
  }
  const clip = (id: string) => films.find((f) => f.id === id);
  const asset = objects[m.asset];
  const control = asset && "control" in asset ? asset.control : undefined;
  const recursive = m.asset === "Feedback";
  const depth = 1 + Math.round((3 * (m.effect ?? 50)) / 100);
  const ready = !!clip(m.plate) && !!clip(m.screen);
  const busy = job?.busy || sending;
  const finished = films.filter((f) =>
    f.copies.some((c) => c.path.includes("/data/mixes/")),
  );
  return (
    <section className="room">
      <div className="roomTitle">
        <h1>Mixing Room</h1>
        <a href="#library/mixes">Saved mixes · {finished.length}</a>
      </div>
      <div className="desk">
        <div>
          <div className="mixStage">
            <div className="mixMonitor">
              {result ? (
                <video key={result} src={media(result)} controls playsInline />
              ) : (
                <>
                  {clip(m.plate) && (
                    <video
                      ref={bg}
                      src={media(m.plate)}
                      muted={m.sound !== "Background"}
                      loop
                      playsInline
                    />
                  )}
                  <div
                    className={"prop " + m.asset + (control ? " sculpt" : "")}
                    style={{
                      left: m.x + "%",
                      top: m.y + "%",
                      width: (m.size * 3.2) / 12 + "%",
                      transform:
                        "translate(-50%, -50%) rotate(" + m.tilt + "deg)",
                    }}
                  >
                    {clip(m.screen) && (
                      <video
                        ref={screen}
                        src={media(m.screen)}
                        muted={m.sound !== "Screen"}
                        loop
                        playsInline
                      />
                    )}
                    {control && clip(m.screen) && (
                      <ObjectPreview video={screen} m={m} />
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="mixTransport">
              {result ? (
                <>
                  <button onClick={() => review("")}>Back to edit</button>
                  <a
                    href={media(result)}
                    download={clip(result)?.copies[0].title + ".mp4"}
                  >
                    <Download />
                    Save MP4
                  </a>
                </>
              ) : (
                <>
                  <button disabled={!ready} onClick={() => play(!playing)}>
                    {playing ? <Pause /> : <Play />}
                    {playing ? "Pause" : "Play"}
                  </button>
                  <span>Layout preview · Motion renders in Blender</span>
                </>
              )}
            </div>
          </div>
          <div className="tracks">
            {slots.map((s, i) => (
              <button
                key={s}
                disabled={busy}
                onClick={() => {
                  play(false);
                  choose(s);
                  modal.current?.showModal();
                }}
              >
                <Film />
                <span>
                  <small>{i ? "Screen" : "Background"}</small>
                  <b>{clip(m[s])?.copies[0].title || "Choose footage"}</b>
                </span>
              </button>
            ))}
            <button
              disabled={busy}
              aria-label="Swap footage"
              title="Swap footage"
              onClick={() => edit({ plate: m.screen, screen: m.plate })}
            >
              <ArrowLeftRight />
            </button>
          </div>
        </div>
        <div className="rack">
          <fieldset disabled={busy}>
            <legend>Blender asset</legend>
            <div className="options">
              {assets.map((a) => {
                const Icon = symbols[a];
                return (
                  <button
                    key={a}
                    aria-pressed={m.asset === a}
                    onClick={() => edit({ asset: a })}
                  >
                    <Icon />
                    {objects[a].title}
                  </button>
                );
              })}
            </div>
            {control && (
              <label>
                {control}
                <input
                  type="range"
                  min={recursive ? 1 : 0}
                  max={recursive ? 4 : 100}
                  value={recursive ? depth : (m.effect ?? 50)}
                  onChange={(e) =>
                    edit({
                      effect: recursive
                        ? Math.round(((+e.target.value - 1) * 100) / 3)
                        : +e.target.value,
                    })
                  }
                />
                <output>{recursive ? depth : (m.effect ?? 50) + "%"}</output>
              </label>
            )}
            {(
              [
                ["x", "Horizontal", 0, 100],
                ["y", "Vertical", 0, 100],
                ["size", "Scale", 30, 220],
                ["tilt", "Tilt", -45, 45],
              ] as const
            ).map(([k, label, min, max]) => (
              <label key={k}>
                {label}
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={m[k]}
                  onChange={(e) => edit({ [k]: +e.target.value })}
                />
                <output>
                  {m[k]}
                  {k === "tilt" ? "°" : "%"}
                </output>
              </label>
            ))}
            <label>
              Motion
              <select
                value={m.motion}
                onChange={(e) =>
                  edit({ motion: e.target.value as Mix["motion"] })
                }
              >
                {["Float", "Rise", "Still"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Audio
              <select
                value={m.sound}
                onChange={(e) =>
                  edit({ sound: e.target.value as Mix["sound"] })
                }
              >
                {["Background", "Screen", "Silent"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Duration
              <select
                value={m.seconds}
                onChange={(e) => edit({ seconds: +e.target.value })}
              >
                {[3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
            <button
              className="resetMix"
              onClick={() =>
                edit({ ...defaults, plate: m.plate, screen: m.screen })
              }
            >
              Reset controls
            </button>
          </fieldset>
          <div className="act">
            <small>576 × 384 · 24 fps · Center crop · Clips loop</small>
            {busy ? (
              <>
                <progress value={job?.frame || 0} max={job?.total || 1} />
                <button
                  className="renderMix"
                  disabled={sending}
                  onClick={() =>
                    request("mixing/cancel", {})
                      .then(status)
                      .catch(() => warn("Could not stop the render."))
                  }
                >
                  Cancel render
                </button>
              </>
            ) : (
              <button
                className="renderMix"
                disabled={!ready || !job}
                onClick={render}
              >
                <Clapperboard />
                Render locally
              </button>
            )}
            <div role="status">
              {error || (result ? "Mix saved" : job?.message)}{" "}
              {job?.busy && job.frame + " / " + job.total}
            </div>
          </div>
        </div>
      </div>
      <dialog ref={modal} onClose={() => choose(undefined)}>
        <div className="roomTitle">
          <strong>
            Choose {slot === "plate" ? "background" : "screen"} footage
          </strong>
          <button aria-label="Close" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </div>
        {slot && (
          <FootageLibrary
            pick={(id) => {
              scan().catch(() => warn("Rescan failed."));
              edit({ [slot]: id });
              modal.current?.close();
            }}
          />
        )}
      </dialog>
    </section>
  );
}
