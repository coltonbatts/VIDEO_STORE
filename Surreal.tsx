import { useRef, useState } from "react";
import series from "./surreal.json";
import "./store.css";
import "./surreal.css";

type Direction = "forwards" | "backwards";
type Entry = {
  id: string;
  title: string;
  batch: string;
  note: string;
  take: string;
  first: string;
  forwards: string;
  backwards?: string;
  prompt: string;
};
const entries: Entry[] = series;
// Newest batch first, matching the Store.
const batches = [...new Set(entries.map((e) => e.batch))].reverse();

function Card({ entry }: { entry: Entry }) {
  const [direction, turn] = useState(entry.first as Direction);
  return (
    <article>
      <video
        key={direction}
        src={entry[direction]}
        aria-label={entry.title + ", " + direction}
        controls
        loop
        playsInline
        preload="metadata"
      />
      <div>
        <strong>{entry.title}</strong>
        {entry.backwards &&
          (["forwards", "backwards"] as const).map((d) => (
            <button
              key={d}
              aria-pressed={direction === d}
              aria-label={"Play " + entry.title + " " + d}
              onClick={() => turn(d)}
            >
              {d === "forwards" ? "Forwards" : "Backwards"}
            </button>
          ))}
      </div>
      <p>{entry.note}</p>
      <details>
        <summary>Prompt</summary>
        <p>{entry.prompt}</p>
        <small>{entry.take}</small>
      </details>
    </article>
  );
}
export function Surreal() {
  const page = useRef<HTMLDivElement>(null);
  return (
    <div
      className="surreal"
      ref={page}
      onPlayCapture={(e) => {
        // One clip at a time, so the soundtracks never overlap.
        for (const video of page.current?.querySelectorAll("video") ?? [])
          if (video !== e.target) video.pause();
      }}
    >
      <p>
        One impossible event in an ordinary place, played completely straight.
      </p>
      {batches.map((batch) => (
        <section key={batch}>
          <h2>{batch}</h2>
          <div className="shelves">
            {entries
              .filter((e) => e.batch === batch)
              .map((e) => (
                <Card key={e.id} entry={e} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
