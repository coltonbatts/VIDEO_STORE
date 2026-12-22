import { useState } from "react";
import prompts from "./betweenPrompts.json";
import {
  price,
  seed26,
  seedanceOutput,
  type Model,
  type Clip,
  type Draft,
} from "./shared";
const cuts = [
  ["Between Takes", "series/between-takes.mp4", "0:22"],
  ["Sunday Best", "take-20261220-005042-481f58", "0:05"],
  ["Passenger Side", "take-20261220-005042-68f39c", "0:05"],
  ["After the Dive", "take-20261220-005042-8fdcb0", "0:05"],
  ["Orange Peel", "take-20261220-005042-a650a0", "0:05"],
  ["Last Dance", "take-20261220-005042-514b04", "0:05"],
];
export function Between({
  remaining,
  models,
  clips,
  review,
}: {
  remaining?: number;
  models: Model[];
  clips: Clip[];
  review: (d: Draft) => void;
}) {
  const [index, select] = useState(0);
  const [title, path] = cuts[index];
  const src = "/api/local/" + path;
  const [resolution, setResolution] = useState("720p");
  const model = models.find((m) => m.id === seed26);
  const drafts = cuts.slice(1).map(([, id]): Draft => ({
    model: seed26,
    prompt: prompts[id as keyof typeof prompts],
    duration: 5,
    resolution,
    aspect_ratio: "4:3",
    generate_audio: false,
  }));
  const costs = drafts.map((d) =>
    model && d.prompt?.trim() && d.prompt.length <= 4000
      ? price(model, d)
      : null,
  );
  const total = costs.every((c) => c !== null)
    ? costs.reduce<number>((a, b) => a + (b ?? 0), 0)
    : null;
  const draft = drafts[index - 1];
  const match =
    draft &&
    clips.find(
      (c) =>
        !c.demo &&
        !c.frameHash &&
        c.video &&
        c.status === "completed" &&
        Object.entries(draft).every(([k, v]) => c[k as keyof Clip] === v),
    );
  const output = seedanceOutput(drafts[0])!;
  return (
    <section className="between">
      <div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: match ? "1fr 1fr" : "1fr",
            gap: 8,
          }}
        >
          <video
            key={path}
            aria-label={title}
            src={src + "#t=0.1"}
            controls
            playsInline
            preload="auto"
          />
          {match && (
            <video
              controls
              playsInline
              aria-label="Seedance 2.6"
              src={match.video}
            />
          )}
        </div>
        <div className="line">
          <strong>
            {title}
            {match && " · LTX left / Seedance right"}
          </strong>
          <a href={src} download={title + ".mp4"}>
            Download MP4
          </a>
        </div>
        <article className="takeQuote">
          <div className="line">
            <strong>Seedance 2.6 · Paid cloud</strong>
            <select
              aria-label="Comparison resolution"
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
            >
              {["720p", "1080p", "4K"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <p>
            OpenRouter · Text only · 5 s · {output.width} × {output.height} ·
            Audio off
          </p>
          <strong>
            {total === null
              ? "Live estimate unavailable"
              : "$" +
                costs[0]!.toFixed(4) +
                " each · $" +
                total.toFixed(2) +
                " estimated for all five"}
          </strong>
          <p>
            {total !== null && remaining !== undefined && total > remaining && (
              <>
                <strong>
                  Over budget · ${remaining.toFixed(2)} available.{" "}
                  {Math.floor(remaining / costs[0]!)} of 5 fit at this rate.
                </strong>
                <br />
              </>
            )}
            Preview only. Opening a draft does not submit it. Estimates include
            the opening frame. Final charges can vary.
          </p>
          {draft ? (
            <>
              <details open>
                <summary>Original LTX prompt</summary>
                <p>{draft.prompt}</p>
              </details>
              <button
                className="primary"
                disabled={total === null}
                onClick={() => review(draft)}
              >
                Review in Create
              </button>
            </>
          ) : (
            <p>Select a take to review its prompt and settings.</p>
          )}
        </article>
      </div>
      <div>
        <h2>Between Takes</h2>
        <p>Local LTX · 4:3 · 24 fps</p>
        {cuts.map(([name, id, time], i) => (
          <button key={id} aria-pressed={i === index} onClick={() => select(i)}>
            <video
              src={"/api/local/" + id + "#t=1"}
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
            />
            <strong>{i ? name : "Full sequence"}</strong>
            <small>
              {i && costs[i - 1] ? "$" + costs[i - 1]!.toFixed(3) : time}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}
