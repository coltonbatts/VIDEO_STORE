import { useRef, useState } from "react";
import { CassetteTape, X } from "lucide-react";
import { tapes, townSetup, townStyle, styleName } from "./town.ts";
import { money, type Model, type Draft } from "./shared";
import "./town.css";
export function Town({
  models,
  load,
  compare,
}: {
  models: Model[];
  load: (prompt: string, style: string, setup?: Draft) => void;
  compare: (title: string, prompt: string, style: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, select] = useState(0);
  const tape = tapes[index];
  const solo = townSetup(models, false)[0],
    batch = townSetup(models, true);
  const total = batch.every((x) => x.cost)
    ? batch.reduce((a, x) => a + x.cost!, 0)
    : null;
  const style =
    JSON.parse(localStorage.labStyles || "{}")[styleName] ?? townStyle;
  function close() {
    ref.current?.close();
  }
  return (
    <>
      <button className="townEntry" onClick={() => ref.current?.showModal()}>
        <CassetteTape />
        Bellweather, 1992 <small>{tapes.length} scenes</small>
      </button>
      <dialog
        ref={ref}
        className="town"
        aria-label="Bellweather scene collection"
      >
        <div className="line">
          <strong>Bellweather, 1992</strong>
          <button aria-label="Close collection" onClick={close}>
            <X />
          </button>
        </div>
        <div className="townGrid">
          <div className="townList">
            {tapes.map((t, i) => (
              <button
                key={t.title}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {t.place}
              </button>
            ))}
          </div>
          <div className="townScene">
            <select
              aria-label="Location"
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {tapes.map((t, i) => (
                <option key={t.title} value={i}>
                  {t.place}
                </option>
              ))}
            </select>
            <small>
              TAPE {String(index + 1).padStart(2, "0")} /{" "}
              {tape.place.toUpperCase()}
            </small>
            <h2>{tape.title}</h2>
            <p>{tape.prompt}</p>
            <details>
              <summary>{styleName}</summary>
              <p>{style || "Your saved preset is empty."}</p>
            </details>
            <button
              className="link"
              onClick={() => {
                close();
                load(tape.prompt, style);
              }}
            >
              Use scene + style with current settings
            </button>
            <hr />
            <small>8 seconds · 720p · Audio on · Text to video</small>
            <button
              className="primary"
              disabled={!solo.cost}
              onClick={() => {
                close();
                load(tape.prompt, style, solo.draft);
              }}
            >
              Load Seedance 2.0 · 4:3 ·{" "}
              {solo.cost ? money(solo.cost) : "Unavailable"}
            </button>
            <button
              className="townCompare"
              disabled={!total}
              onClick={() => {
                close();
                compare(tape.title, tape.prompt, style);
              }}
            >
              Compare three models · 16:9 ·{" "}
              {total ? money(total) : "Unavailable"}
            </button>
            <small>
              Seedance 2.0, Veo 3.1 and Wan 3.0 share a widescreen frame for
              comparison. Estimates only. Loading a draft costs nothing.
            </small>
          </div>
        </div>
      </dialog>
    </>
  );
}
