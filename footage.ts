import { Router } from "express";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, lstat, realpath, readFile } from "node:fs/promises";
import { resolve, join, basename, dirname, parse } from "node:path";
import { homedir } from "node:os";

const projects = [
  "run-a-comprehensive-research-and-engineering",
  "let-s-look-at-adding-seed",
].map((p) => join(homedir(), "Documents/Codex/2026-12-19", p));
export const sources = [
  ["Video Store", "data"],
  ["Local", "../Dennis-LTX"],
  ["Wan", "../Wan-Lab"],
  ["Archive", "archives"],
  ...projects.map((p) => ["Projects", join(p, "outputs")]),
  ...projects.map((p) => ["Working files", join(p, "work")]),
];
type Job = { id: string; prompt?: string; model?: string };
export type Copy = {
  path: string;
  source: string;
  title: string;
  time: number;
  prompt: string;
  model: string;
};
export type Film = { id: string; bytes: number; copies: Copy[] };
export type Inventory = { films: Film[]; warnings: string[] };
async function signature(path: string) {
  const s = await lstat(path);
  if (!s.isFile() || !s.size || (await realpath(path)) !== path)
    throw Error("Unavailable");
  return {
    key: [s.ino, s.size, s.ctimeMs].join("/"),
    time: s.mtimeMs,
    bytes: s.size,
  };
}
async function sidecar(path: string) {
  try {
    if ((await signature(path)).bytes < 1000000)
      return (await readFile(path, "utf8")).trim();
  } catch {}
  return "";
}
export function catalog(roots = sources) {
  let cache = new Map<string, { key: string; id: string }>();
  let current = new Map<string, Film>();
  async function scan(jobs: Job[] = []): Promise<Inventory> {
    const history = new Map(jobs.map((j) => [j.id, j]));
    const next = new Map<string, Film>(),
      hashes = new Map<string, { key: string; id: string }>(),
      warnings: string[] = [];
    async function walk(source: string, dir: string) {
      try {
        if ((await realpath(dir)) !== dir) throw Error();
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name);
          if (
            entry.name.startsWith(".") ||
            entry.isSymbolicLink() ||
            entry.name === "node_modules"
          )
            continue;
          if (entry.isDirectory()) {
            await walk(source, path);
            continue;
          }
          if (!entry.isFile() || !/\.(mp4|mov|m4v|webm|mkv)$/i.test(path))
            continue;
          try {
            const { key, time, bytes } = await signature(path);
            const old = cache.get(path);
            let id = old?.key === key ? old.id : "";
            if (!id) {
              const hash = createHash("sha256");
              for await (const chunk of createReadStream(path))
                hash.update(chunk);
              if ((await signature(path)).key !== key) throw Error();
              id = hash.digest("hex");
            }
            hashes.set(path, { key, id });
            const film = next.get(id) ?? { id, bytes, copies: [] as Copy[] };
            const name = parse(path).name,
              folder = basename(dirname(path));
            const job = history.get(name);
            const local = source === "Local" && name === "output";
            let model = job?.model || "";
            if (local) {
              try {
                const engine = JSON.parse(
                  await sidecar(join(dir, "lab.json")),
                ).engine;
                if (typeof engine === "string") model = engine;
              } catch {}
            }
            const prompt =
              job?.prompt ||
              (local ? await sidecar(join(dir, "prompt.txt")) : "");
            film.copies.push({
              source,
              path,
              title:
                prompt.slice(0, 100) || (name === "output" ? folder : name),
              time,
              prompt,
              model,
            });
            next.set(id, film);
          } catch {
            warnings.push(path);
          }
        }
      } catch {
        warnings.push(dir);
      }
    }
    for (const [source, root] of roots) await walk(source, resolve(root));
    cache = hashes;
    current = next;
    return {
      films: [...next.values()].sort(
        (a, b) => b.copies[0].time - a.copies[0].time,
      ),
      warnings,
    };
  }
  async function locate(id: string) {
    for (const { path } of current.get(id)?.copies ?? []) {
      try {
        if ((await signature(path)).key === cache.get(path)?.key) return path;
      } catch {}
    }
  }
  return { scan, locate };
}
export function footage(history: () => Job[], index = catalog()) {
  const router = Router();
  let running: Promise<Inventory> | undefined;
  router.get("/", async (_, res) => {
    running ??= index.scan(history()).finally(() => {
      running = undefined;
    });
    res.json(await running);
  });
  router.get("/:id", async (req, res) => {
    const path = await index.locate(req.params.id);
    if (!path) return res.sendStatus(404);
    res.sendFile(path);
  });
  return router;
}
