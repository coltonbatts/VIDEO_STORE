// Child process only. Leave the actual SQLite file at a specific commit boundary.
import { DatabaseSync } from "node:sqlite";
import { appendFileSync, writeFileSync } from "node:fs";
import { createLab } from "../lab.ts";
import { defaults, type Model } from "../shared.ts";
import catalog from "../catalog.json" with { type: "json" };

const [, , dir, point] = process.argv;
const models = [
  "alibaba/wan-3.0",
  "x-ai/grok-imagine-video-1.5-lite",
  "google/veo-3.1-lite",
].map((id) => catalog.find((m) => m.id === id) as unknown as Model);
let posts = 0;
const lab = createLab(dir, "mock", async (url, init) => {
  if (String(url).endsWith("/models")) return Response.json({ data: models });
  if (String(url).endsWith("/key"))
    return Response.json({
      data: { limit: 20, limit_reset: "monthly", limit_remaining: 20 },
    });
  if (init?.method !== "POST") throw Error("Unexpected request");
  appendFileSync(dir + "/posts", JSON.parse(String(init.body)).model + "\n");
  posts++;
  if (point === "accepted" && posts === 2) process.exit(42);
  return Response.json({ polling_url: String(url) + "/abc" });
});
const db = new DatabaseSync(dir + "/history.sqlite");
if (point === "before" || point === "between") {
  // Interrupt the next write, preserving exactly the previous committed state.
  db.exec(`CREATE TRIGGER interrupt BEFORE INSERT ON jobs
    WHEN json_extract(NEW.body,'$.status')='submitting'
    AND (SELECT count(*) FROM jobs WHERE json_extract(body,'$.status')='pending')=${point === "before" ? 0 : 1}
    BEGIN SELECT RAISE(ABORT,'simulated interruption'); END`);
}
const q = await lab.experiment({
  name: "Recovery test",
  prompt: "Clouds at sunset",
  runs: models.map(defaults),
});
writeFileSync(dir + "/token", q.token);
try {
  await lab.submit(q.token);
} catch (e) {
  if (String(e).includes("simulated interruption")) process.exit(42);
  throw e;
}
throw Error("Expected interruption");
