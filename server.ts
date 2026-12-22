import { mixing } from "./mixing.ts";
import { catalog, footage } from "./footage.ts";
import { localRoutes } from "./local.ts";
import { coalesce } from "./sync.ts";
import { archive } from "./archive.ts";
import { createVibes } from "./vibes.ts";
import express from "express";
import { createMemory } from "./memory.ts";
import { resolve, sep } from "node:path";
import { existsSync, readFileSync, realpathSync, lstatSync } from "node:fs";
import { createLab } from "./lab.ts";
const recovery = process.argv[2] === "--recovery";
function recoveryCopy() {
  const path = process.argv[3];
  if (!path || !existsSync(resolve(path, "history.sqlite")))
    throw Error("Specify a restored copy containing history.sqlite.");
  const copy = realpathSync(path);
  const normal = resolve("data");
  if (copy === normal || copy.startsWith(normal + sep))
    throw Error("Use a separate restored copy outside the app data directory.");
  const history = lstatSync(resolve(copy, "history.sqlite"));
  if (!history.isFile() || history.nlink !== 1 || !history.size)
    throw Error("Recovery needs an independent copy of history.sqlite.");
  for (const name of ["imports", "media", "renders", "posters", "title-cache"]) {
    const folder = resolve(copy, name);
    if (existsSync(folder) && !lstatSync(folder).isDirectory())
      throw Error("Use independent media folders in the restored copy.");
  }
  return copy;
}
const root = recovery ? recoveryCopy() : "data";
if (!recovery && existsSync(".env")) process.loadEnvFile();
const key = recovery ? "" : process.env.VIDEO_LAB_KEY?.trim() || "";
const provider: typeof fetch = recovery
  ? async () => {
      throw Error("Provider disabled during recovery.");
    }
  : fetch;
const libraries = new Set<express.Response>();
const lab = createLab(root, key, provider, () => {
  void syncHistory().catch(reportSync);
  for (const res of libraries) if (!res.destroyed) res.write("data: saved\n\n");
});
const memory = createMemory(
  root,
  !recovery && existsSync("data/commandcenter.txt")
    ? readFileSync("data/commandcenter.txt", "utf8").trim()
    : undefined,
);
const vibes = createVibes(memory.cues, !recovery);
function reportSync(error: unknown) {
  console.error("Library sync failed", error);
}
const syncHistory = coalesce(async () => {
  const clips = lab.history().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  for (const c of clips) await memory.ensure(c);
  // Inference can take minutes. Never block polling or thumbnail creation on it.
  void vibes.sync(clips).catch(reportSync);
});
const app = express();
let host = "";
app.use((req, res, next) => {
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== "http://" + host) ||
    (req.method === "POST" && !req.is("application/json") && !(req.path === "/api/archive/import" && req.is("application/octet-stream")))
  )
    return res.sendStatus(403);
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
  next();
});
if (!recovery) {
  const films = catalog();
  app.use("/api/footage", footage(() => lab.history(), films));
  app.use("/api/mixing", express.json({ limit: "4kb" }), mixing(films.locate));
}
if (!recovery) app.use("/api/local", express.json({ limit: "36mb" }), localRoutes());
else app.get("/api/local/catalog", (_, res) => res.json([]));
app.use(express.json({ limit: "12mb" }));
app.use("/api/archive", archive(root));
app.get("/api/vibes", (_, res) => res.json(vibes.status(lab.history())));
app.post("/api/vibes", async (req, res) =>
  res.json(await vibes.search(lab.history(), req.body)),
);
app.get("/api/models", async (_, res) => res.json(await lab.refresh()));
app.get("/api/library-events", (_, res) => {
  res.set("Content-Type", "text/event-stream");
  res.write("retry: 2000\n\n");
  libraries.add(res);
  const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 25000);
  res.on("close", () => {
    clearInterval(heartbeat);
    libraries.delete(res);
  });
});
app.get("/api/history", (_, res) =>
  res.json(
    lab.history().map((c) => ({
      ...c,
      ...memory.info(c.id),
      ...(c.experiment && !c.revealed
        ? { model: undefined, cost: undefined, estimate: undefined }
        : {}),
    })),
  ),
);
// Reuse the lineup without sending any link between models and blind slots.
app.post("/api/experiment-setup", (req, res) => {
  const id = req.body.id;
  if (!id) throw Error("Missing experiment");
  const runs = lab
    .history()
    .filter((c) => c.experiment === id)
    .map(({ model, resolution, duration, generate_audio }) => ({
      model, resolution, duration, generate_audio,
    }))
    .sort((a, b) => a.model.localeCompare(b.model));
  if (!runs.length) throw Error("Unknown experiment");
  res.json(runs);
});
app.get("/api/budget", async (_, res) => {
  try {
    res.json(await lab.balance());
  } catch (e) {
    res.json({ demo: !key, remaining: 0, held: 0, error: String(e) });
  }
});
app.post("/api/experiment", async (req, res) =>
  res.json(await lab.experiment(req.body)),
);
app.post("/api/reveal", (req, res) => {
  lab.reveal(req.body.id);
  res.json(true);
});
app.post("/api/quote", async (req, res) => res.json(await lab.quote(req.body)));
app.post("/api/submit", async (req, res) =>
  res.json(await lab.submit(req.body.token)),
);
app.post("/api/reaction", async (req, res) => {
  const c = lab.react(req.body.id, req.body.text);
  await memory.ensure(c);
  void vibes.sync([c]).catch(reportSync);
  res.json(memory.info(c.id));
});
app.post("/api/favorite", (req, res) => {
  lab.favorite(req.body.id, !!req.body.favorite);
  res.json(true);
});
app.post("/api/settle", (req, res) => {
  lab.settle(req.body.id, req.body.cost);
  res.json(true);
});
app.post("/api/retry", async (req, res) => {
  await lab.retry(req.body.id);
  res.json(true);
});
app.use("/media", express.static(resolve(root, "media")));
app.use(express.static("dist"));
app.use(((err, req, res, next) =>
  res.status(400).json({
    error:
      err instanceof Error && !("code" in err) && !("body" in err)
        ? err.message
        : "Request failed.",
  })) as express.ErrorRequestHandler);
const server = app.listen(recovery ? 0 : 4317, "127.0.0.1", (error) => {
  if (error) throw error;
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No local port.");
  host = "127.0.0.1:" + address.port;
  console.log((recovery ? "Offline recovery" : "Video Store") + " http://" + host);
  const poll = coalesce(lab.tick);
  void poll().catch(reportSync);
  void syncHistory().catch(reportSync);
  setInterval(() => void poll().catch(reportSync), 5000);
  // Catch external cue edits and retry incomplete exports even without new jobs.
  setInterval(() => void syncHistory().catch(reportSync), 60000);
});

// Retire the separate Seedance library. Old bookmarks open the canonical Store.
server.once("listening", () => {
  if (recovery) return;
  const legacy = express();
  legacy.get("/", (_, res) => res.redirect(302, "http://127.0.0.1:4317/#store"));
  const redirect = legacy.listen(4325, "127.0.0.1", error => {
    if (error) console.warn("Preview redirect unavailable:", error.message);
  });
  server.once("close", () => redirect.close());
});
