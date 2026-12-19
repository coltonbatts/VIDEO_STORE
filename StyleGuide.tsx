import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, X } from "lucide-react";
import guide from "./guide.json";
import type { Clip } from "./shared";
import "./guide.css";

type Shot = Pick<
  Clip,
  | "model"
  | "duration"
  | "resolution"
  | "aspect_ratio"
  | "generate_audio"
  | "prompt"
  | "video"
  | "thumbnail"
>;
// Local takes live outside the job history, so their details travel with the entry.
const entries: { id: string; title: string; note: string; local?: Shot }[] =
  guide;

const direction = [
  [
    "Cast someone with a life outside the frame",
    "Chainmail over a striped polo. A potion seller with a digital watch. Let them take the work seriously. Give the bored goth and the eager nerd an encounter that changes something.",
  ],
  [
    "Let one rule change",
    "Every sheet of paper can lose its weight together. The desks stay planted. Watch hands, reflections and the space behind people.",
  ],
  [
    "Give sound a second performance",
    "Keep the flute playing through the destruction. Let the laughter continue after the mouth closes. Leave room for the hum of the building.",
  ],
  [
    "Choose the camera by the event",
    "Lock off the camera for a small impossibility. Let it scramble when the room comes apart. Save chaos for an image that earns it.",
  ],
  [
    "Keep the mystery",
    "Start with an image worth holding for six seconds. Leave the trick unexplained. Try cheap practical lights and consumer VHS grain at night. The motel opening is the reference.",
  ],
  [
    "Latest sketch · shot locally, see The Filing Cabinet",
    "A man in a short-sleeved dress shirt rests both hands flat on a folding table. Across the municipal meeting room, an olive steel filing cabinet rises three inches. Hold the narrow gap above the carpet while the lights dim and the building creaks. Cut before it comes down.",
  ],
];
export function StyleGuide({
  history,
  value,
  update,
}: {
  history: Clip[];
  value: string;
  update: (p: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false),
    [id, select] = useState(""),
    [work, write] = useState(""),
    [copy, status] = useState("Copy");
  const clips = new Map(
    history.filter((c) => !c.experiment || c.revealed).map((c) => [c.id, c]),
  );
  const item = entries.find((e) => e.id === id);
  const clip: Shot | undefined =
    clips.get(id) ??
    (item?.local && { ...item.local, video: "/api/local/" + item.id });
  function close() {
    modal.current?.close();
    setOpen(false);
  }
  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => {
          write(value);
          status("Copy");
          setOpen(true);
          modal.current?.showModal();
        }}
      >
        <BookOpen />
        Style guide
      </button>
      {createPortal(
        <dialog
          className="fieldGuide"
          aria-label="Creative style guide"
          ref={modal}
          onCancel={close}
        >
          {open && (
            <>
              <div className="line">
                <h2>Creative style guide</h2>
                <button aria-label="Close guide" onClick={close}>
                  <X />
                </button>
              </div>
              <div className="guideLayout">
                <div className="guideIndex">
                  <button aria-pressed={!id} onClick={() => select("")}>
                    <BookOpen />
                    Direction &amp; latest sketch
                  </button>
                  {entries.map((e) => {
                    const c = clips.get(e.id);
                    return (
                      <button
                        key={e.id}
                        aria-pressed={id === e.id}
                        onClick={() => {
                          select(e.id);
                          status("Copy");
                        }}
                      >
                        {c?.thumbnail && <img alt="" src={c.thumbnail} />}
                        {e.title}
                      </button>
                    );
                  })}
                </div>
                <div className="guideRead" key={id}>
                  {item ? (
                    <>
                      <h3>{item.title}</h3>
                      <p>{item.note}</p>
                      {clip ? (
                        <>
                          {clip.video && (
                            <video
                              src={clip.video}
                              playsInline
                              controls
                              preload="metadata"
                            />
                          )}
                          <small>
                            {clip.model} · {clip.duration}s · {clip.resolution}{" "}
                            · {clip.aspect_ratio} ·{" "}
                            {clip.generate_audio ? "Audio on" : "Silent"}
                          </small>
                          <div className="line">
                            <strong>Original prompt</strong>
                            <button
                              className="link"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    clip.prompt,
                                  );
                                  status("Copied");
                                } catch {
                                  status("Select text to copy");
                                }
                              }}
                            >
                              {copy}
                            </button>
                          </div>
                          <p>{clip.prompt}</p>
                        </>
                      ) : (
                        <p>This clip is unavailable in the current library.</p>
                      )}
                    </>
                  ) : (
                    <>
                      <h3>Did you see that?</h3>
                      <p>
                        HappyWan · 6s · 480p · 4:3 · audio on · presets off.
                        Start with The Cooking Show and Courtesy Laugh. For
                        widescreen, see The Swimming Pool.
                      </p>
                      {direction.map(([title, p]) => (
                        <p key={title}>
                          <strong>{title}</strong>
                          <br />
                          {p}
                        </p>
                      ))}
                    </>
                  )}
                </div>
                <div className="guideWork">
                  <label htmlFor="guideEdit">Working copy</label>
                  {clip && (
                    <button
                      className="guideUse"
                      onClick={() => write(clip.prompt)}
                    >
                      Use in working copy
                    </button>
                  )}
                  <textarea
                    id="guideEdit"
                    placeholder="Sketch your scene here…"
                    maxLength={4000}
                    value={work}
                    onChange={(e) => write(e.target.value)}
                  />
                  <div className="line">
                    <button
                      className="link"
                      disabled={work === value}
                      onClick={() => write(value)}
                    >
                      Restore original draft
                    </button>
                    <small>{work.length} / 4000</small>
                  </div>
                  <p>
                    Apply keeps your settings and presets. Close without
                    applying to keep your original draft.
                  </p>
                  <button
                    className="primary"
                    disabled={!work.trim() || work === value}
                    onClick={() => {
                      update(work);
                      close();
                    }}
                  >
                    Apply to prompt
                  </button>
                </div>
              </div>
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
