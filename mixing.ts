import { assets, type Asset } from "./objects.ts";
import { Router } from "express";
import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";

export type Mix = {
  plate: string;
  screen: string;
  asset: Asset;
  effect?: number;
  motion: "Float" | "Rise" | "Still";
  sound: "Background" | "Screen" | "Silent";
  seconds: number;
  x: number;
  y: number;
  size: number;
  tilt: number;
};
export type Progress = {
  busy: boolean;
  message: string;
  frame: number;
  total: number;
  result?: string;
  error?: boolean;
};
export function validMix(m: Mix) {
  const within = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max;
  return (
    m &&
    [m.plate, m.screen].every(
      (id) => typeof id === "string" && /^[a-f0-9]{64}$/.test(id),
    ) &&
    assets.includes(m.asset) &&
    (m.effect === undefined || within(m.effect, 0, 100)) &&
    ["Float", "Rise", "Still"].includes(m.motion) &&
    ["Background", "Screen", "Silent"].includes(m.sound) &&
    [3, 5, 10].includes(m.seconds) &&
    within(m.x, 0, 100) &&
    within(m.y, 0, 100) &&
    within(m.size, 30, 220) &&
    within(m.tilt, -45, 45)
  );
}
export function mixing(locate: (id: string) => Promise<string | undefined>) {
  const router = Router();
  let job: ChildProcess | undefined;
  let state: Progress = { busy: false, message: "", frame: 0, total: 0 };
  router.get("/", (_, res) => res.json(state));
  router.post("/cancel", (_, res) => {
    if (job?.pid && state.busy) {
      try {
        process.kill(-job.pid, "SIGTERM");
        state.message = "Stopping…";
      } catch {}
    }
    res.json(state);
  });
  router.post("/", async (req, res) => {
    const m: Mix = req.body;
    if (!validMix(m))
      return res
        .status(400)
        .json({ message: "Check your footage and settings." });
    const [plate, screen] = await Promise.all([
      locate(m.plate),
      locate(m.screen),
    ]);
    if (!plate || !screen)
      return res
        .status(409)
        .json({ message: "Footage changed. Rescan the Library." });
    if (state.busy)
      return res.status(409).json({ message: "A mix is already rendering." });
    state = {
      busy: true,
      frame: 0,
      total: 24 * m.seconds,
      message: "Preparing footage…",
    };
    const child = (job = spawn("python3", ["-u", "mix.py", "--studio"], {
      detached: true,
    }));
    let error = "",
      result = "";
    child.stderr.on("data", (d) => (error = (error + d).slice(-3000)));
    child.on("error", (e) => (error = e.message));
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify({ plate, screen, settings: m }));
    createInterface({ input: child.stdout }).on("line", (line) => {
      const frame = line.match(/Saved: .*tv-(\d+)\.png/);
      if (frame) {
        state.frame = Number(frame[1]);
        state.message =
          state.frame === state.total ? "Encoding…" : "Rendering in Blender…";
      }
      if (line.startsWith("RESULT ")) result = line.slice(7);
    });
    child.on("close", (code, signal) => {
      job = undefined;
      if (!code && !signal && result)
        state = { ...state, busy: false, message: "Mix saved", result };
      else
        state = {
          ...state,
          busy: false,
          error: !signal,
          message: signal
            ? "Render stopped"
            : error.trim().split("\n").at(-1)?.slice(0, 250) ||
              "Render failed. Check Blender and FFmpeg.",
        };
    });
    res.status(202).json(state);
  });
  return router;
}
