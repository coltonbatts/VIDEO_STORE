import { readdir, readFile, lstat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { Router } from "express";

export function localRoutes() {
  const router = Router();
  router.route("/").get(handle).post(handle);
  function handle(
    req: import("express").Request,
    res: import("express").Response,
  ) {
    const child = execFile(
      "/opt/homebrew/bin/python3",
      ["local.py", req.method === "POST" ? "start" : "status"],
      { timeout: 30000 },
      (error, output) => {
        try {
          if (error) throw error;
          const data = JSON.parse(output);
          res.status(data.error ? 409 : 200).json(data);
        } catch {
          res
            .status(503)
            .json({
              error:
                "Local LTX unavailable. Check Dennis-LTX and the starting image.",
            });
        }
      },
    );
    child.stdin?.on("error", () => {}).end(JSON.stringify(req.body ?? {}));
  }
  // Read only completed files. Checking the worker status can start queued jobs.
  router.get("/catalog", async (_, res) => {
    const root = resolve("../Dennis-LTX");
    const dirs = await readdir(root, { withFileTypes: true }).catch((e) => {
      if (e.code === "ENOENT") return [];
      throw e;
    });
    const takes = [];
    for (const dir of dirs) {
      if (!dir.isDirectory() || !/^take-\d{8}-\d{6}-[a-f0-9]{6}$/.test(dir.name)) continue;
      const path = resolve(root, dir.name);
      try {
        if (!(await lstat(resolve(path, "output.mp4"))).isFile()) continue;
        const job = JSON.parse(await readFile(resolve(path, "lab.json"), "utf8"));
        if (job.state !== "Saved") continue;
        const prompt = await readFile(resolve(path, "prompt.txt"), "utf8").catch(() => "");
        takes.push({ id: dir.name, at: Math.floor(job.created / 1e6), seconds: job.seconds,
          model: job.engine === "wan" ? "Wan" : "LTX", prompt: [prompt.trim(), ...(job.lines ?? [])].join("\n") });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.warn("Skipped local take", dir.name);
      }
    }
    res.json(takes);
  });
  // Finished picks for the Surreal series page, including reversed and cropped edits.
  router.get("/series/:name", (req, res) => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*\.mp4$/.test(req.params.name))
      return res.sendStatus(404);
    res.sendFile(resolve("../Dennis-LTX/surreal-series", req.params.name));
  });
  router.get("/:name", (req, res) => {
    if (!/^take-\d{8}-\d{6}-[a-f0-9]{6}$/.test(req.params.name))
      return res.sendStatus(404);
    res.sendFile(resolve("../Dennis-LTX", req.params.name, "output.mp4"));
  });
  return router;
}
