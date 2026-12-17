import { archive } from "./archive.ts";
import { createVibes } from "./vibes.ts";
import express from "express";
import { createMemory } from "./memory.ts";
import { existsSync, readFileSync } from "node:fs";
import { createLab } from "./lab.ts";
if (existsSync(".env")) process.loadEnvFile();
const key = process.env.VIDEO_LAB_KEY?.trim() || "";
const libraries = new Set<express.Response>();
const lab = createLab("data", key, fetch, () => {
  for (const res of libraries) if (!res.destroyed) res.write("data: saved\n\n");
});
const memory = createMemory(
  "data",
  existsSync("data/commandcenter.txt")
    ? readFileSync("data/commandcenter.txt", "utf8").trim()
    : undefined,
);
const vibes = createVibes(memory.cues);
async function syncHistory() {
  for (const c of lab.history().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)))
    await memory.ensure(c);
  void vibes.sync(lab.history());
}
const app = express();
const port = 4317,
  host = "127.0.0.1:" + port;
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
app.use(express.json({ limit: "12mb" }));
app.use("/api/archive", archive("data"));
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
  res.json(lab.history().map((c) => ({ ...c, ...memory.info(c.id) }))),
);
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
  void vibes.sync([c]);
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
  await syncHistory();
  res.json(true);
});
app.use("/media", express.static("data/media"));
app.use(express.static("dist"));
app.use(((err, req, res, next) =>
  res.status(400).json({
    error:
      err instanceof Error && !("code" in err) && !("body" in err)
        ? err.message
        : "Request failed.",
  })) as express.ErrorRequestHandler);
app.listen(port, "127.0.0.1", (error) => {
  if (error) throw error;
  console.log("Video Store http://" + host);
  async function poll() {
    await lab.tick();
    await syncHistory();
  }
  void poll();
  setInterval(() => void poll(), 5000);
});
