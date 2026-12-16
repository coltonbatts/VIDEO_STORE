import React, { useState } from "react";
import { ArrowUpRight, NotebookPen } from "lucide-react";
import type { Clip } from "./shared";
export function Reaction({
  clip,
  label,
  refresh,
}: {
  clip: Clip;
  label: string;
  refresh: () => Promise<unknown>;
}) {
  const [text, edit] = useState(""),
    [busy, wait] = useState(false),
    [status, notify] = useState("");
  if (!clip.video || clip.demo) return null;
  async function save() {
    wait(true);
    try {
      const res = await fetch("/api/reaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: clip.id, text }),
      });
      if (!res.ok) throw Error();
      const info = await res.json();
      edit("");
      notify(
        info.noteUrl
          ? "Saved in Video Store and CommandCenter."
          : "Saved in Video Store.",
      );
      await refresh().catch(() =>
        notify("Saved. Refresh to see your reaction."),
      );
    } catch {
      notify("Could not confirm save. Check the clip before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="reaction">
      <div className="line">
        <label htmlFor={"reaction-" + clip.id}>
          <NotebookPen />
          My reaction
        </label>
        {clip.noteUrl && (
          <a className="link" href={clip.noteUrl}>
            CommandCenter
            <ArrowUpRight />
          </a>
        )}
      </div>
      {clip.reactions?.map((r) => (
        <blockquote key={r.id}>{r.text}</blockquote>
      ))}
      <textarea
        id={"reaction-" + clip.id}
        aria-label={"Reaction to " + label}
        maxLength={4000}
        value={text}
        disabled={busy}
        placeholder="What does this remind you of?"
        onChange={(e) => {
          edit(e.target.value);
          notify("");
        }}
      />
      <div className="line">
        <small role="status">{clip.syncError || status}</small>
        <button disabled={!text.trim() || busy} onClick={save}>
          {busy ? "Saving…" : "Save reaction"}
        </button>
      </div>
    </div>
  );
}
export function matches(c: Clip, q: string) {
  return [c.prompt, c.experimentName, ...(c.reactions ?? []).map((r) => r.text)]
    .join(" ")
    .toLowerCase()
    .includes(q.toLowerCase().trim());
}
