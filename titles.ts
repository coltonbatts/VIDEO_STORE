import { validateType, type Typography } from "./typography.ts";
import type { DatabaseSync } from "node:sqlite";
import type { Router } from "express";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, existsSync } from "node:fs";
import {
  mkdtemp,
  writeFile,
  readFile,
  rm,
  link,
  unlink,
  stat,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";

export type Treatment = {
  typography?: Typography;
  text: string;
  style: "Line" | "Square";
  position: "Center" | "Lower third";
  start: number;
  end: number;
};
const exec = promisify(execFile);
const local = join(homedir(), ".local/bin/vcr");
const vcr = process.env.VCR_BIN || (existsSync(local) ? local : "vcr");
async function run(
  cmd: string,
  args: string[],
  cwd: string,
  signal: AbortSignal,
) {
  try {
    return (
      await exec(cmd, args, {
        cwd,
        signal,
        timeout: 180000,
        maxBuffer: 2 ** 20,
      })
    ).stdout;
  } catch (error) {
    const e = error as { stderr?: string; code?: string };
    throw Error(
      e.code === "ENOENT"
        ? "Executable missing: " + cmd
        : cmd +
            " failed. " +
            (e.stderr?.trim().slice(-400) ||
              "Check the media or try a shorter title."),
    );
  }
}
export function composition(
  t: Treatment,
  w: number,
  h: number,
  fps: number,
  duration: number,
) {
  const { text, style, position, start, end } = t;
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 60 ||
    /[\x00-\x1f]/.test(text) ||
    !["Line", "Square"].includes(style) ||
    !["Center", "Lower third"].includes(position)
  )
    throw Error(
      "Enter a single line of up to 60 characters and select a treatment.",
    );
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end - start < 0.39 ||
    end > duration + 0.05
  )
    throw Error(
      "Keep the title inside the clip and at least 0.4 seconds long.",
    );
  const frames = Math.round((end - start) * fps),
    last = frames - 1,
    fade = Math.max(1, Math.min(Math.round(fps * 0.4), Math.floor(last / 3)));
  if (t.typography) {
    const p = t.typography;
    validateType(p);
    if (p.fadeIn + p.fadeOut > end - start + 0.00001)
      throw Error("Fades must fit inside the title duration.");
    const first = Math.min(last, Math.round(fps * p.fadeIn)),
      tail = Math.min(last - first, Math.round(fps * p.fadeOut));
    const opacity = [
      first ? `smoothstep(0, ${first}, t)` : "1",
      tail ? `(1 - smoothstep(${last - tail}, ${last}, t))` : "1",
    ].join(" * ");
    return {
      version: 1,
      environment: {
        resolution: { width: w, height: h },
        fps: Math.round(fps),
        duration: { frames },
      },
      layers: [
        {
          id: "lettering",
          anchor: "center",
          position: [w / 2, h / 2],
          opacity,
          image: { path: "lettering.png" },
        },
      ],
    };
  }
  const lower = position === "Lower third";
  const size = Math.min(
    h * (lower ? 0.068 : 0.105),
    (w * 0.84) / (text.length * 0.72),
  );
  // VCR expressions use frame indices. Keep both layers on the same envelope.
  const opacity = `smoothstep(0, ${fade}, t) * (1 - smoothstep(${last - fade}, ${last}, t))`;
  const y = Math.round(h * (lower ? 0.81 : 0.5));
  const font = {
    content: text,
    font_family: "GeistPixel-" + style,
    font_size: size,
  };
  return {
    version: 1,
    environment: {
      resolution: { width: w, height: h },
      fps: Math.round(fps),
      duration: { frames },
    },
    layers: [
      {
        id: "shadow",
        z_index: 0,
        anchor: "center",
        position: [
          Math.round(w / 2),
          y + Math.max(1, Math.round(size * 0.045)),
        ],
        opacity,
        text: { ...font, color: { r: 0, g: 0, b: 0, a: 0.68 } },
      },
      {
        id: "title",
        z_index: 1,
        anchor: "center",
        position: [Math.round(w / 2), y],
        opacity,
        text: { ...font, color: { r: 1, g: 0.98, b: 0.93, a: 1 } },
      },
    ],
  };
}

export function installTitles(router: Router, db: DatabaseSync, root: string) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS titles(asset TEXT PRIMARY KEY REFERENCES imports(id),source TEXT NOT NULL,previous TEXT REFERENCES titles(asset),settings TEXT NOT NULL,manifest TEXT NOT NULL,metadata TEXT NOT NULL)`,
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS title_plates(asset TEXT PRIMARY KEY REFERENCES titles(asset),png BLOB NOT NULL)",
  );
  for (const face of ["Line", "Square"]) {
    const file = join(
      homedir(),
      ".vcr/VCR/assets/fonts/geist_pixel/GeistPixel-" + face + ".ttf",
    );
    router.get("/titles/font/" + face, (_, res) =>
      res.sendFile(file, { dotfiles: "allow" }),
    );
  }
  const cache = resolve(root, "title-cache"),
    renders = resolve(root, "renders");
  for (const d of [cache, renders]) mkdirSync(d, { recursive: true });
  type Preview = {
    folder: string;
    source: string;
    previous: string | null;
    settings: Treatment;
    manifest: string;
    metadata: string;
    w: number;
    h: number;
    duration: number;
    bytes: number;
  };
  const previews = new Map<string, Preview>();
  let busy = false;
  router.post("/titles/preview", async (req, res) => {
    if (busy) throw Error("Another title is rendering.");
    const { id, settings } = req.body as { id: string; settings: Treatment };
    const prior = db.prepare("SELECT source FROM titles WHERE asset=?").get(id);
    const source = String(prior?.source ?? id);
    const file = db
      .prepare("SELECT ext FROM imports WHERE id=? AND kind='video'")
      .get(source);
    const job = db.prepare("SELECT body FROM jobs WHERE id=?").get(source);
    if (
      !file &&
      (!job ||
        JSON.parse(String(job.body)).video !== "/media/" + source + ".mp4")
    )
      throw Error("Select a local source video.");
    const path = file
      ? resolve(root, "imports", source + "." + file.ext)
      : resolve(root, "media", source + ".mp4");
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    busy = true;
    let folder = "";
    try {
      folder = await mkdtemp(join(cache, "preview-"));
      const call = (cmd: string, ...args: string[]) =>
        run(cmd, args, folder, controller.signal);
      const probe = async (path: string) =>
        JSON.parse(
          await call(
            "ffprobe",
            "-v",
            "error",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            path,
          ),
        );
      const input = await probe(path);
      const video = input.streams.find(
        (s: any) => s.codec_type === "video" && !s.disposition.attached_pic,
      );
      const { width: w, height: h, avg_frame_rate: rate } = video;
      const [n, d] = rate.split("/").map(Number),
        fps = n / d,
        duration = Number(video.duration || input.format.duration);
      if (
        !(
          fps >= 12 &&
          fps <= 60 &&
          duration > 0 &&
          duration <= 30 &&
          w * h <= 2073600
        ) ||
        w % 2 ||
        h % 2 ||
        video.side_data_list?.some((s: any) => s.rotation) ||
        ["smpte2084", "arib-std-b67"].includes(video.color_transfer)
      )
        throw Error(
          "Use an unrotated SDR clip up to 30 seconds, 2.07 MP, even dimensions and 12–60 fps.",
        );
      const spec = composition(settings, w, h, fps, duration);
      if (settings.typography) {
        const png = String(req.body.plate ?? "");
        if (!png.startsWith("data:image/png;base64,"))
          throw Error("Missing title artwork.");
        const bytes = Buffer.from(png.slice(22), "base64");
        if (
          bytes.length < 33 ||
          bytes.length > 8388608 ||
          bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
          bytes.readUInt32BE(16) !== w ||
          bytes.readUInt32BE(20) !== h ||
          bytes[25] !== 6
        )
          throw Error(
            "Expected a transparent PNG matching the original film dimensions.",
          );
        await writeFile(join(folder, "lettering.png"), bytes);
      }
      const flags = settings.typography ? ["--allow-raw-path-sources"] : [];
      const manifest = JSON.stringify(spec);
      await writeFile(join(folder, "title.vcr"), manifest);
      await call(vcr, "check", "./title.vcr", "--quiet", ...flags);
      await call(
        vcr,
        "render",
        "./title.vcr",
        ...flags,
        "--backend",
        "software",
        "--quiet",
        "-o",
        "overlay.mov",
      );
      const metadata = await readFile(
        join(folder, "overlay.mov.metadata.json"),
        "utf8",
      );
      const overlay = (await probe("overlay.mov")).streams[0];
      if (
        !overlay.pix_fmt.startsWith("yuva") ||
        Number(overlay.nb_frames) !== spec.environment.duration.frames
      )
        throw Error("VCR did not produce the requested alpha frames.");
      const audio = (s: any) => s.codec_type === "audio";
      const tracks = input.streams.filter(audio);
      const graph = `[1:v]setpts=N*${d}/${n}/TB+${settings.start}/TB[title];[0:V:0][title]overlay=eof_action=pass:repeatlast=0:alpha=straight[out]`;
      await call(
        "ffmpeg",
        "-v",
        "error",
        "-i",
        path,
        "-i",
        "overlay.mov",
        "-filter_complex",
        graph,
        "-map",
        "[out]",
        "-map",
        "0:a?",
        "-c:v",
        "libx264",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        "-fps_mode",
        "passthrough",
        "-c:a",
        tracks.every((a: any) => a.codec_name === "aac") ? "copy" : "aac",
        "-movflags",
        "+faststart",
        "finished.mp4",
      );
      const out = await probe("finished.mp4");
      const stream = out.streams[0];
      if (
        (video.nb_frames && stream.nb_frames !== video.nb_frames) ||
        stream.width !== w ||
        stream.height !== h ||
        Math.abs(Number(stream.duration) - duration) > 0.15 ||
        out.streams.filter(audio).length !== tracks.length
      )
        throw Error(
          "Render verification failed. Check source duration and audio.",
        );
      await call(
        "ffmpeg",
        "-v",
        "error",
        "-ss",
        String((settings.start + settings.end) / 2),
        "-i",
        "finished.mp4",
        "-frames:v",
        "1",
        "-vf",
        "scale=720:720:force_original_aspect_ratio=decrease",
        "poster.jpg",
      );
      await unlink(join(folder, "overlay.mov"));
      const token = randomUUID(),
        bytes = (await stat(join(folder, "finished.mp4"))).size;
      previews.set(token, {
        folder,
        source,
        previous: prior ? id : null,
        settings,
        manifest,
        metadata,
        w,
        h,
        duration,
        bytes,
      });
      const staged = folder;
      folder = "";
      setTimeout(() => {
        if (previews.delete(token))
          void rm(staged, { recursive: true, force: true }).catch(() => {});
      }, 1800000).unref();
      res.json({ token });
    } finally {
      busy = false;
      if (folder) await rm(folder, { recursive: true, force: true });
    }
  });
  router.get("/titles/preview/:token", (req, res) => {
    const preview = previews.get(req.params.token);
    if (!preview) return res.sendStatus(404);
    res.sendFile(join(preview.folder, "finished.mp4"));
  });
  router.post("/titles/save", async (req, res) => {
    const p = previews.get(req.body.token);
    if (!p) throw Error("Preview expired. Render again.");
    previews.delete(req.body.token);
    const id = randomUUID(),
      target = join(renders, id + ".mp4"),
      poster = resolve(root, "posters", id + ".jpg");
    try {
      const plate = p.settings.typography
        ? await readFile(join(p.folder, "lettering.png"))
        : null;
      await link(join(p.folder, "finished.mp4"), target);
      try {
        await link(join(p.folder, "poster.jpg"), poster);
        try {
          db.exec("BEGIN IMMEDIATE");
          db.prepare(
            "INSERT INTO imports(id,name,ext,kind,at,bytes,width,height,duration,codec) VALUES(?,?,'mp4','render',?,?,?,?,?,'h264')",
          ).run(id, p.settings.text, Date.now(), p.bytes, p.w, p.h, p.duration);
          db.prepare("INSERT INTO titles VALUES(?,?,?,?,?,?)").run(
            id,
            p.source,
            p.previous,
            JSON.stringify(p.settings),
            p.manifest,
            p.metadata,
          );
          if (plate)
            db.prepare("INSERT INTO title_plates VALUES(?,?)").run(id, plate);
          db.exec("COMMIT");
        } catch (e) {
          if (db.isTransaction) db.exec("ROLLBACK");
          await unlink(poster);
          throw e;
        }
      } catch (e) {
        await unlink(target);
        throw e;
      }
      res.json({ id });
    } finally {
      await rm(p.folder, { recursive: true, force: true });
    }
  });
}
