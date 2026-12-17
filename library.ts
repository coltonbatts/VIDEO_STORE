import { crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Clip } from "./shared.ts";

export async function digest(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}
export async function fileInfo(path: string) {
  try {
    return await lstat(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
}

// Check PNG framing and chunk checksums without inflating potentially large images.
function validPlate(png: Buffer) {
  if (
    png.length < 45 ||
    png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    png.toString("ascii", 12, 16) !== "IHDR" ||
    png.readUInt32BE(8) !== 13 ||
    png[25] !== 6
  )
    return false;
  let pixels = false;
  for (let offset = 8; offset + 12 <= png.length;) {
    const length = png.readUInt32BE(offset),
      end = offset + 8 + length;
    if (
      end + 4 > png.length ||
      crc32(png.subarray(offset + 4, end)) !== png.readUInt32BE(end)
    )
      return false;
    const chunk = png.toString("ascii", offset + 4, offset + 8);
    if (chunk === "IDAT" && length) pixels = true;
    if (chunk === "IEND") return pixels && !length && end + 4 === png.length;
    offset = end + 4;
  }
  return false;
}

export async function checkLibrary(root: string) {
  // Do not mount the application: startup creates folders, migrates and polls.
  const db = new DatabaseSync(join(root, "history.sqlite"), { readOnly: true });
  const report = {
    verified: [] as string[],
    noDigest: [] as string[],
    missingOriginals: [] as string[],
    digestMismatches: [] as string[],
    sizeMismatches: [] as string[],
    missingPosters: [] as string[],
    brokenReferences: [] as string[],
    invalidPlates: [] as string[],
    unregistered: [] as string[],
    unverified: [] as string[],
  };
  const broken = report.brokenReferences;
  try {
    db.exec("BEGIN");
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r) => r.name),
    );
    function rows(table: string) {
      return tables.has(table)
        ? db.prepare("SELECT * FROM " + table).all()
        : [];
    }
    if (!tables.has("imports") && !tables.has("jobs"))
      report.unverified.push("No archive or job tables");
    const files = new Set<string>(),
      registered = new Set<string>(),
      unavailable = new Set<string>();
    async function walk(folder: string) {
      for (const entry of await readdir(join(root, folder), {
        withFileTypes: true,
      })) {
        const path = folder + "/" + entry.name;
        if (entry.isDirectory()) await walk(path);
        else files.add(path);
      }
    }
    for (const folder of ["imports", "renders", "media", "posters"]) {
      const info = await fileInfo(join(root, folder));
      if (!info) continue;
      if (!info.isDirectory()) {
        unavailable.add(folder);
        report.unverified.push(folder);
        continue;
      }
      await walk(folder);
    }
    async function inspect(
      path: string,
      poster = false,
      hash?: string,
      bytes?: number,
    ) {
      registered.add(path);
      if (unavailable.has(path.split("/")[0])) return;
      if (!files.has(path)) {
        (poster ? report.missingPosters : report.missingOriginals).push(path);
        return;
      }
      const file = join(root, path);
      try {
        const info = await fileInfo(file);
        if (!info?.isFile()) {
          report.unverified.push(path);
          return;
        }
        if (!info.size || (bytes && info.size !== bytes))
          report.sizeMismatches.push(path);
        if (poster) return;
        if (!hash) report.noDigest.push(path);
        else if (!/^[a-f0-9]{64}$/i.test(hash))
          report.unverified.push("digest " + path);
        else if ((await digest(file)) === hash.toLowerCase())
          report.verified.push(path);
        else report.digestMismatches.push(path);
      } catch {
        report.unverified.push(path);
      }
    }
    const imports = new Map(rows("imports").map((r) => [String(r.id), r]));
    const jobs = new Set<string>(),
      videos = new Set<string>();
    for (const [id, r] of imports) {
      const render = r.kind === "render";
      if (r.kind === "video") videos.add(id);
      if (!render && !r.ext) report.unverified.push("import extension " + id);
      else
        await inspect(
          render ? "renders/" + id + ".mp4" : "imports/" + id + "." + r.ext,
          false,
          !render && /^[a-f0-9]{64}$/.test(id) ? id : undefined,
          Number(r.bytes),
        );
      await inspect("posters/" + id + ".jpg", true);
    }
    for (const row of rows("jobs")) {
      const id = String(row.id);
      jobs.add(id);
      let c: Clip;
      try {
        c = JSON.parse(String(row.body));
        if (!c || typeof c !== "object") throw Error();
      } catch {
        report.unverified.push("job " + id);
        continue;
      }
      if (typeof c.image === "string" && /^\/media\/[^/]+$/.test(c.image))
        await inspect(c.image.slice(1), false, c.frameHash);
      else if (c.image || c.frameHash) broken.push("frame " + id);
      if (c.demo) continue;
      if (c.video === "/media/" + id + ".mp4") {
        videos.add(id);
        await inspect(c.video.slice(1));
        await inspect("media/" + id + ".jpg", true);
        registered.add("media/" + id + ".prompt.txt");
      } else if (c.video || c.status === "completed")
        broken.push("video " + id);
    }
    const collections = new Set(rows("collections").map((c) => c.id));
    for (const m of rows("members")) {
      if (
        !collections.has(m.collection) ||
        (!imports.has(String(m.asset)) && !jobs.has(String(m.asset)))
      )
        broken.push("membership " + m.collection + "/" + m.asset);
    }
    const parents = new Map(
      rows("image_details").map((r) => [
        String(r.asset),
        String(r.parent ?? ""),
      ]),
    );
    const titles = new Map(rows("titles").map((r) => [String(r.asset), r]));
    function chain(
      id: string,
      next: (key: string) => string,
      valid: (key: string) => boolean,
      label: string,
    ) {
      const seen = new Set<string>();
      for (let key = id; key; key = next(key)) {
        if (seen.has(key) || !valid(key)) {
          broken.push(label + " " + id + " -> " + key);
          break;
        }
        seen.add(key);
      }
    }
    for (const id of parents.keys())
      chain(
        id,
        (key) => parents.get(key) ?? "",
        (key) => imports.get(key)?.kind === "image",
        "image parent",
      );
    for (const [id, r] of imports)
      if (r.kind === "render" && !titles.has(id))
        broken.push("render title " + id);
    const plates = new Set<string>();
    if (tables.has("title_plates")) {
      for (const row of db
        .prepare("SELECT asset,png FROM title_plates")
        .iterate()) {
        const id = String(row.asset),
          r = imports.get(id);
        plates.add(id);
        if (!titles.has(id)) broken.push("plate title " + id);
        const png =
          row.png instanceof Uint8Array
            ? Buffer.from(row.png)
            : Buffer.alloc(0);
        if (
          !validPlate(png) ||
          (r?.width && r.width !== png.readUInt32BE(16)) ||
          (r?.height && r.height !== png.readUInt32BE(20))
        )
          report.invalidPlates.push(id);
      }
    }
    for (const [id, r] of titles) {
      if (!videos.has(String(r.source)))
        broken.push("title source " + id + " -> " + r.source);
      chain(
        id,
        (key) => String(titles.get(key)?.previous ?? ""),
        (key) =>
          imports.get(key)?.kind === "render" &&
          titles.get(key)?.source === r.source,
        "title revision",
      );
      try {
        if (JSON.parse(String(r.settings)).typography && !plates.has(id))
          broken.push("missing plate " + id);
      } catch {
        report.unverified.push("title settings " + id);
      }
    }
    for (const path of files)
      if (!registered.has(path)) report.unregistered.push(path);
    for (const entry of await readdir(root))
      if (entry.endsWith(".part")) report.unregistered.push(entry);
    for (const values of Object.values(report)) values.sort();
    return report;
  } finally {
    db.close();
  }
}
