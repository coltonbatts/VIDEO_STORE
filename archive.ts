import { digest, fileInfo } from "./library.ts";
import { makePoster } from "./posters.ts";
import { installTitles } from "./titles.ts";
import express from "express";
import { openHistory } from "./history.ts";
import { createHash } from "node:crypto";
import { createWriteStream, mkdirSync } from "node:fs";
import { unlink, link, mkdtemp, rmdir } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
async function run(
  command: string,
  args: string[],
  options: { timeout: number },
) {
  try {
    return await execute(command, args, options);
  } catch (e) {
    throw Error(
      (e as NodeJS.ErrnoException).code === "ENOENT"
        ? "Install FFmpeg and FFprobe on PATH."
        : "Could not decode this file. Check its format and codec.",
    );
  }
}
const formats: Record<string, [string, string, string]> = {
  jpg: ["image", "jpeg_pipe", "mjpeg"],
  png: ["image", "png_pipe", "png"],
  webp: ["image", "webp_pipe", "webp"],
  mp4: ["video", "mov", "h264"],
  mov: ["video", "mov", "h264"],
  webm: ["video", "matroska", "vp8|vp9|av1"],
};
export function archive(root: string) {
  const db = openHistory(root);
  const dir = resolve(root, "imports"),
    cache = resolve(root, "posters");
  for (const path of [dir, cache]) mkdirSync(path, { recursive: true });
  const router = express.Router();
  installTitles(router, db, root);
  router.get("/", (_, res) =>
    res.json({
      titles: db
        .prepare("SELECT asset,source,previous,settings FROM titles")
        .all(),
      imports: db
        .prepare(
          "SELECT i.*, d.source,d.prompt,d.notes,d.parent,coalesce(d.revision,0) revision FROM imports i LEFT JOIN image_details d ON d.asset=i.id ORDER BY at DESC",
        )
        .all(),
      collections: db
        .prepare("SELECT * FROM collections ORDER BY name COLLATE NOCASE")
        .all(),
      members: db.prepare("SELECT * FROM members").all(),
    }),
  );
  const isImage = (id: unknown) =>
    typeof id === "string" &&
    !!db.prepare("SELECT 1 FROM imports WHERE id=? AND kind='image'").get(id);
  router.post("/reference", ({ body }, res) => {
    const { id, parent, source, prompt, notes, revision } = body;
    if (!isImage(id) || (parent !== null && !isImage(parent)))
      throw Error("Choose a reference image.");
    if (
      !["Midjourney", "Other", "Unspecified"].includes(source) ||
      [prompt, notes].some((v) => typeof v !== "string" || v.length > 20000)
    )
      throw Error(
        "Check the source and keep each field under 20,001 characters.",
      );
    if (
      parent &&
      db
        .prepare(
          `WITH RECURSIVE chain(id) AS (
      SELECT ? UNION SELECT d.parent FROM image_details d JOIN chain ON d.asset=chain.id
    ) SELECT 1 FROM chain WHERE id=?`,
        )
        .get(parent, id)
    )
      throw Error("An image cannot descend from itself.");
    const previous = db
      .prepare("SELECT revision FROM image_details WHERE asset=?")
      .get(id);
    if (revision !== (previous?.revision ?? 0))
      throw Error(
        "This reference changed elsewhere. Copy your edits before reloading.",
      );
    db.prepare(
      `INSERT INTO image_details VALUES(?,?,?,?,?,?)
    ON CONFLICT(asset) DO UPDATE SET source=excluded.source,prompt=excluded.prompt,notes=excluded.notes,parent=excluded.parent,revision=excluded.revision`,
    ).run(id, source, prompt, notes, parent, revision + 1);
    res.json(true);
  });
  router.post("/collection", ({ body }, res) => {
    const name = String(body.name ?? "").trim();
    if (!name || name.length > 80)
      throw Error("Enter a collection name up to 80 characters.");
    db.prepare("INSERT OR IGNORE INTO collections(name) VALUES(?)").run(name);
    res.json(db.prepare("SELECT id FROM collections WHERE name=?").get(name));
  });
  router.post("/member", ({ body: { id, collection, on } }, res) => {
    if (
      !db
        .prepare(
          "SELECT id FROM jobs WHERE id=? UNION SELECT id FROM imports WHERE id=?",
        )
        .get(id, id)
    )
      throw Error("Asset unavailable");
    db.prepare(
      on
        ? "INSERT OR IGNORE INTO members(collection,asset) VALUES(?,?)"
        : "DELETE FROM members WHERE collection=? AND asset=?",
    ).run(collection, id);
    res.json(true);
  });
  router.post("/favorite", ({ body: { id, favorite } }, res) => {
    db.prepare("UPDATE imports SET favorite=? WHERE id=?").run(+!!favorite, id);
    res.json(true);
  });
  router.post("/poster", async ({ body: { id } }, res) => {
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id))
      throw Error("Invalid asset.");
    const row = db.prepare("SELECT * FROM imports WHERE id=?").get(id);
    if (row) {
      const render = row.kind === "render",
        ext = render ? "mp4" : String(row.ext);
      if (
        !Object.hasOwn(formats, ext) ||
        (!render && !/^[a-f0-9]{64}$/.test(id))
      )
        throw Error("Cannot verify this original.");
      await makePoster(
        resolve(root, render ? "renders" : "imports", id + "." + ext),
        resolve(cache, id + ".jpg"),
        formats[ext][1],
        Math.min(Number(row.duration) / 3, 1) || 0,
        { hash: render ? undefined : id, bytes: Number(row.bytes) },
      );
    } else {
      const job = db.prepare("SELECT body FROM jobs WHERE id=?").get(id);
      const c = job && JSON.parse(String(job.body));
      if (
        !c ||
        c.demo ||
        c.status !== "completed" ||
        c.video !== "/media/" + id + ".mp4"
      )
        throw Error("Unknown movie.");
      await makePoster(
        resolve(root, "media", id + ".mp4"),
        resolve(root, "media", id + ".jpg"),
        "mov",
        Math.max(0.1, c.duration / 2),
        {},
      );
    }
    res.json(true);
  });
  let busy = false;
  router.post("/import", async (req, res) => {
    const name = String(req.query.name ?? "")
      .split(/[\\/]/)
      .pop()!
      .trim();
    const ext = name
      .split(".")
      .pop()!
      .toLowerCase()
      .replace(/^jpeg$/, "jpg");
    if (!Object.hasOwn(formats, ext) || name.length > 255)
      throw Error("Choose JPEG, PNG, WebP, H.264 MP4/MOV or WebM.");
    const [kind, format, codecs] = formats[ext];
    const parent = req.query.parent;
    if (parent !== undefined && (kind !== "image" || !isImage(parent)))
      throw Error("Variations must be images with an existing parent.");
    const bytes = Number(req.headers["content-length"]);
    if (!(
      bytes > 0 && bytes <= (kind === "image" ? 8 * 1024 ** 2 : 2 * 1024 ** 3)
    ))
      throw Error("Choose an image up to 8 MB or video up to 2 GB.");
    if (busy) throw Error("Another import is running. Try again shortly.");
    busy = true;
    let staging: string | undefined;
    try {
      if (
        !(await fileInfo(dir))?.isDirectory() ||
        !(await fileInfo(cache))?.isDirectory()
      )
        throw Error("Check the archive folders before importing.");
      staging = await mkdtemp(resolve(dir, ".upload-"));
      const temp = resolve(staging, "original"),
        poster = resolve(staging, "poster.jpg");
      const hash = createHash("sha256");
      await pipeline(
        req,
        async function* (chunks) {
          for await (const chunk of chunks) {
            hash.update(chunk);
            yield chunk;
          }
        },
        createWriteStream(temp, { flags: "wx" }),
      );
      const id = hash.digest("hex");
      const existing = db
        .prepare("SELECT ext,kind,bytes FROM imports WHERE id=?")
        .get(id);
      const restore = req.query.restore;
      if (restore !== undefined && (restore !== id || !existing))
        throw Error("The selected bytes do not match this archive entry.");
      if (existing) {
        const suffix = String(existing.ext);
        if (
          existing.kind === "render" ||
          !Object.hasOwn(formats, suffix) ||
          (existing.bytes && existing.bytes !== bytes)
        )
          throw Error("Conflicting archive record. Nothing changed.");
        const path = resolve(dir, id + "." + suffix);
        const info = await fileInfo(path);
        if (info) {
          if (!info.isFile() || (await digest(path)) !== id)
            throw Error(
              "Conflicting original. Nothing replaced. Check the library.",
            );
          return res.json({ id, duplicate: true });
        }
        if (restore === undefined) return res.json({ id, missing: true });
        // The expected ID binds consent to these exact bytes. Never replace a race winner.
        await link(temp, path);
        return res.json({ id, restored: true });
      }
      const input = [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        format,
        "-i",
        temp,
      ];
      const { stdout } = await run(
        "ffprobe",
        [
          ...input,
          "-select_streams",
          "V:0",
          "-show_entries",
          "stream=codec_name,width,height:format=duration",
          "-of",
          "json",
        ],
        { timeout: 15000 },
      );
      const info = JSON.parse(stdout),
        s = info.streams[0],
        duration = Number(info.format.duration) || null;
      if (
        !s ||
        !codecs.split("|").includes(s.codec_name) ||
        !(s.width * s.height > 0 && s.width * s.height <= 50000000) ||
        (kind === "video" && !duration)
      )
        throw Error(
          "Unsupported media or codec. Try H.264 MP4, WebM or a still image.",
        );
      await run(
        "ffmpeg",
        [
          ...input,
          ...(duration ? ["-ss", String(Math.min(duration / 3, 1))] : []),
          "-map",
          "0:V:0",
          "-frames:v",
          "1",
          "-vf",
          "scale=720:720:force_original_aspect_ratio=decrease:force_divisible_by=2",
          "-q:v",
          "3",
          poster,
        ],
        { timeout: 30000 },
      );
      const file = resolve(dir, id + "." + ext),
        thumb = resolve(cache, id + ".jpg");
      await link(temp, file);
      try {
        await link(poster, thumb);
        try {
          db.exec("BEGIN IMMEDIATE");
          db.prepare(
            "INSERT INTO imports(id,name,ext,kind,at,bytes,width,height,duration,codec) VALUES(?,?,?,?,?,?,?,?,?,?)",
          ).run(
            id,
            name,
            ext,
            kind,
            Date.now(),
            bytes,
            s.width,
            s.height,
            duration,
            s.codec_name,
          );
          if (typeof parent === "string")
            db.prepare(
              "INSERT INTO image_details VALUES(?, 'Unspecified','','',?,1)",
            ).run(id, parent);
          db.exec("COMMIT");
        } catch (e) {
          if (db.isTransaction) db.exec("ROLLBACK");
          await unlink(thumb);
          throw e;
        }
      } catch (e) {
        await unlink(file);
        throw e;
      }
      res.json({ id, duplicate: false });
    } finally {
      busy = false;
      if (staging) {
        await Promise.allSettled([
          unlink(resolve(staging, "original")),
          unlink(resolve(staging, "poster.jpg")),
        ]);
        await rmdir(staging).catch(() => {});
      }
    }
  });
  router.get("/:id/:variant", (req, res) => {
    const { id, variant } = req.params;
    const row = db.prepare("SELECT ext,kind FROM imports WHERE id=?").get(id);
    if (!row) return res.sendStatus(404);
    if (variant === "poster") return res.sendFile(resolve(cache, id + ".jpg"));
    if (row.kind === "render")
      return res.sendFile(resolve(root, "renders", id + ".mp4"));
    if (row.ext === "mov") res.type("video/mp4");
    res.sendFile(resolve(dir, id + "." + row.ext));
  });
  return router;
}
