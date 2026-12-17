// Run with npm run benchmark. Only the disposable recovery server is contacted.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, linkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { openHistory } from "./history.ts";
const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function seed(root, n) {
  const db = openHistory(root);
  const poster = join(root, "thumb.jpg");
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    "public/samples/0.mp4",
    "-frames:v",
    "1",
    "-vf",
    "scale=320:-1",
    poster,
  ]);
  for (const dir of ["media", "posters"]) mkdirSync(join(root, dir));
  db.exec("BEGIN; INSERT INTO collections VALUES(1,'Locations'),(2,'Selects')");
  const job = db.prepare("INSERT INTO jobs VALUES(?,?)");
  const member = db.prepare("INSERT INTO members VALUES(?,?)");
  const file = db.prepare("INSERT INTO imports VALUES(?,?,?,?,?,?,?,?,?,?,?)");
  const note = db.prepare("INSERT INTO image_details VALUES(?,?,?,?,NULL,1)");
  const title = db.prepare(
    "INSERT INTO titles VALUES(?,?,NULL,'{}','{}','{}')",
  );
  const id = (i) => i.toString(16).padStart(32, "0");
  for (let i = 0; i < n; i++) {
    const k = id(i),
      at = 1700000000000 + i;
    const text =
      (i % 5 === 0 ? "Hallway" : "Kitchen") +
      " " +
      i +
      " at dusk, fluorescent lighting, slow push toward the door. Hold a continuous wide shot.";
    const notes =
      "Keep the green cast on the walls and the reflection in the floor. The last second breaks continuity.";
    if (i % 4 === 0) {
      job.run(
        k,
        JSON.stringify({
          id: k,
          at,
          prompt: text,
          video: "/media/" + k + ".mp4",
          duration: 5,
          status: "completed",
          model: "mock-camera",
          cost: 0.12,
          resolution: "480p",
          aspect_ratio: "16:9",
          reactions: [{ id: k, at, text: notes }],
          ...(i === 0
            ? { experiment: "blind", slot: 0, experimentName: "After hours" }
            : {}),
        }),
      );
    } else {
      const kind = ["", "image", "video", "render"][i % 4];
      file.run(
        k,
        text,
        kind === "image" ? "jpg" : "mp4",
        kind,
        at,
        10000,
        640,
        360,
        kind === "image" ? null : 5,
        kind === "image" ? "mjpeg" : "h264",
        0,
      );
      if (kind === "image") note.run(k, "Midjourney", text, notes);
      if (kind === "render") title.run(k, id(i - 1));
    }
    linkSync(poster, join(root, i % 4 ? "posters" : "media", k + ".jpg"));
    member.run(1, k);
    if (i % 2) member.run(2, k);
  }
  db.exec("COMMIT");
  db.close();
}
function cpu(pid) {
  const parts = execFileSync("ps", ["-p", String(pid), "-o", "time="], {
    encoding: "utf8",
  })
    .trim()
    .split(":");
  return Math.round(parts.reduce((s, v) => 60 * s + Number(v), 0) * 1000);
}
async function bench(browser, n) {
  const root = mkdtempSync(join(tmpdir(), "store-bench-"));
  let child;
  try {
    seed(root, n);
    child = spawn(
      process.execPath,
      ["--import", "tsx", "server.ts", "--recovery", root],
      {
        env: { ...process.env, VIDEO_LAB_KEY: "" },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    const [line] = await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Recovery startup failed");
      }),
    ]);
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(url);
    await delay(700);
    if (!process.env.UI_ONLY) {
      const idle = [];
      let prev = cpu(child.pid);
      for (let i = 0; i < 3; i++) {
        await delay(5000);
        const now = cpu(child.pid);
        idle.push(now - prev);
        prev = now;
      }
      const updates = [];
      for (let i = 0; i < 7; i++) {
        const t = performance.now();
        const res = await fetch(url + "/api/favorite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: "0".repeat(32), favorite: !!(i % 2) }),
        });
        assert.equal(await res.json(), true);
        updates.push(performance.now() - t);
      }
      console.log(n, "server ms", {
        idleCPU: median(idle),
        favorite: +median(updates).toFixed(2),
      });
    }
    for (const mode of ["fixture", "server"]) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
      });
      if (mode === "fixture") {
        for (const endpoint of ["history", "archive"]) {
          const body = await (await fetch(url + "/api/" + endpoint)).text();
          await page.route("**/api/" + endpoint, (r) =>
            r.fulfill({ contentType: "application/json", body }),
          );
        }
      }
      const ready = [],
        collection = [],
        typing = [];
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          (n) =>
            document.querySelector(".storeInfo span")?.textContent ===
              n + " / " + n + " assets" &&
            document.querySelector(".cover img")?.naturalWidth > 0,
          n,
        );
        ready.push(performance.now() - t);
        const times = await page.evaluate(async (n) => {
          const paint = () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          const select = document.querySelector('[aria-label="Collection"]');
          const input = document.querySelector('[aria-label="Search catalog"]');
          const count = () =>
            document.querySelector(".storeInfo span").textContent;
          const t = performance.now();
          select.focus();
          select.value = "2";
          select.dispatchEvent(new Event("change", { bubbles: true }));
          await paint();
          const elapsed = performance.now() - t;
          if (
            !count().startsWith(n / 2 + " /") ||
            document.activeElement !== select
          )
            throw Error("collection");
          input.focus();
          const start = performance.now();
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(input, "hall");
          input.dispatchEvent(new Event("input", { bubbles: true }));
          await paint();
          if (
            !count().startsWith(n / 10 + " /") ||
            document.activeElement !== input
          )
            throw Error("search");
          return [elapsed, performance.now() - start];
        }, n);
        collection.push(times[0]);
        typing.push(times[1]);
      }
      console.log(
        n,
        mode,
        "ready / collection / search ms",
        [ready, collection, typing].map((xs) => Math.round(median(xs))),
      );
      if (mode === "server" && n === 1000) {
        await page.reload({ waitUntil: "domcontentloaded" });
        const pager = page.locator(".storeInfo select");
        await pager.selectOption({ value: "1" });
        const first = page.locator(".cover img").first();
        assert.match(await first.getAttribute("alt"), /879 at dusk/);
        assert.equal(await page.locator(".cover").count(), 120);
        const collection = page.getByLabel("Collection", { exact: true });
        await collection.selectOption("2");
        await page.waitForFunction(
          () => document.querySelector(".storeInfo select").value === "0",
        );
        await pager.selectOption({ value: "1" });
        assert.match(await first.getAttribute("alt"), /759 at dusk/);
        await page.getByLabel("Search catalog").fill("After hours");
        assert.equal(await page.locator(".cover").count(), 0);
        await collection.selectOption("0");
        await page.locator(".cover").click();
        const viewer = page.locator("dialog[open]");
        assert.match(await viewer.innerText(), /Blind take/);
        assert.doesNotMatch(await viewer.innerText(), /mock-camera|0\.12/);
        const heart = viewer.locator('button[aria-label^="Favorite"]');
        await heart.click();
        await page.waitForFunction(() =>
          document.querySelector('dialog[open] [aria-pressed="true"]'),
        );
        assert.match(await viewer.innerText(), /After hours/);
        await page.keyboard.press("Escape");
        await page.getByLabel("Search catalog").fill("mock-camera");
        assert.equal(
          await page.locator(".storeInfo span").first().innerText(),
          "249 / 1000 assets",
        );
        console.log(
          "Paging, ordering, blind search, selection and favorite refresh passed",
        );
      }
      await page.close();
    }
  } finally {
    if (child && child.exitCode === null) {
      const done = once(child, "exit");
      child.kill();
      await done;
    }
    rmSync(root, { recursive: true, force: true });
  }
}
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const n of [100, 1000, 10000]) await bench(browser, n);
} finally {
  await browser.close();
}
