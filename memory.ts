import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  copyFileSync,
  constants,
  lstatSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Clip } from "./shared.ts";
const run = promisify(execFile);
const root = "Knowledge/Creative Library";
const indexName = "Creative Library.md";
const stamp = (at: number) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Chicago",
    dateStyle: "short",
    timeStyle: "short",
  }).format(at);
// Keep arbitrary prompt and reaction text literal in Markdown, including embeds.
function literal(value: string) {
  const fence = "`".repeat(
    Math.max(3, ...Array.from(value.matchAll(/`+/g), (m) => m[0].length + 1)),
  );
  return fence + "text\n" + value + "\n" + fence;
}
function folder(path: string) {
  if (!existsSync(path)) mkdirSync(path);
  if (!lstatSync(path).isDirectory())
    throw Error("Unexpected library directory");
  return path;
}
function appendOnce(file: string, marker: string, content: string) {
  if (!lstatSync(file).isFile()) throw Error("Expected a regular note");
  const note = readFileSync(file, "utf8");
  if (!note.split("\n").includes(marker))
    appendFileSync(file, "\n" + content + "\n" + marker + "\n");
}
export function createMemory(dir: string, vault?: string) {
  const media = join(dir, "media");
  const state = new Map<
    string,
    { thumbnail?: string; noteUrl?: string; syncError?: string }
  >();
  const synced = new Map<string, number>();
  const running = new Map<string, Promise<void>>();
  const notesById = new Map<string, string>();
  const cueCache = new Map<string, { mtime: number; lines: string[] }>();
  function cues(c: Clip) {
    const file = notesById.get(c.id);
    if (!file) return [];
    try {
      const stat = lstatSync(file);
      if (!stat.isFile()) return [];
      let entry = cueCache.get(file);
      if (entry?.mtime !== stat.mtimeMs) {
        const text = readFileSync(file, "utf8");
        entry = { mtime: stat.mtimeMs, lines: text.split(/\r?\n/) };
        cueCache.set(file, entry);
      }
      const label = c.experiment
        ? "Clip " + String.fromCharCode(65 + c.slot!)
        : "Clip";
      const prefix = "- [[#" + label + "|" + label + "]]";
      return entry.lines
        .filter((line) => line.startsWith(prefix))
        .map((line) =>
          line
            .slice(prefix.length)
            .replace(/^\s*[—:-]?\s*/, "")
            .slice(0, 2000),
        )
        .filter(Boolean);
    } catch {
      return [];
    }
  }
  function publish(c: Clip, thumb: string) {
    if (!vault) return;
    if (!existsSync(join(vault, "AGENT-GUIDE.md")))
      throw Error("CommandCenter unavailable");
    const library = folder(
      join(folder(join(vault, "Knowledge")), "Creative Library"),
    );
    const notes = folder(join(library, "Experiments"));
    const images = folder(join(library, "Thumbnails"));
    const index = join(library, indexName);
    if (!existsSync(index))
      writeFileSync(
        index,
        "# Creative Library\n\n[[Knowledge/Knowledge|Knowledge]] · Video Store\n\n[Search footage by vibe](http://127.0.0.1:4317/#vibes)\n\nSearch this folder for a phrase you remember. Each entry links to the original footage on this Mac. Open the comparison in Video Store to play clips together or add a reaction.\n\n## Experiments and clips\n",
        { flag: "wx" },
      );
    const id = c.experiment || c.id;
    const name =
      (c.experimentName || "Clip " + stamp(c.at))
        .replace(/[^\p{L}\p{N} _-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || "Untitled";
    const marker = "<!-- video-lab " + id + " -->";
    let title = name;
    let file = join(notes, title + ".md");
    if (
      existsSync(file) &&
      (!lstatSync(file).isFile() ||
        !readFileSync(file, "utf8").split("\n").includes(marker))
    ) {
      title += " - " + id.slice(0, 8);
      file = join(notes, title + ".md");
    }
    const route =
      "http://127.0.0.1:4317/#" + (c.experiment ? "experiment/" : "clip/") + id;
    if (!existsSync(file)) {
      writeFileSync(
        file,
        [
          "# " + title,
          marker,
          "[[Knowledge/Creative Library/Creative Library|Creative Library]] · " +
            stamp(c.at).slice(0, 10),
          "[Open " +
            (c.experiment ? "blind comparison" : "clip") +
            " in Video Store](" +
            route +
            ")",
          "## Original prompt",
          literal(c.prompt),
          "## Footage",
          "",
        ].join("\n\n"),
        { flag: "wx" },
      );
    }
    if (
      !lstatSync(file).isFile() ||
      !readFileSync(file, "utf8").split("\n").includes(marker)
    )
      throw Error("Unrelated note at target path");
    notesById.set(c.id, file);
    const jpg = basename(thumb);
    if (!existsSync(join(images, jpg)))
      copyFileSync(thumb, join(images, jpg), constants.COPYFILE_EXCL);
    const label = c.experiment
      ? "Clip " + String.fromCharCode(65 + c.slot!)
      : "Clip";
    const video = pathToFileURL(resolve(media, c.id + ".mp4")).href;
    appendOnce(
      file,
      "<!-- footage " + c.id + " -->",
      [
        "### " + label,
        "![[Knowledge/Creative Library/Thumbnails/" + jpg + "|480]]",
        "[Play " +
          label +
          "](http://127.0.0.1:4317" +
          c.video +
          ") · [Original MP4](" +
          video +
          ")",
      ].join("\n\n"),
    );
    for (const r of c.reactions ?? [])
      appendOnce(
        file,
        "<!-- reaction " + r.id + " -->",
        "**" +
          label +
          " · My reaction · " +
          stamp(r.at) +
          "**\n\n" +
          literal(r.text),
      );
    appendOnce(
      index,
      marker,
      "- " +
        stamp(c.at).slice(0, 10) +
        " · [[" +
        root +
        "/Experiments/" +
        title +
        "|" +
        title +
        "]]",
    );
    return (
      "obsidian://open?vault=" +
      encodeURIComponent(basename(vault)) +
      "&file=" +
      encodeURIComponent(root + "/Experiments/" + title + ".md")
    );
  }
  async function sync(c: Clip) {
    const snapshot: ReturnType<typeof info> = {};
    // A portable copy of the exact submitted text, independent of thumbnail or vault availability.
    const sidecar = join(media, c.id + ".prompt.txt");
    let promptError = false;
    try {
      if (!existsSync(sidecar))
        writeFileSync(sidecar, c.prompt, { flag: "wx", mode: 0o600 });
    } catch {
      promptError = true;
    }
    try {
      const thumb = join(media, c.id + ".jpg");
      if (!existsSync(thumb)) {
        const temp = thumb + ".tmp.jpg";
        await run(
          "ffmpeg",
          [
            "-loglevel",
            "error",
            "-nostdin",
            "-y",
            "-ss",
            String(Math.max(0.1, c.duration / 2)),
            "-i",
            join(media, c.id + ".mp4"),
            "-frames:v",
            "1",
            "-vf",
            "scale=640:640:force_original_aspect_ratio=decrease",
            "-q:v",
            "3",
            temp,
          ],
          { timeout: 20000 },
        );
        renameSync(temp, thumb);
      }
      snapshot.thumbnail = "/media/" + c.id + ".jpg";
      snapshot.noteUrl = publish(c, thumb);
      if (promptError)
        snapshot.syncError = "Prompt saved in history. File copy pending.";
      else synced.set(c.id, c.reactions?.length ?? 0);
    } catch {
      snapshot.syncError = snapshot.thumbnail
        ? "Saved locally. CommandCenter sync pending."
        : "Preview pending. Check FFmpeg and the original file.";
    }
    state.set(c.id, snapshot);
  }
  function info(id: string): {
    thumbnail?: string;
    noteUrl?: string;
    syncError?: string;
  } {
    return state.get(id) ?? {};
  }
  async function ensure(c: Clip) {
    if (
      c.demo ||
      c.status !== "completed" ||
      c.video !== "/media/" + c.id + ".mp4" ||
      !/^[a-f0-9-]+$/.test(c.id)
    )
      return;
    const pending = running.get(c.id);
    if (pending) await pending;
    if (synced.get(c.id) === (c.reactions?.length ?? 0)) return;
    const task = sync(c).finally(() => running.delete(c.id));
    running.set(c.id, task);
    await task;
  }
  return { ensure, info, cues };
}
